/* global fetch, AbortSignal, FormData */
import console from 'node:console';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {ACCOUNT,cf} from './cloudflare.mjs';
const root='.wrangler/staging-validation/';const s=JSON.parse(await readFile(root+'state.json','utf8'));
let settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
if(settings.bindings.some(b=>b.name==='STAGING_VALIDATION_TOKEN')){
 await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/secrets/STAGING_VALIDATION_TOKEN`,{method:'DELETE'});
 settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
}
if(settings.observability?.enabled){
 const form=new FormData();form.set('settings',JSON.stringify({observability:{enabled:false}}));
 await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`,{method:'PATCH',body:form});
 settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
}
assert.equal(settings.bindings.find(b=>b.name==='DB')?.id,'48d93de6-899a-4cd5-a627-df77852e599e');
assert.equal(settings.bindings.find(b=>b.name==='ASSETS_BUCKET')?.bucket_name,'oborozuki-staging');
assert.equal(settings.bindings.some(b=>['LOCAL_PHASE_TWO','LOCAL_IMAGES','STAGING_VALIDATION_TOKEN','STAGING_VALIDATION_EXPIRES'].includes(b.name)),false);
const requests=[];
for(const[path,method,status]of[['/api/health','GET',200],['/api/auth/login','POST',503],['/api/staff-portal/avatar','PUT',503],['/__validation/status','POST',404]]){
 const r=await fetch('https://dev.oborozuki-in.net'+path,{method,headers:{Authorization:'Bearer '+s.token},signal:AbortSignal.timeout(30000)});
 await r.arrayBuffer();assert.equal(r.status,status,path);requests.push({path,method,status:r.status});
}
const deployment=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
const version=deployment.deployments[0].versions[0].version_id;
const output={run:s.run,version,bindings:settings.bindings.map(b=>({name:b.name,type:b.type})),observability:settings.observability,requests};
await writeFile(root+'restored.json',JSON.stringify(output,null,2));console.log(JSON.stringify(output));
