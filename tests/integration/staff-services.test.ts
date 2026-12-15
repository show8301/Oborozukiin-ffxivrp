import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {migrate,seedUser,signin,request,assertCode} from './phase-two-fixture';
import type {CheckoutCheck,Order,PosCatalog} from '../../src/shared/pos';
import type {PersonalService} from '../../src/shared/services';
const id=()=>crypto.randomUUID();
let admin:string,own:string,pos:string,a:string,b:string,schedule:string;
type Profile={id:string;version:number;rpLevels:string[];offerings:string[];personalServices:PersonalService[]};
async function data<T>(path:string,cookie=pos){const r=await request(path,'GET',undefined,cookie);expect(r.status).toBe(200);return (await r.json() as {data:T}).data;}
const profile=()=>data<Profile>('/api/staff-portal/profile',own);
const patch=async(body:object)=>request('/api/staff-portal/profile','PATCH',{version:(await profile()).version,...body},own);
beforeAll(async()=>{
 await migrate();a=id();b=id();
 for(const [key,name] of [[a,'合成服務甲'],[b,'合成服務乙']])await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,is_public,created_at,updated_at) VALUES(?,?,?,'SERVER',1,0,0)").bind(key!,name!,name!).run();
 await seedUser('svc-admin',['ADMIN']);await seedUser('svc-own',['STAFF'],a);await seedUser('svc-pos',['POS_OPERATOR']);admin=await signin('svc-admin');own=await signin('svc-own');pos=await signin('svc-pos');
 schedule=id();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2026-12-15',?,?,0,'CONFIRMED',(SELECT id FROM users WHERE username='svc-admin'),0,0)").bind(schedule,Date.now()-100000,Date.now()+3600000).run();
});
it('owner/admin editing, stable IDs, stale versions, foreign ID rejection, public whitelist and batched catalog eligibility',async()=>{
 const service={id:id(),name:'合成個人服務',price:1234,unitLabel:'組'};
 expect((await patch({rpLevels:['LIGHT'],offerings:['PHOTO_UNSIGNED'],personalServices:[service]})).status).toBe(200);
 const stale=await profile();expect((await patch({introduction:'介紹'})).status).toBe(200);
 await assertCode(await request('/api/staff-portal/profile','PATCH',{version:stale.version,personalServices:[]},own),409,'CONFLICT');
 await assertCode(await request('/api/admin/staff/'+b,'PATCH',{version:1,personalServices:[]},own),403,'FORBIDDEN');
 await assertCode(await request('/api/admin/staff/'+b,'PATCH',{version:1,personalServices:[service]},admin),409,'CONFLICT');
 expect((await data<Profile>('/api/admin/staff/'+b,admin)).personalServices).toEqual([]);
 const catalog=await data<PosCatalog>('/api/pos/catalog');expect(catalog.staff.find(s=>s.id===a)).toMatchObject({rpLevels:['LIGHT'],offerings:['PHOTO_UNSIGNED'],personalServices:[service]});
 const publicProfile=await data<Record<string,unknown>>('/api/public/staff/'+a);expect(publicProfile.personalServices).toEqual([service]);for(const key of ['version','employmentStatus','isPublic','userId','passwordHash'])expect(publicProfile).not.toHaveProperty(key);
 const groups=await data<Record<string,Profile[]>>('/api/public/staff');expect(Object.values(groups).flat().find(s=>s.id===a)?.personalServices).toEqual([service]);
});
async function draft(lines:object[]){const orderId=id();const response=await request('/api/pos/drafts','POST',{id:orderId,operationId:id(),characterName:'合成服務客 '+orderId,server:'澳丁',scheduleId:schedule,lines,note:''},pos);return {id:orderId,response};}
const line=(staffId=a,menuItemId='00000000-0000-4000-8000-000000000011')=>({menuItemId,staffId,quantity:1});
async function check(orderId:string){return data<CheckoutCheck>('/api/pos/orders/'+orderId+'/check');}
async function action(orderId:string,action:'complete'|'sync',c:CheckoutCheck,key=id()){return request('/api/pos/orders/'+orderId+'/'+action,'POST',{operationId:key,version:c.order.version,token:c.token,expectedTotal:c.order.total},pos);}
it('reject forged qualification/source, merge only same source+staff; monetary source and frozen snapshots, zero and huge safe quantity',async()=>{
 await assertCode((await draft([line(b)])).response,400,'VALIDATION_FAILED');
 await assertCode((await draft([line(a,'00000000-0000-4000-8000-000000000013')])).response,400,'VALIDATION_FAILED');
 const personal=(await profile()).personalServices[0]!;
 await assertCode((await draft([{menuItemId:null,personalServiceId:personal.id,staffId:b,quantity:1}])).response,400,'VALIDATION_FAILED');
 await assertCode((await draft([{...line(),personalServiceId:personal.id}])).response,400,'VALIDATION_FAILED');
 const {id:orderId,response}=await draft([line(),line(),{menuItemId:null,personalServiceId:personal.id,staffId:a,quantity:3}]);expect(response.status).toBe(204);let c=await check(orderId);expect(c.order.lines).toHaveLength(2);expect(c.order.total).toBe(403702);expect(c.order.lines[0]).toMatchObject({quantity:2,unitMinutes:null});
 const key=id();expect((await action(orderId,'complete',c,key)).status).toBe(204);expect((await action(orderId,'complete',c,key)).status).toBe(204);
 const sources=(await env.DB.prepare('SELECT source_type,source_id,quantity,unit_minutes,unit_label,amount FROM appointment_sources WHERE order_id=? ORDER BY source_type').bind(orderId).all()).results;
 expect(sources).toEqual([{source_type:'MENU',source_id:line().menuItemId,quantity:2,unit_minutes:null,unit_label:'份',amount:400000},{source_type:'PERSONAL',source_id:personal.id,quantity:3,unit_minutes:null,unit_label:'組',amount:3702}]);
 const completed=await data<Order>('/api/pos/orders/'+orderId);
 expect((await patch({personalServices:[{...personal,name:'改名',price:0,unitLabel:'回'}]})).status).toBe(200);expect(await data<Order>('/api/pos/orders/'+orderId)).toEqual(completed);
 const zero=await draft([{menuItemId:null,personalServiceId:personal.id,staffId:a,quantity:Number.MAX_SAFE_INTEGER}]);expect(zero.response.status).toBe(204);c=await check(zero.id);expect(c.order.total).toBe(0);expect((await action(zero.id,'complete',c)).status).toBe(204);
});
it('OPEN price/unit change, repeat race, explicit sync, cancellation/deletion removes; empty stays OPEN; no historical mutation',async()=>{
 const personal=(await profile()).personalServices[0]!;
 const {id:orderId,response}=await draft([{menuItemId:null,personalServiceId:personal.id,staffId:a,quantity:2},line()]);expect(response.status).toBe(204);let c=await check(orderId);
 expect((await patch({personalServices:[{...personal,price:200,unitLabel:'盒'}]})).status).toBe(200);
 await assertCode(await action(orderId,'complete',c),409,'CONFLICT');c=await check(orderId);expect(c.changes[0]).toMatchObject({newPrice:200});expect((await data<Order>('/api/pos/orders/'+orderId)).lines[0]?.unitPrice).toBe(0);
 expect((await patch({personalServices:[{...personal,price:300,unitLabel:'盒'}]})).status).toBe(200);await assertCode(await action(orderId,'sync',c),409,'CONFLICT');c=await check(orderId);expect((await action(orderId,'sync',c)).status).toBe(204);c=await check(orderId);expect(c.changes).toEqual([]);expect(c.order.total).toBe(200600);
 expect((await patch({personalServices:[],rpLevels:[]})).status).toBe(200);c=await check(orderId);expect(c.changes.map(x=>x.newPrice)).toEqual([null,null]);expect(c.order.lines).toHaveLength(2);expect((await action(orderId,'sync',c)).status).toBe(204);c=await check(orderId);expect(c.order.lines).toEqual([]);await assertCode(await action(orderId,'complete',c),409,'CONFLICT');expect(c.order.status).toBe('OPEN');
 expect((await data<Profile>('/api/public/staff/'+a)).personalServices).toEqual([]);expect(await env.DB.prepare('SELECT deleted_at FROM personal_services WHERE id=?').bind(personal.id).first('deleted_at')).not.toBeNull();
 await assertCode(await patch({personalServices:[personal]}),409,'CONFLICT');
});
it('admin reorder is atomic/versioned, failure preserves; inactive/hidden public exclusion',async()=>{
 const rows=await data<Profile[]>('/api/admin/staff',admin);const entries=rows.map(({id,version})=>({id,version})).reverse();expect((await request('/api/admin/staff/order','PATCH',{entries},admin)).status).toBe(204);
 expect((await data<Profile[]>('/api/admin/staff',admin)).map(p=>p.id)).toEqual(entries.map(p=>p.id));await assertCode(await request('/api/admin/staff/order','PATCH',{entries},admin),409,'CONFLICT');
 await assertCode(await request('/api/admin/staff/order','PATCH',{entries},pos),403,'FORBIDDEN');
 const p=await data<Profile>('/api/admin/staff/'+a,admin);expect((await request('/api/admin/staff/'+a,'PATCH',{version:p.version,isPublic:false},admin)).status).toBe(200);await assertCode(await request('/api/public/staff/'+a),404,'NOT_FOUND');
});

it('departure invalidates personal service and sync can remove it without a permanent version conflict',async()=>{
 const p=await data<Profile>('/api/admin/staff/'+b,admin),personal={id:id(),name:'合成離職服務',price:80,unitLabel:'趟'};
 expect((await request('/api/admin/staff/'+b,'PATCH',{version:p.version,personalServices:[personal]},admin)).status).toBe(200);
 const d=await draft([{menuItemId:null,personalServiceId:personal.id,staffId:b,quantity:1}]);expect(d.response.status).toBe(204);
 const current=await data<Profile>('/api/admin/staff/'+b,admin);expect((await request('/api/admin/staff/'+b,'PATCH',{version:current.version,employmentStatus:'DEPARTED'},admin)).status).toBe(200);
 const c=await check(d.id);expect(c.changes[0]?.newPrice).toBeNull();expect((await action(d.id,'sync',c)).status).toBe(204);expect((await check(d.id)).order.lines).toEqual([]);
 await assertCode(await request('/api/public/staff/'+b),404,'NOT_FOUND');
});
