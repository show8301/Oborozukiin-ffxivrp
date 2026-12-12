import console from 'node:console';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ACCOUNT,STAGING_DB,cf} from './cloudflare.mjs';
const root='.wrangler/staging-validation/';const s=JSON.parse(await readFile(root+'state.json','utf8'));
const digest=value=>createHash('sha256').update(value).digest('hex');
const accounts=[s.run+'limiteraccount',...Array.from({length:32},(_,i)=>s.run+'limiter'+i),s.run+s.user,s.run+s.admin].map(digest);
const ips=[s.run+'sourceip',...Array.from({length:32},(_,i)=>s.run+'source'+i)].map(digest);
const marks=values=>values.map(()=>'?').join(',');
async function query(sql,params=[]){return cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params})});}
await query(`DELETE FROM login_attempts WHERE account_key IN (${marks(accounts)})`,accounts);
await query(`DELETE FROM login_blocks WHERE (kind='account' AND limiter_key IN (${marks(accounts)})) OR (kind='ip' AND limiter_key IN (${marks(ips)}))`,[...accounts,...ips]);
const counts=await query(`SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM staff_profiles) AS staff,(SELECT count(*) FROM sessions) AS sessions,(SELECT count(*) FROM media_objects) AS media,(SELECT count(*) FROM audit_events) AS audit,(SELECT count(*) FROM login_attempts) AS attempts,(SELECT count(*) FROM login_blocks) AS blocks,(SELECT count(*) FROM d1_migrations) AS migrations;`);
const result={run:s.run,counts:counts[0].results,backupSha256:createHash('sha256').update(await readFile(root+'before.sql')).digest('hex')};
await writeFile(root+'cleanup.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
