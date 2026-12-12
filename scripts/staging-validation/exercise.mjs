/* global fetch, AbortSignal, performance */
import {TextEncoder,TextDecoder} from "node:util";
import console from 'node:console';
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const root='.wrangler/staging-validation/';
const s=JSON.parse(await readFile(root+'state.json','utf8'));
const {hash}=JSON.parse(await readFile(root+'hash.json','utf8'));
const results=[];let sequence=0;let imageCalls=0;let publishedAvatar;
async function call(label,path,{method='POST',json,binary,type,cookie,auth=true,origin='https://dev.oborozuki-in.net',expected}={}){
 if(binary&&++imageCalls>100)throw new Error('Transformation budget reached');
 const started=performance.now();
 const headers={Origin:origin,...(auth?{Authorization:'Bearer '+s.token}:{}),...(cookie?{Cookie:cookie}:{}),...(binary?{'Content-Type':type,'Idempotency-Key':randomUUID()}:json?{'Content-Type':'application/json'}:{})};
 const response=await fetch('https://dev.oborozuki-in.net'+path+(path.includes('?')?'&':'?')+'sample='+s.run+'-'+(++sequence),{method,headers,body:binary??(json?JSON.stringify(json):undefined),signal:AbortSignal.timeout(60_000)});
 const raw=await response.arrayBuffer();let body;
 const contentType=response.headers.get('content-type')??'';
 if(contentType.includes('json'))body=JSON.parse(new TextDecoder().decode(raw));
 else if(contentType.startsWith('image/'))body={type:contentType,bytes:raw.byteLength};
 else{const t=new TextDecoder().decode(raw);body={platformError:t.includes('1102')?'1102':t.includes('1101')?'1101':'non-json'};}
 const outcome={label,status:response.status,expected,passed:expected===undefined||response.status===expected,ray:response.headers.get('cf-ray'),elapsedMs:Math.round(performance.now()-started),body};
 if(response.headers.has('set-cookie'))outcome.cookieAttributes=response.headers.get('set-cookie').split(';').slice(1);
 results.push(outcome);console.log(JSON.stringify(outcome));
 await writeFile(root+'exercise-results.json',JSON.stringify({run:s.run,imageCalls,results},null,2));
 return {body,response};
}
const adminCookie='__Host-oborozuki_session='+s.adminToken;
const userCookie='__Host-oborozuki_session='+s.userToken;
try{
 await call('public login remains gated','/api/auth/login',{json:{},auth:false,expected:503});
 const setup=await call('synthetic fixture setup','/__validation/setup',{json:{hash,adminToken:s.adminToken,userToken:s.userToken},expected:200});
 if(setup.response.status!==200)throw new Error('Cannot seed controlled fixtures');
 await call('admin me secure HTTPS cookie','/api/auth/me',{method:'GET',cookie:adminCookie,expected:200});
 await call('session exact 24h boundary','/__validation/session-expiry',{json:{token:s.adminToken},expected:200});
 await call('unauthenticated','/api/admin/users',{method:'GET',expected:401});
 await call('staff cannot list accounts','/api/admin/users',{method:'GET',cookie:userCookie,expected:403});
 await call('cross origin rejection','/api/staff-portal/profile',{method:'PATCH',cookie:userCookie,origin:'https://foreign.invalid',json:{introduction:'synthetic'},expected:403});
 await call('owner update','/api/staff-portal/profile',{method:'PATCH',cookie:userCookie,json:{introduction:'Cloud synthetic profile',keywords:['synthetic'],rpLevels:['LIGHT']},expected:200});
 await call('protect last ADMIN','/api/admin/users/'+s.admin,{method:'PATCH',cookie:adminCookie,json:{roles:['STAFF']},expected:409});
 await call('remove role on next request','/api/admin/users/'+s.user,{method:'PATCH',cookie:adminCookie,json:{roles:['POS_OPERATOR']},expected:204});
 await call('removed STAFF cannot access self','/api/staff-portal/profile',{method:'GET',cookie:userCookie,expected:403});
 await call('restore test STAFF role','/api/admin/users/'+s.user,{method:'PATCH',cookie:adminCookie,json:{roles:['STAFF']},expected:204});
 await call('owner cannot modify administrative fields','/api/staff-portal/profile',{method:'PATCH',cookie:userCookie,json:{sortOrder:1},expected:400});
 for(const [name,type,expected] of [['small.jpeg','image/jpeg',200],['small.png','image/png',200],['small.webp','image/webp',200],['avatar.png','image/png',200],['boundary-24mp.png','image/png',200],['edge-8192.png','image/png',200],['over-edge.png','image/png',422],['over-pixels.png','image/png',422],['animated.webp','image/webp',422]]){
  await call('image '+name,'/__validation/image',{binary:await readFile(root+'fixtures/'+name),type,expected});
 }
 const png=await readFile(root+'fixtures/small.png');
 await call('image MIME mismatch','/__validation/image',{binary:png,type:'image/jpeg',expected:422});
 await call('image truncated','/__validation/image',{binary:png.subarray(0,png.length-5),type:'image/png',expected:422});
 await call('image active SVG rejected','/__validation/image',{binary:new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),type:'image/svg+xml',expected:422});
 await call('image original bytes over 20 MiB','/__validation/image',{binary:new Uint8Array(20*1024*1024+1),type:'image/png',expected:422});
 await Promise.all(Array.from({length:3},(_,i)=>call('concurrent normalize '+i,'/__validation/image?edge=2048',{binary:png,type:'image/png',expected:200})));
 const avatar=await call('R2 private avatar upload','/api/staff-portal/avatar',{method:'PUT',binary:png,type:'image/png',cookie:userCookie,expected:201});
 const old=avatar.body.data?.id;
 if(old){
  await call('R2 anonymous private denied','/api/media/'+old,{method:'GET',auth:false,expected:404});
  await call('R2 owner private read','/api/media/'+old,{method:'GET',cookie:userCookie,expected:200});
  await call('admin publish synthetic profile','/api/admin/staff/'+s.profile,{method:'PATCH',cookie:adminCookie,json:{isPublic:true},expected:200});
  await call('R2 public read','/api/media/'+old,{method:'GET',auth:false,expected:200});
  const replaced=await call('R2 avatar replacement','/api/staff-portal/avatar',{method:'PUT',binary:png,type:'image/png',cookie:userCookie,expected:201});
  publishedAvatar=replaced.body.data?.id;
  await call('old avatar unavailable immediately','/api/media/'+old,{method:'GET',auth:false,expected:404});
  await call('seven-day retained metadata','/__validation/media-retention',{json:{},expected:200});
 }
 const photos=await Promise.all(Array.from({length:6},(_,i)=>call('concurrent gallery slot '+i,'/api/staff-portal/photos',{binary:png,type:'image/png',cookie:userCookie})));
 console.log(JSON.stringify({galleryStatuses:photos.map(p=>p.response.status).sort()}));
 const galleryOk=photos.map(p=>p.response.status).sort().join(',')==='201,201,201,201,201,409';
 results.push({label:'five gallery slots under concurrency',passed:galleryOk});
 for(let index=0;index<5;index++)await call('account limiter failure '+index,'/__validation/limiter',{json:{key:'account',index,failed:true},expected:200});
 await call('account limiter blocks sixth','/__validation/limiter',{json:{key:'account',index:5,failed:true},expected:200});
 await call('account limiter temporal recovery','/__validation/limiter',{json:{key:'account',index:6,failed:false,offset:900001},expected:200});
 for(let index=0;index<31;index++)await call('IP limiter attempt '+index,'/__validation/limiter',{json:{key:'ip',index,failed:false},expected:200});
 await call('IP limiter temporal recovery','/__validation/limiter',{json:{key:'ip',index:31,failed:false,offset:900001},expected:200});
 await call('actual login success probe','/api/auth/login',{json:{username:s.run+s.user,password:'SyntheticCloud1!'}});
 await call('actual login wrong probe','/api/auth/login',{json:{username:s.run+s.user,password:'WrongCloud1!'}});
 await call('forced change/reset probe','/api/admin/users/'+s.user+'/reset-password',{cookie:adminCookie,json:{password:'SyntheticReset1!'}});
 await call('departure revokes session','/api/admin/staff/'+s.profile,{method:'PATCH',cookie:adminCookie,json:{employmentStatus:'DEPARTED'},expected:200});
 if(publishedAvatar)await call('departed picture denied','/api/media/'+publishedAvatar,{method:'GET',auth:false,expected:404});
 await call('departed session denied','/api/auth/me',{method:'GET',cookie:userCookie,expected:401});
 await call('admin logout only current session','/api/auth/logout',{cookie:adminCookie,expected:204});
 await call('logout session revoked','/api/auth/me',{method:'GET',cookie:adminCookie,expected:401});
} finally{
 await call('cleanup synthetic fixtures','/__validation/cleanup',{json:{},expected:200});
 await writeFile(root+'exercise-results.json',JSON.stringify({run:s.run,imageCalls,results},null,2));
}
console.log(JSON.stringify({cases:results.length,failed:results.filter(r=>!r.passed).map(r=>r.label),imageCalls}));
