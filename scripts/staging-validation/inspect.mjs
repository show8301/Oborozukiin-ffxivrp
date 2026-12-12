import console from "node:console";
import { mkdir, writeFile } from 'node:fs/promises';
import { ACCOUNT, STAGING_DB, cf } from './cloudflare.mjs';
await mkdir('.wrangler/staging-validation',{recursive:true});
const settings = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
const deployments = await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
await writeFile('.wrangler/staging-validation/baseline.json',JSON.stringify({settings,deployments},null,2),{mode:0o600});
console.log(JSON.stringify({worker:'oborozuki-staging',usageModel:settings.usage_model,limits:settings.limits,observability:settings.observability,bindings:settings.bindings.map(b=>({name:b.name,type:b.type,id:b.id,bucket_name:b.bucket_name})),active:deployments.deployments[0]?.versions}));
const q=await cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql:'SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM staff_profiles) AS staff, (SELECT count(*) FROM media_objects) AS media;'})});
console.log(JSON.stringify({stagingCounts:q[0]?.results}));
for (const path of [`/accounts/${ACCOUNT}/subscriptions`,`/accounts/${ACCOUNT}/workers/account-settings`]) {
 try{const data=await cf(path);console.log(JSON.stringify({path,result:data}));}catch(e){console.log(e.message);}
}
