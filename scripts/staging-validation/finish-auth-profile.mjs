/* global fetch, AbortSignal, FormData */
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { ACCOUNT, STAGING_DB, cf } from './cloudflare.mjs';

// Latest user steering: finish scoped cleanup and leave the current ordinary
// Staging build deployed, instead of restoring the historical baseline binary.
const root='.wrangler/auth-profile/';
const state=JSON.parse(await readFile(root+'state.json','utf8'));
const deployment=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
assert.equal(deployment.deployments[0].versions[0].version_id,'41c8110b-adfb-415f-9bf6-eb7e7df74b9b','Preserve an intervening deployment');
assert.ok(state.expires>Date.now(),'Do not reopen an expired diagnostic gate');
const response=await fetch('https://dev.oborozuki-in.net/__validation/cleanup',{method:'POST',
  headers:{Authorization:'Bearer '+state.token},signal:AbortSignal.timeout(30000)});
assert.equal(response.status,200);
const cleaned=await response.json();
const profile=JSON.parse(await readFile(root+'web-profile.json','utf8'));
assert.equal(profile.name,state.run+'-web');
const query=(sql,params=[])=>cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
await query('DELETE FROM staff_profiles WHERE id=? AND character_name=? AND nickname=? AND NOT EXISTS(SELECT 1 FROM users WHERE staff_id=?)',[profile.id,profile.name,profile.name,profile.id]);
const counts=await query('SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM staff_profiles) staff,(SELECT count(*) FROM sessions) sessions,(SELECT count(*) FROM media_objects) media,(SELECT count(*) FROM audit_events) audit,(SELECT count(*) FROM login_attempts) attempts,(SELECT count(*) FROM login_blocks) blocks,(SELECT count(*) FROM d1_migrations) migrations;');
assert.deepEqual(counts[0].results,[{users:0,staff:0,sessions:0,media:0,audit:0,attempts:0,blocks:0,migrations:3}]);
await writeFile(root+'cleaned.json',JSON.stringify({run:state.run,cleaned,counts:counts[0].results},null,2),{mode:0o600});
const run=args=>execFileSync(process.execPath,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
run(['scripts/cloudflare-config.mjs','staging',ACCOUNT,STAGING_DB]);
const output=run(['node_modules/wrangler/bin/wrangler.js','deploy','--strict','--autoconfig=false','--config','dist/oborozuki_local/wrangler.staging.json','--message','Deploy current AUTH/Canvas implementation to Staging; hosted writes remain gated']);
const deployedVersion=output.match(/Current Version ID: ([0-9a-f-]+)/)?.[1];
assert.ok(deployedVersion);
let settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
assert.equal(settings.bindings.some(b=>b.name==='STAGING_VALIDATION_EXPIRES'),false);
if(settings.bindings.some(b=>b.name==='STAGING_VALIDATION_TOKEN'))await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/secrets/STAGING_VALIDATION_TOKEN`,{method:'DELETE'});
settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
if(settings.observability?.enabled){
  const form=new FormData();form.set('settings',JSON.stringify({observability:{enabled:false}}));
  await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`,{method:'PATCH',body:form});
  settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
}
assert.deepEqual(settings.bindings.map(b=>b.name).sort(),['ASSETS_BUCKET','DB','STATIC_CONTENT']);
assert.equal(settings.bindings.find(b=>b.name==='DB').id,STAGING_DB);
assert.equal(settings.bindings.find(b=>b.name==='ASSETS_BUCKET').bucket_name,'oborozuki-staging');
const active=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
const checks=[];
// Release smoke only, not an additional acceptance matrix.
for(const[path,method,expected]of[['/api/health','GET',200],['/login','GET',200],['/api/auth/login','POST',503],['/api/staff-portal/avatar','PUT',503],['/__validation/status','POST',404]]){
  if(path==='/login'){
    // Node fetch assigns Sec-Fetch-Mode:cors; use an actual navigation header.
    const status=Number(execFileSync('curl',['--fail','--silent','--show-error','--max-time','20','--output','/dev/null','--write-out','%{http_code}','--header','Sec-Fetch-Mode: navigate','--header','Accept: text/html','https://dev.oborozuki-in.net/login'],{encoding:'utf8'}));
    assert.equal(status,expected,path);checks.push({path,method,status});continue;
  }
  const r=await fetch('https://dev.oborozuki-in.net'+path,{method,headers:{Authorization:'Bearer '+state.token,Accept:method==='GET'&&path==='/login'?'text/html':'application/json'},signal:AbortSignal.timeout(30000)});
  await r.arrayBuffer();assert.equal(r.status,expected,path);checks.push({path,method,status:r.status});
}
const result={run:state.run,deployedVersion,activeVersion:active.deployments[0].versions[0].version_id,bindings:settings.bindings.map(b=>({name:b.name,type:b.type})),observability:settings.observability??{enabled:false},counts:counts[0].results,checks,productionTouched:false};
await writeFile(root+'deployed.json',JSON.stringify(result,null,2),{mode:0o600});
console.log(JSON.stringify(result));
