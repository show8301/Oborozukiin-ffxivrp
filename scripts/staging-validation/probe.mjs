/* global fetch, AbortSignal, performance */
import console from 'node:console';
import {readFile,writeFile} from 'node:fs/promises';
import {hashPassword} from '../../src/server/modules/auth/password.ts';
const state=JSON.parse(await readFile('.wrangler/staging-validation/state.json','utf8'));
const records=[];
const hash=await hashPassword('SyntheticCloud1!');
await writeFile('.wrangler/staging-validation/hash.json',JSON.stringify({hash}),{mode:0o600});
async function call(operation,index=0,authorize=true){
 const start=performance.now();const path='/__validation/'+operation+'?sample='+state.run+'-'+operation+'-'+index;
 const response=await fetch('https://dev.oborozuki-in.net'+path,{method:'POST',headers:{'Content-Type':'application/json',...(authorize?{Authorization:'Bearer '+state.token}:{})},body:JSON.stringify({hash}),signal:AbortSignal.timeout(30_000)});
 const raw=await response.text();let body;try{body=JSON.parse(raw);}catch{body={platformError:raw.includes('1102')?'1102':raw.includes('1101')?'1101':'non-json'};}
 const result={operation,index,status:response.status,ray:response.headers.get('cf-ray'),clientElapsedMs:Math.round(performance.now()-start),body};
 records.push(result);console.log(JSON.stringify(result));
 await writeFile('.wrangler/staging-validation/probe-results.json',JSON.stringify({run:state.run,records},null,2));
 return result;
}
await call('status');await call('status',1,false);
for(const operation of ['kdf-create','kdf-reset','kdf-verify','kdf-wrong','kdf-unknown','kdf-pbkdf2']){
 for(let i=0;i<4;i++)await call(operation,i);
}
await Promise.all(Array.from({length:4},(_,i)=>call('kdf-verify',i+100)));
