import {beforeAll,beforeEach,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {migrate,seedUser,signin,request} from './phase-two-fixture';
import {staffRankings} from '../../src/server/modules/pos/staff-rankings';
import {tinyWebp} from '../fixtures/media';
import type {CheckoutCheck} from '../../src/shared/pos';
import type {StaffRanking} from '../../src/shared/rankings';
const id=()=>crypto.randomUUID(),now=Date.parse('2032-12-15T00:00:00+08:00'),start=Date.parse('2032-12-01T00:00:00+08:00');
let actor:string,schedule:string,cookie:string,customer:string;
const menu='00000000-0000-4000-8000-000000000011';
beforeAll(async()=>{
 await migrate();
 // These fixtures use explicit historical sessions; keep live calendar defaults out of the isolated database.
 await env.DB.prepare("UPDATE calendar_policy SET effective_date='2099-01-01'").run();
 actor=await seedUser('rank-admin',['ADMIN','POS_OPERATOR']);cookie=await signin('rank-admin');});
beforeEach(async()=>{
 await env.DB.batch(['appointment_sources','order_events','orders','customer_events','customers','pos_operations','staff_ranking_cache','ranking_cache','schedule_events','staff_availabilities','business_dates'].map(t=>env.DB.prepare('DELETE FROM '+t)));
 schedule=id();customer=id();
 await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2032-11-30',1,2,0,'CONFIRMED',?,0,0)").bind(schedule,actor).run();
 await env.DB.prepare("INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,'合成榜客',?,'澳丁',0,0)").bind(customer,customer).run();
});
async function staff(publicFlag=true,key=id()){await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,is_public,rp_levels_json,created_at,updated_at) VALUES(?,'合成角色','合成同名店員','SERVER',?,'[\"LIGHT\"]',0,0)").bind(key,Number(publicFlag)).run();return key;}
async function sale(staffIds:string[],amounts:number[],completed=start,status='COMPLETED',personal=false){
 const order=id();await env.DB.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,total,created_by,created_at,updated_at,completed_at) VALUES(?,?,?,'{}','{}',?,'[]',?,?,0,0,?)").bind(order,customer,schedule,status,amounts.reduce((a,b)=>a+b,0),actor,completed).run();
 for(let i=0;i<staffIds.length;i++){
  let source=menu;
  if(personal){source=id();await env.DB.prepare("INSERT INTO personal_services(id,staff_id,name,price,unit_label,created_at,updated_at) VALUES(?,?,'合成個人服務',1,'組',0,0)").bind(source,staffIds[i]!).run();}
  await env.DB.prepare('INSERT INTO appointment_sources(order_id,source_type,source_id,menu_item_id,personal_service_id,staff_id,quantity,unit_label,amount,snapshot_json) VALUES(?,?,?,?,?,?,1,\'組\',?,\'{}\')').bind(order,personal?'PERSONAL':'MENU',source,personal?null:source,personal?source:null,staffIds[i]!,amounts[i]!).run();
 }
 return order;
}
it('Taiwan checkout month, late/cross-order/multi-staff frozen MENU/PERSONAL revenue; no public/minimum/salary income',async()=>{
 // Public identifiers may legitimately contain the same digits as private revenue totals.
 const a=await staff(true,'00000200-0000-4000-8000-000000000001'),b=await staff(true,'00000300-0000-4000-8000-000000000002');await sale([a,b],[100,200]);await sale([a],[200],start+1,'COMPLETED',true);
 await sale([b],[9999],start-1);await sale([b],[9999],Date.parse('2033-01-01T00:00:00+08:00'));
 await sale([b],[9999],start,'VOIDED');await sale([b],[9999],start,'OPEN');
 await sale([],[]);await env.DB.prepare('UPDATE orders SET total=total+9999,minimum_charge=9999').run();
 await env.DB.prepare('UPDATE menu_items SET price=1,is_active=0 WHERE id=?').bind(menu).run();await env.DB.prepare('UPDATE personal_services SET price=0,deleted_at=1').run();
 const result=await staffRankings(env.DB,now);
 // Exact equality rejects private fields on every entry without matching digits inside IDs.
 expect(result).toEqual({month:'2032-12',entries:[
  {staffId:a,nickname:'合成同名店員',imageId:null,rank:1},
  {staffId:b,nickname:'合成同名店員',imageId:null,rank:2},
 ]});
 const response=await request('/api/public/rankings/staff');expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('no-store');
 expect((await request('/api/public/rankings/staff?month=2032-12')).status).toBe(400);
 const method=await request('/api/public/rankings/staff','POST',{});expect(method.status).toBe(405);expect(method.headers.get('Allow')).toBe('GET, HEAD');
 expect((await staffRankings(env.DB,Date.parse('2033-02-01T00:00:00+08:00'))).entries).toEqual([]);
});
it('qualifies before ranking, zero omitted, competition ties including every tenth place',async()=>{
 const people:string[]=[];
 for(let n=0;n<12;n++){const s=await staff();people.push(s);await sale([s],[n===11?0:n<9?1000-n:1]);}
 const hidden=await staff(false),departed=await staff();await sale([hidden,departed],[999999,999999]);await env.DB.prepare("UPDATE staff_profiles SET employment_status='DEPARTED' WHERE id=?").bind(departed).run();
 let r=await staffRankings(env.DB,now);expect(r.entries).toHaveLength(11);expect(r.entries.slice(-2).map(e=>e.rank)).toEqual([10,10]);expect(r.entries.map(e=>e.staffId)).not.toContain(hidden);expect(r.entries.map(e=>e.staffId)).not.toContain(departed);
 await env.DB.prepare('UPDATE staff_profiles SET is_public=0 WHERE id=?').bind(people[0]!).run();r=await staffRankings(env.DB,now);expect(r.entries).toHaveLength(10);expect(r.entries[0]?.rank).toBe(1);expect(r.entries.map(e=>e.staffId)).not.toContain(people[0]);
 const equal=await staff();await sale([equal],[999]);await env.DB.prepare('UPDATE ranking_state SET revision=revision+1').run();r=await staffRankings(env.DB,now);expect(r.entries.slice(0,3).map(e=>e.rank)).toEqual([1,1,3]);
});
it('hot request skips aggregation/writes, TTL expires, CAS rejects stale hidden data and retries safely',async()=>{
 const a=await staff(),b=await staff();await sale([a,b],[100,10]);await staffRankings(env.DB,now);
 let statements=0;
 const hot=new Proxy(env.DB,{get(target,key){if(key==='prepare')return(sql:string)=>{statements++;expect(sql).not.toContain('WITH revenue');expect(sql).not.toContain('INSERT');return target.prepare(sql);};const value:unknown=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}});
 expect((await staffRankings(hot,now+299999)).entries).toHaveLength(2);expect(statements).toBe(1);
 expect(await env.DB.prepare('SELECT expires_at FROM staff_ranking_cache').first('expires_at')).toBe(now+300000);
 await staffRankings(env.DB,now+300000);expect(await env.DB.prepare('SELECT expires_at FROM staff_ranking_cache').first('expires_at')).toBe(now+600000);
 await env.DB.prepare('DELETE FROM staff_ranking_cache').run();let raced=false;
 const racing=new Proxy(env.DB,{get(target,key){if(key==='prepare')return(sql:string)=>{const statement=target.prepare(sql);if(!sql.includes('INSERT INTO staff_ranking_cache'))return statement;
  return new Proxy(statement,{get(st,p){if(p==='bind')return(...args:(string|number)[])=>{const bound=st.bind(...args);return new Proxy(bound,{get(x,k){if(k==='run')return async()=>{if(!raced){raced=true;await target.prepare('UPDATE staff_profiles SET is_public=0 WHERE id=?').bind(a).run();}return x.run();};const v:unknown=Reflect.get(x,k);return typeof v==='function'?v.bind(x):v;}});};const v:unknown=Reflect.get(st,p);return typeof v==='function'?v.bind(st):v;}});};const value:unknown=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}});
 expect((await staffRankings(racing,now)).entries.map(e=>e.staffId)).toEqual([b]);
 expect(JSON.parse((await env.DB.prepare('SELECT result_json FROM staff_ranking_cache').first<string>('result_json'))!) as StaffRanking).toEqual(await staffRankings(env.DB,now));
});
it('real complete/void invalidate both boards; nickname/avatar updates and hiding revoke anonymous photos',async()=>{
 const a=await staff();await env.DB.prepare('UPDATE menu_items SET is_active=1,price=123 WHERE id=?').bind(menu).run();
 const blank=await staffRankings(env.DB);expect(blank.entries).toEqual([]);
 const order=id();expect((await request('/api/pos/drafts','POST',{id:order,operationId:id(),characterName:'合成真成交',server:'澳丁',scheduleId:schedule,lines:[{menuItemId:menu,staffId:a,quantity:2}],note:'',seatFee:true},cookie)).status).toBe(204);
 const check=(await (await request('/api/pos/orders/'+order+'/check','GET',undefined,cookie)).json<{data:CheckoutCheck}>()).data;
 expect((await request('/api/pos/orders/'+order+'/complete','POST',{operationId:id(),version:check.order.version,token:check.token,expectedTotal:check.order.total},cookie)).status).toBe(204);
 expect(check.order.total).toBe(30246);
 expect(await env.DB.prepare('SELECT amount FROM appointment_sources WHERE order_id=?').bind(order).first('amount')).toBe(246);
 expect((await staffRankings(env.DB)).entries.map(e=>e.staffId)).toEqual([a]);
 const media=await request('/api/admin/staff/'+a,'GET',undefined,cookie);expect(media.status).toBe(200);
 const {exports}=await import('cloudflare:workers');const image=await exports.default.fetch('http://127.0.0.1:5173/api/admin/staff/'+a+'/avatar',{method:'PUT',headers:{Origin:'http://127.0.0.1:5173',Cookie:cookie,'Content-Type':'image/webp','Idempotency-Key':id()},body:tinyWebp()});expect(image.status).toBe(201);
 const photo=(await image.json<{data:{id:string}}>()).data.id;
 expect((await staffRankings(env.DB)).entries[0]?.imageId).toBe(photo);expect((await request('/api/media/'+photo)).status).toBe(200);
 await env.DB.prepare("UPDATE staff_profiles SET nickname='新暱稱' WHERE id=?").bind(a).run();expect((await staffRankings(env.DB)).entries[0]?.nickname).toBe('新暱稱');
 await env.DB.prepare('UPDATE staff_profiles SET is_public=0 WHERE id=?').bind(a).run();expect((await staffRankings(env.DB)).entries).toEqual([]);expect((await request('/api/media/'+photo)).status).toBe(404);
 await env.DB.prepare('UPDATE staff_profiles SET is_public=1 WHERE id=?').bind(a).run();expect((await staffRankings(env.DB)).entries).toHaveLength(1);
 const version=await env.DB.prepare('SELECT version FROM orders WHERE id=?').bind(order).first('version');expect((await request('/api/admin/orders/'+order+'/void','POST',{operationId:id(),version,reason:'合成作廢'},cookie)).status).toBe(204);
 expect((await staffRankings(env.DB)).entries).toEqual([]);expect(await env.DB.prepare('SELECT count(*) n FROM appointment_sources WHERE order_id=?').bind(order).first('n')).toBe(1);
});

