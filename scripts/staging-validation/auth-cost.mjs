/* global fetch, AbortSignal */
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { readFile, writeFile } from 'node:fs/promises';

const root='.wrangler/auth-profile/';
const mode=process.argv[2];
assert.ok(['baseline','optimized'].includes(mode));
const load=async name=>JSON.parse(await readFile(root+name,'utf8'));
const save=(name,value)=>writeFile(root+name,JSON.stringify(value,null,2),{mode:0o600});
const s=await load('state.json'),{hash}=await load('hash-10000.json');
assert.ok(s.expires>Date.now()+20*60_000,'Insufficient validation window');
assert.equal(await readFile(root+'cost-'+mode+'.json').then(()=>true,()=>false),false,'Preserve prior evidence');
const records=[];
async function call(op,path,{cookie,json,batch=0,index=0,expected=200}={}){
  const sample=`${s.run}-${mode}-b${batch}-${op}-${index}-${records.length}`;
  const r=await fetch('https://dev.oborozuki-in.net'+path+'?sample='+sample,{method:'POST',
    headers:{Authorization:'Bearer '+s.token,Origin:'https://dev.oborozuki-in.net',...(cookie?{Cookie:cookie}:{}),...(json?{'Content-Type':'application/json'}:{})},
    body:json?JSON.stringify(json):undefined,signal:AbortSignal.timeout(30000)});
  const body=await r.text();
  records.push({sample,op,batch,index,status:r.status,expected,passed:r.status===expected,colo:r.headers.get('cf-ray')?.split('-').at(-1),profile:JSON.parse(r.headers.get('x-validation-profile')??'null'),platform1102:body.includes('1102')});
  await save('cost-'+mode+'.json',{run:s.run,mode,point:10000,records});
  assert.equal(r.status,expected,op);
  return r.headers.get('set-cookie')?.split(';')[0];
}
let cookie,password;
if(mode==='baseline'){
  await call('setup','/__validation/setup',{json:{hash,adminToken:s.adminToken,userToken:s.userToken}});
  cookie='__Host-oborozuki_session='+s.userToken;password='Synthetic1!';
}else({cookie,password}=await load('owner.json'));
for(let batch=1;batch<=2;batch++){
  await call('maintenance','/__validation/reset-test-limiter');
  for(let i=0;i<20;i++){
    const next=password==='Synthetic2!'?'Synthetic3!':'Synthetic2!';
    await call('change','/api/auth/change-password',{cookie,json:{currentPassword:password,newPassword:next},batch,index:i,expected:204});
    password=next;
    cookie=await call('login','/api/auth/login',{json:{username:s.run+'-staff',password},batch,index:i});
    assert.ok(cookie);
  }
  for(let i=0;i<10;i++)await call('pair','/__validation/kdf-pair',{json:{hash},batch,index:i});
}
await save('owner.json',{cookie,password});
await call('maintenance','/__validation/reset-test-limiter');
console.log(JSON.stringify({run:s.run,mode,requests:records.length,passed:records.every(r=>r.passed),changeRpc:records.filter(r=>r.op==='change').map(r=>r.profile.calls.length)}));
