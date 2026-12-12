/* global fetch, AbortSignal */
import console from 'node:console';
import process from 'node:process';
import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { ACCOUNT,STAGING_DB,cf } from './cloudflare.mjs';
import { hashPassword,passwordTestIterations } from '../../src/server/modules/auth/password.ts';

const [mode,rawPoint,rawRoot]=process.argv.slice(2);
const root=rawRoot??'.wrangler/canvas-pbkdf2/cloud/';
assert.ok(['.wrangler/canvas-pbkdf2/cloud/','.wrangler/auth-profile/'].includes(root),'Unexpected validation directory');
const point=passwordTestIterations(rawPoint);
const save=(name,value)=>writeFile(root+name,JSON.stringify(value,null,2),{mode:0o600});
const load=async name=>JSON.parse(await readFile(root+name,'utf8'));
const query=(sql,params=[])=>cf(`/accounts/${ACCOUNT}/d1/database/${STAGING_DB}/query`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
await mkdir(root,{recursive:true});
if(mode==='prepare'){
  assert.equal(await readFile(root+'state.json').then(()=>true,()=>false),false,'Do not overwrite an earlier run');
  const settings=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/settings`);
  const deployments=await cf(`/accounts/${ACCOUNT}/workers/scripts/oborozuki-staging/deployments`);
  assert.equal(settings.bindings.find(b=>b.name==='DB').id,STAGING_DB);
  assert.equal(settings.bindings.find(b=>b.name==='ASSETS_BUCKET').bucket_name,'oborozuki-staging');
  assert.equal(settings.bindings.some(b=>b.name.startsWith('STAGING_VALIDATION')),false);
  const inventory=await query("SELECT count(*) users,sum(password_hash LIKE 'argon2id$%') legacy FROM users;");
  assert.equal(inventory[0].results[0].users,0,'Staging is no longer empty; preserve data and review');
  await save('baseline.json',{settings,deployments,inventory});
  const s={run:'cb-'+randomUUID().slice(0,8),token:randomBytes(32).toString('base64url'),adminToken:randomBytes(32).toString('base64url'),userToken:randomBytes(32).toString('base64url'),
    admin:randomUUID(),staff:randomUUID(),user:randomUUID(),profile:randomUUID(),expires:Date.now()+3*3600000,baselineVersion:deployments.deployments[0].versions[0].version_id};
  await save('state.json',s);await save('secrets.json',{STAGING_VALIDATION_TOKEN:s.token});
  for(const n of [100000,50000,25000,10000]){
    await save(`hash-${n}.json`,{hash:await hashPassword('Synthetic1!',n)});
    const config={name:'oborozuki-staging',account_id:ACCOUNT,main:resolve(root.includes('auth-profile')?'src/server/validation/auth-profile.ts':'src/server/validation/canvas-pbkdf2.ts'),compatibility_date:'2026-12-09',workers_dev:true,preview_urls:false,
      routes:[{pattern:'dev.oborozuki-in.net',custom_domain:true}],assets:{directory:resolve('dist/client'),binding:'STATIC_CONTENT',not_found_handling:'none',run_worker_first:['/api','/api/*','/__validation/*']},
      d1_databases:[{binding:'DB',database_id:STAGING_DB,database_name:'oborozuki-staging',migrations_dir:resolve('migrations')}],r2_buckets:[{binding:'ASSETS_BUCKET',bucket_name:'oborozuki-staging'}],
      observability:{enabled:true,logs:{invocation_logs:true,head_sampling_rate:1}},vars:{KDF_TEST_ITERATIONS:String(n),STAGING_VALIDATION_EXPIRES:String(s.expires),VALIDATION_RUN:s.run,
        VALIDATION_ADMIN:s.admin,VALIDATION_STAFF:s.staff,VALIDATION_USER:s.user,VALIDATION_PROFILE:s.profile}};
    await save(`wrangler-${n}.json`,config);
  }
  console.log(JSON.stringify({run:s.run,baseline:s.baselineVersion,stagingUsers:0,legacyUsers:0,expires:new Date(s.expires).toISOString()}));
}else if(['screen','repeat','images','cleanup'].includes(mode)){
  assert.ok(point,'A whitelisted candidate is required');
  const s=await load('state.json'),{hash}=await load(`hash-${point}.json`);
  let sequence=0;const records=[];let imageCalls=0;
  if(mode!=='cleanup')assert.equal(await readFile(root+`${mode}-${point}.json`).then(()=>true,()=>false),false,'Do not silently rerun a cloud batch');
  else {
    const previous=await load(`${mode}-${point}.json`).catch(()=>null);
    if(previous){records.push(...previous.records);sequence=records.length;}
  }
  async function call(operation,path,{method='POST',json,binary,type,cookie,auth=true,batch=0,index=0,expected}={}){
    if(binary&&++imageCalls>90)throw new Error('Image budget exceeded');
    const sample=`${s.run}-p${point}-b${batch}-${operation}-${index}-${sequence++}`;
    const started=performance.now();let response;
    try{response=await fetch('https://dev.oborozuki-in.net'+path+'?sample='+sample,{method,
      headers:{Origin:'https://dev.oborozuki-in.net',...(auth?{Authorization:'Bearer '+s.token}:{}),...(cookie?{Cookie:cookie}:{}),...(binary?{'Content-Type':type??'image/webp','Idempotency-Key':randomUUID()}:json?{'Content-Type':'application/json'}:{})},
      body:binary??(json?JSON.stringify(json):undefined),signal:AbortSignal.timeout(30000)});
    }catch{records.push({sample,operation,batch,index,status:0,networkError:true});await save(`${mode}-${point}.json`,{run:s.run,point,imageCalls,records});throw new Error('Network probe interrupted');}
    const text=await response.text();let body;
    try{body=text?JSON.parse(text):null;}catch{body={platformError:text.includes('1102')?'1102':text.includes('1101')?'1101':'non-json'};}
    const row={sample,operation,batch,index,status:response.status,expected,passed:expected===undefined||response.status===expected,ray:response.headers.get('cf-ray'),clientElapsedMs:Math.round(performance.now()-started),body};
    records.push(row);await save(`${mode}-${point}.json`,{run:s.run,point,imageCalls,records});
    console.log(JSON.stringify({sample,status:row.status,passed:row.passed,code:body?.error?.code??body?.platformError}));
    return{status:response.status,body,cookie:response.headers.get('set-cookie')?.split(';')[0]};
  }
  const admin='__Host-oborozuki_session='+s.adminToken;
  let owner='__Host-oborozuki_session='+s.userToken;
  const reset=()=>call('maintenance','/__validation/reset-test-limiter',{expected:200});
  const signin=async(username,password,options={})=>{
    const result=await call('login','/api/auth/login',{json:{username,password},expected:200,...options});
    assert.equal(result.status,200,'Login did not complete');assert.ok(result.cookie,'Session missing');return result.cookie;
  };
  if(mode==='screen'){
    await call('status','/__validation/status',{expected:200});
    await call('unauthorized','/__validation/status',{auth:false,expected:404});
    await call('setup','/__validation/setup',{json:{hash,adminToken:s.adminToken,userToken:s.userToken},expected:200});
    for(const operation of ['create','verify','wrong','unknown'])for(let i=0;i<4;i++)await call('bare-'+operation,'/__validation/kdf-'+operation,{json:{hash},index:i,expected:200});
    for(let i=0;i<2;i++){
      const username=s.run+'-screen-'+i;
      const made=await call('account-create','/api/admin/users',{json:{username,password:'Synthetic1!',roles:['STAFF']},cookie:admin,index:i,expected:201});
      assert.equal(made.status,201);const id=made.body.data.id;
      let cookie=await signin(username,'Synthetic1!',{index:i});
      await call('force-change-guard','/api/admin/users',{method:'GET',cookie,index:i,expected:403});
      await call('first-change','/api/auth/change-password',{json:{currentPassword:'Synthetic1!',newPassword:'Synthetic2!'},cookie,index:i,expected:204});
      await call('revoked','/api/auth/me',{method:'GET',cookie,index:i,expected:401});
      cookie=await signin(username,'Synthetic2!',{index:i});
      await call('general-change','/api/auth/change-password',{json:{currentPassword:'Synthetic2!',newPassword:'Synthetic3!'},cookie,index:i,expected:204});
      await call('account-reset',`/api/admin/users/${id}/reset-password`,{json:{password:'Synthetic4!'},cookie:admin,index:i,expected:204});
      cookie=await signin(username,'Synthetic4!',{index:i});
      await call('account-disable',`/api/admin/users/${id}`,{method:'PATCH',json:{active:false},cookie:admin,index:i,expected:204});
      await call('disabled-session','/api/auth/me',{method:'GET',cookie,index:i,expected:401});
      await call('account-reactivate',`/api/admin/users/${id}`,{method:'PATCH',json:{active:true,password:'Synthetic5!'},cookie:admin,index:i,expected:204});
      await signin(username,'Synthetic5!',{index:i});
      await call('wrong-login','/api/auth/login',{json:{username,password:'WrongPassword1!'},index:i,expected:401});
      await call('unknown-login','/api/auth/login',{json:{username:s.run+'-unknown-'+i,password:'Synthetic1!'},index:i,expected:401});
    }
    await reset();
  }
  if(mode==='repeat'){
    let password='Synthetic1!';
    for(let batch=1;batch<=2;batch++){
      await reset();
      for(let i=0;i<20;i++){
        const next=password==='Synthetic2!'?'Synthetic3!':'Synthetic2!';
        const changed=await call('general-change','/api/auth/change-password',{json:{currentPassword:password,newPassword:next},cookie:owner,batch,index:i,expected:204});
        assert.equal(changed.status,204,'Worst-cost operation failed; keep failed evidence');password=next;
        owner=await signin(s.run+'-staff',password,{batch,index:i});
      }
      if(point===10000){
        await reset();
        for(let i=0;i<20;i++){
          await call('account-create','/api/admin/users',{json:{username:s.run+`-bench-${batch}-${i}`,password:'Synthetic1!',roles:['STAFF']},cookie:admin,batch,index:i,expected:201});
          await call('account-reset',`/api/admin/users/${s.user}/reset-password`,{json:{password:'Synthetic1!'},cookie:admin,batch,index:i,expected:204});
          await call('unknown-login','/api/auth/login',{json:{username:s.run+'-unknown-'+i,password:'Synthetic1!'},batch,index:i,expected:401});
        }
        // Reset requests revoked all owner sessions. Complete forced change before next batch.
        owner=await signin(s.run+'-staff','Synthetic1!',{batch,index:99});
        await call('first-change','/api/auth/change-password',{json:{currentPassword:'Synthetic1!',newPassword:'Synthetic2!'},cookie:owner,batch,index:99,expected:204});
        password='Synthetic2!';owner=await signin(s.run+'-staff',password,{batch,index:99});
      }
    }
    await save(`owner-${point}.json`,{cookie:owner});await reset();
  }
  if(mode==='images'){
    owner=(await load(`owner-${point}.json`)).cookie;
    const binary=new Uint8Array(await readFile('.wrangler/canvas-pbkdf2/chromium-dense-a.webp'));
    for(let batch=1;batch<=2;batch++)for(let i=0;i<20;i++)await call('image-publish','/api/staff-portal/avatar',{method:'PUT',binary,cookie:owner,batch,index:i,expected:201});
    const tiny=new Uint8Array(await readFile('.wrangler/canvas-pbkdf2/chromium-tiny.webp'));
    for(const [label,bytes,type] of [['jpeg',tiny,'image/jpeg'],['png',tiny,'image/png'],['svg',new Uint8Array([60,115,118,103,62]),'image/svg+xml'],['truncated',tiny.slice(0,20),'image/webp'],['oversize',new Uint8Array(1572865),'image/webp']])await call('reject-'+label,'/api/staff-portal/avatar',{method:'PUT',binary:bytes,type,cookie:owner,expected:label==='oversize'?413:415});
    const outcomes=await Promise.all(Array.from({length:6},(_,i)=>call('gallery-race','/api/staff-portal/photos',{binary:tiny,cookie:owner,index:i})));
    assert.deepEqual(outcomes.map(r=>r.status).sort(),[201,201,201,201,201,409]);
    await call('retention','/__validation/retention',{expected:200});
    await call('inventory','/__validation/inventory',{expected:200});
  }
  if(mode==='cleanup'){
    await call('cleanup','/__validation/cleanup',{expected:200});
    const counts=await query('SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM staff_profiles) staff,(SELECT count(*) FROM sessions) sessions,(SELECT count(*) FROM media_objects) media,(SELECT count(*) FROM audit_events) audit,(SELECT count(*) FROM login_attempts) attempts,(SELECT count(*) FROM login_blocks) blocks;');
    assert.deepEqual(counts[0].results,[{users:0,staff:0,sessions:0,media:0,audit:0,attempts:0,blocks:0}]);
    await save(`clean-${point}.json`,counts[0].results);
  }
}else throw new Error('Use prepare, screen, repeat, images, cleanup');
