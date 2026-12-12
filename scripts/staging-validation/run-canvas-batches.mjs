import console from 'node:console';
import process from 'node:process';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile,writeFile } from 'node:fs/promises';
import { ACCOUNT,cf } from './cloudflare.mjs';

const root='.wrangler/canvas-pbkdf2/cloud/';
const state=JSON.parse(await readFile(root+'state.json','utf8'));
assert.ok(state.expires-Date.now()>3600000,'Prepare a fresh authorized test window');
const execute=promisify(execFile),versions=[state.baselineVersion];
let current;let failure;
async function owned(){
  const deployments=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
  assert.ok(versions.includes(deployments.deployments[0].versions[0].version_id),'Another Staging deployment occurred: preserve it and review');
}
async function run(args,timeout=900000){
  const child=execute(process.execPath,args,{timeout,maxBuffer:8*1024*1024});
  child.child.stdout.on('data',data=>process.stdout.write(data));
  const result=await child;return result.stdout;
}
async function deploy(config,message){
  await owned();
  const output=await run(['node_modules/wrangler/bin/wrangler.js','deploy','--strict','--autoconfig=false','--config',config,
    ...(config.includes('canvas-pbkdf2')?['--secrets-file',root+'secrets.json']:[]),'--message',message],180000);
  const version=output.match(/Current Version ID: ([0-9a-f-]+)/)?.[1];assert.ok(version,'Deployment ID not observed');
  versions.push(version);await writeFile(root+'versions.json',JSON.stringify(versions,null,2));
}
try{
  for(const point of [100000,50000,25000,10000]){
    await deploy(root+`wrangler-${point}.json`,`Staging-only Canvas/PBKDF2 ${point} candidate`);current=point;
    await run(['--experimental-strip-types','scripts/staging-validation/canvas-pbkdf2.mjs','screen',String(point)]);
    if(point<=25000)await run(['--experimental-strip-types','scripts/staging-validation/canvas-pbkdf2.mjs','repeat',String(point)]);
    if(point===10000)await run(['--experimental-strip-types','scripts/staging-validation/canvas-pbkdf2.mjs','images',String(point)]);
    await run(['--experimental-strip-types','scripts/staging-validation/canvas-pbkdf2.mjs','cleanup',String(point)]);
  }
}catch(error){failure=error;console.log('A Staging batch stopped; preserving evidence and beginning scoped cleanup.');}
finally{
  if(current){
    await owned();
    await run(['--experimental-strip-types','scripts/staging-validation/canvas-pbkdf2.mjs','cleanup',String(current)]);
    await run(['scripts/cloudflare-config.mjs','staging',ACCOUNT,'48d93de6-899a-4cd5-a627-df77852e599e']);
    await deploy('dist/oborozuki_local/wrangler.staging.json','Close Canvas/PBKDF2 diagnostics before baseline restoration');
    await run(['scripts/staging-validation/optimization-restore.mjs',root],180000);
  }
}
if(failure){process.exitCode=1;console.log('Cloud batch incomplete; inspect sanitized outcomes.');}
else console.log('Staging batches completed and baseline restored. No Production or paid changes.');
