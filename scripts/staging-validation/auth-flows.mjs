/* global fetch, AbortSignal */
import console from 'node:console';
import {readFile,writeFile} from 'node:fs/promises';
const root='.wrangler/staging-validation/';
const s=JSON.parse(await readFile(root+'state.json','utf8'));
const {hash}=JSON.parse(await readFile(root+'hash.json','utf8'));const records=[];
const admin='__Host-oborozuki_session='+s.adminToken;const original='__Host-oborozuki_session='+s.userToken;
async function call(label,path,json,cookie,method='POST'){
 const response=await fetch('https://dev.oborozuki-in.net'+path+'?sample='+s.run+'-auth-'+records.length,{method,headers:{Authorization:'Bearer '+s.token,Origin:'https://dev.oborozuki-in.net',...(json?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:json?JSON.stringify(json):undefined,signal:AbortSignal.timeout(30000)});
 const text=await response.text();let body;try{body=text?JSON.parse(text):null;}catch{body={platformError:text.includes('1102')?'1102':'non-json'};}
 const result={label,status:response.status,body,ray:response.headers.get('cf-ray')};records.push(result);console.log(JSON.stringify(result));await writeFile(root+'auth-results.json',JSON.stringify(records,null,2));
 return{status:response.status,body,cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
try{
 const setup=await call('seed synthetic fixtures','/__validation/setup',{hash,adminToken:s.adminToken,userToken:s.userToken});if(setup.status!==200)throw new Error('Setup failed');
 const login1=await call('first device login','/api/auth/login',{username:s.run+s.user,password:'SyntheticCloud1!'});
 const login2=await call('second device login','/api/auth/login',{username:s.run+s.user,password:'SyntheticCloud1!'});
 if(login1.cookie&&login2.cookie){await call('logout first device','/api/auth/logout',undefined,login1.cookie);await call('second device still valid','/api/auth/me',undefined,login2.cookie,'GET');}
 const reset=await call('admin reset','/api/admin/users/'+s.user+'/reset-password',{password:'SyntheticReset1!'},admin);
 if(reset.status===204){
  await call('old session revoked by reset','/api/auth/me',undefined,original,'GET');
  const changed=await call('login reset password','/api/auth/login',{username:s.run+s.user,password:'SyntheticReset1!'});
  if(changed.cookie){
   await call('reset requires change','/api/auth/me',undefined,changed.cookie,'GET');
   await call('self denied before change','/api/staff-portal/profile',undefined,changed.cookie,'GET');
   await call('mandatory password change with full KDF work','/api/auth/change-password',{currentPassword:'SyntheticReset1!',newPassword:'SyntheticChanged1!'},changed.cookie);
  }
 }
 await call('disable account','/api/admin/users/'+s.user,{active:false},admin,'PATCH');
 await call('disabled old session rejected','/api/auth/me',undefined,original,'GET');
 await call('last ADMIN departure is immediate','/api/admin/staff/'+s.staff,{employmentStatus:'DEPARTED'},admin,'PATCH');
 await call('departed ADMIN session rejected','/api/auth/me',undefined,admin,'GET');
}finally{await call('cleanup synthetic fixtures','/__validation/cleanup',{});}