it('an in-flight anonymous portrait request cannot publish after staff is hidden during R2 I/O',async()=>{
 const a=await staff();await sale([a],[100]);
 const {exports}=await import('cloudflare:workers');const image=await exports.default.fetch('http://127.0.0.1:5173/api/admin/staff/'+a+'/avatar',{method:'PUT',headers:{Origin:'http://127.0.0.1:5173',Cookie:cookie,'Content-Type':'image/webp','Idempotency-Key':id()},body:tinyWebp()});expect(image.status).toBe(201);const photo=(await image.json<{data:{id:string}}>()).data.id;
 expect((await staffRankings(env.DB,now)).entries[0]?.imageId).toBe(photo);
 const bucket=new Proxy(env.ASSETS_BUCKET,{get(target,key){if(key==='get')return async(objectKey:string)=>{const value=await target.get(objectKey);await env.DB.prepare('UPDATE staff_profiles SET is_public=0 WHERE id=?').bind(a).run();return value;};const value:unknown=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}});
 const {getStaffImage}=await import('../../src/server/modules/media/service');
 await expect(getStaffImage(env.DB,bucket,photo,null)).rejects.toMatchObject({code:'NOT_FOUND'});
 expect((await staffRankings(env.DB,now)).entries).toEqual([]);
});
