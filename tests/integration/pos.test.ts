import { beforeAll,beforeEach,expect,it } from 'vitest';
import { env } from 'cloudflare:workers';
import { migrate,seedUser,signin,request,assertCode } from './phase-two-fixture';
import type { CheckoutCheck,Order,PosCatalog } from '../../src/shared/pos';
import { rankings } from '../../src/server/modules/pos/records';
let admin:string,pos:string,staff:string,staffId:string,secondStaff:string,scheduleId:string,itemId:string;
const root='/api/pos';
async function data<T>(path:string,cookie=pos):Promise<T>{const r=await request(path,'GET',undefined,cookie);expect(r.status).toBe(200);return (await r.json() as {data:T}).data;}
const op=()=>crypto.randomUUID();
async function customer(name='合成客人 '+op()){const id=op();expect((await request(root+'/customers','POST',{operationId:op(),id,characterName:name,server:'伊弗利特'},pos)).status).toBe(201);return id;}
async function open(customerId?:string,id=op()){expect((await request(root+'/orders','POST',{operationId:op(),id,customerId:customerId??await customer(),scheduleId},pos)).status).toBe(204);return id;}
async function order(id:string){return data<Order>(root+'/orders/'+id);}
async function cart(id:string,lines:object[],version?:number){return request(root+'/orders/'+id+'/cart','PUT',{operationId:op(),version:version??(await order(id)).version,lines,note:'合成備註'},pos);}
const line=(quantity=1,menuItemId=itemId,attribution:string|null=null)=>({menuItemId,staffId:attribution,quantity});
async function check(id:string){return data<CheckoutCheck>(root+'/orders/'+id+'/check');}
async function complete(id:string,key=op()){const c=await check(id);return request(root+'/orders/'+id+'/complete','POST',{operationId:key,version:c.order.version,expectedTotal:c.order.total,token:c.token},pos);}
beforeAll(async()=>{await migrate();await env.DB.prepare("UPDATE calendar_policy SET effective_date='2099-01-01'").run();staffId=op();await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'合成指名','合成指名','FRONT_DESK',0,0)").bind(staffId).run();secondStaff=op();await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'合成第二店員','合成第二店員','APPOINTMENT',0,0)").bind(secondStaff).run();await seedUser('pos-admin',['ADMIN']);await seedUser('pos-only',['POS_OPERATOR']);await seedUser('pos-staff',['STAFF'],staffId);admin=await signin('pos-admin');pos=await signin('pos-only');staff=await signin('pos-staff');});
beforeEach(async()=>{
 await env.DB.exec('DROP TRIGGER IF EXISTS synthetic_pos_audit');
 await env.DB.batch(['appointment_sources','order_events','orders','customer_events','customers','pos_operations','ranking_cache','schedule_events','staff_availabilities','business_dates'].map(t=>env.DB.prepare('DELETE FROM '+t)));
 scheduleId=op();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2026-12-15',?,?,0,'CONFIRMED',(SELECT id FROM users WHERE username='pos-admin'),0,0)").bind(scheduleId,Date.now()-3600000,Date.now()+3600000).run();
 itemId=op();await env.DB.prepare("INSERT INTO menu_items(id,category_id,name,price,is_active,created_at,updated_at) VALUES(?,'00000000-0000-4000-8000-000000000001','合成飲品',123,1,0,0)").bind(itemId).run();
});
it('role, pure POS no binding, CSRF, white list, unknown method',async()=>{
 await assertCode(await request(root+'/catalog'),401,'UNAUTHENTICATED');await assertCode(await request(root+'/catalog','GET',undefined,staff),403,'FORBIDDEN');expect((await request(root+'/catalog','GET',undefined,admin)).status).toBe(200);
 await assertCode(await request(root+'/customers','POST',{operationId:op(),id:op(),characterName:'x',server:'自由輸入'},pos),400,'VALIDATION_FAILED');
 await assertCode(await request(root+'/customers','POST',{},pos,'https://evil.test'),403,'CSRF_REJECTED');expect((await request(root+'/catalog','DELETE',undefined,pos)).status).toBe(405);
 await assertCode(await request('/api/admin/orders','GET',undefined,pos),403,'FORBIDDEN');
});
it('multiple OPEN per customer under concurrency; stale writes and audit failure roll back',async()=>{
 const c=await customer(),ids=[op(),op()];const rs=await Promise.all(ids.map(id=>request(root+'/orders','POST',{operationId:op(),id,customerId:c,scheduleId},pos)));expect(rs.map(r=>r.status).sort()).toEqual([204,204]);const id=ids[rs.findIndex(r=>r.status===204)]!;
 const writes=await Promise.all([cart(id,[line()],1),cart(id,[line(2)],1)]);expect(writes.map(r=>r.status).sort()).toEqual([204,409]);
 const previous=await order(id);await env.DB.exec("CREATE TRIGGER synthetic_pos_audit BEFORE INSERT ON order_events WHEN NEW.action='CART_UPDATED' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_FAIL'); END");await assertCode(await cart(id,[line(3)]),500,'INTERNAL_ERROR');expect(await order(id)).toEqual(previous);
});
it('default active session, manual only without active, none blocks; midnight keeps original',async()=>{
 const c=await data<PosCatalog>(root+'/catalog');expect(c.currentScheduleId).toBe(scheduleId);
 const other=op();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2037-10-10',2138796000000,2138810400000,0,'CONFIRMED',(SELECT id FROM users WHERE username='pos-admin'),0,0)").bind(other).run();
 await assertCode(await request(root+'/orders','POST',{operationId:op(),id:op(),customerId:await customer(),scheduleId:other},pos),409,'CONFLICT');
 await env.DB.prepare('UPDATE business_dates SET starts_at=starts_at-7200000,ends_at=ends_at-7200000 WHERE id=?').bind(scheduleId).run();expect((await data<PosCatalog>(root+'/catalog')).currentScheduleId).toBeNull();
 const id=op();expect((await request(root+'/orders','POST',{operationId:op(),id,customerId:await customer(),scheduleId:other},pos)).status).toBe(204);expect((await order(id)).scheduleId).toBe(other);
 await expect(env.DB.prepare("UPDATE business_dates SET status='CANCELLED'").run()).rejects.toThrow('CALENDAR_CONFLICT');
 const closed=op();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2038-10-10',2169900000000,2169914400000,0,'CANCELLED',(SELECT id FROM users WHERE username='pos-admin'),0,0)").bind(closed).run();await assertCode(await request(root+'/orders','POST',{operationId:op(),id:op(),customerId:await customer(),scheduleId:closed},pos),409,'CONFLICT');
});
it('dynamic arbitrary appointment menu, required attribution, merging, safe overflow, sources',async()=>{
 await env.DB.prepare("UPDATE menu_items SET service_code=NULL WHERE service_code='PHOTO_UNSIGNED'").run();await env.DB.prepare("UPDATE menu_items SET is_appointment=1,service_code='PHOTO_UNSIGNED',price=777,name='全新指名項目',is_public=0 WHERE id=?").bind(itemId).run();await env.DB.prepare("UPDATE staff_profiles SET offerings_json='[\"PHOTO_UNSIGNED\"]' WHERE id IN(?,?)").bind(staffId,secondStaff).run();const id=await open();
 await assertCode(await cart(id,[line()]),400,'VALIDATION_FAILED');expect((await cart(id,[line(2,itemId,staffId),line(3,itemId,staffId)])).status).toBe(204);expect((await order(id)).lines).toMatchObject([{quantity:5,unitPrice:777,staffId,unitMinutes:null}]);
 await assertCode(await cart(id,[line(Number.MAX_SAFE_INTEGER,itemId,staffId)]),400,'VALIDATION_FAILED');expect((await cart(id,[line(5,itemId,staffId),line(2,itemId,secondStaff)])).status).toBe(204);expect((await order(id)).lines).toHaveLength(2);expect((await complete(id)).status).toBe(204);const sources=(await env.DB.prepare('SELECT staff_id,quantity FROM appointment_sources WHERE order_id=? ORDER BY quantity DESC').bind(id).all()).results;expect(sources).toEqual([{staff_id:staffId,quantity:5},{staff_id:secondStaff,quantity:2}]);
});
it('price changes require notice, sync confirmation, recheck, checkout retry once; snapshots frozen',async()=>{
 const id=await open();expect((await cart(id,[line(2)])).status).toBe(204);const old=await check(id);
 await env.DB.prepare("UPDATE menu_items SET price=456,name='改名飲品',version=version+1 WHERE id=?").bind(itemId).run();await assertCode(await request(root+'/orders/'+id+'/complete','POST',{operationId:op(),version:old.order.version,token:old.token,expectedTotal:old.order.total},pos),409,'CONFLICT');expect((await order(id)).total).toBe(246);
 let c=await check(id);expect(c.changes).toMatchObject([{oldPrice:123,newPrice:456}]);await env.DB.prepare('UPDATE menu_items SET price=789,version=version+1 WHERE id=?').bind(itemId).run();await assertCode(await request(root+'/orders/'+id+'/sync','POST',{operationId:op(),version:c.order.version,token:c.token},pos),409,'CONFLICT');
 c=await check(id);expect((await request(root+'/orders/'+id+'/sync','POST',{operationId:op(),version:c.order.version,token:c.token},pos)).status).toBe(204);c=await check(id);expect(c.order.total).toBe(1578);const payload={operationId:op(),version:c.order.version,token:c.token,expectedTotal:c.order.total};
 const rs=await Promise.all([request(root+'/orders/'+id+'/complete','POST',payload,pos),request(root+'/orders/'+id+'/complete','POST',payload,pos)]);expect(rs.map(r=>r.status)).toEqual([204,204]);expect(await env.DB.prepare("SELECT count(*) FROM order_events WHERE order_id=? AND action='COMPLETE'").bind(id).first('count(*)')).toBe(1);
 await env.DB.prepare('UPDATE menu_items SET price=1,version=version+1 WHERE id=?').bind(itemId).run();expect((await order(id)).total).toBe(1578);await assertCode(await cart(id,[line()]),409,'CONFLICT');
});
it('unavailable removes whole line only after sync, empty remains OPEN; nonempty zero completes',async()=>{
 const id=await open();await cart(id,[line()]);await env.DB.prepare('UPDATE menu_items SET is_active=0,version=version+1 WHERE id=?').bind(itemId).run();const c=await check(id);expect(c.changes[0]?.newPrice).toBeNull();expect((await order(id)).lines).toHaveLength(1);
 expect((await request(root+'/orders/'+id+'/sync','POST',{operationId:op(),version:c.order.version,token:c.token},pos)).status).toBe(204);await assertCode(await complete(id),409,'CONFLICT');expect((await order(id)).status).toBe('OPEN');
 await env.DB.prepare('UPDATE menu_items SET is_active=1,price=0,version=version+1 WHERE id=?').bind(itemId).run();expect((await cart(id,[line()])).status).toBe(204);expect((await complete(id)).status).toBe(204);
});
it('cancel and ADMIN void with reason preserve lines, exclude valid totals; customer rename keeps identity/history',async()=>{
 const customerId=await customer('合成原名'),id=await open(customerId);await cart(id,[line()]);await complete(id);const done=await order(id);
 await assertCode(await request('/api/admin/orders/'+id+'/void','POST',{operationId:op(),version:done.version,reason:'錯單'},pos),403,'FORBIDDEN');await assertCode(await request('/api/admin/orders/'+id+'/void','POST',{operationId:op(),version:done.version,reason:'  '},admin),400,'VALIDATION_FAILED');
 const h=await data<{customer:{version:number}}>('/api/admin/customers/'+customerId+'/history',admin);expect((await request('/api/admin/customers/'+customerId,'PATCH',{operationId:op(),version:h.customer.version,characterName:'合成新名',server:'巴哈姆特',hideRanking:false},admin)).status).toBe(204);expect((await order(id)).customer.characterName).toBe('合成原名');
 expect((await request('/api/admin/orders/'+id+'/void','POST',{operationId:op(),version:done.version,reason:'合成錯單'},admin)).status).toBe(204);expect((await order(id)).lines).toEqual(done.lines);
 const results=await data<{summary:{effectiveCount:number;effectiveTotal:number}}>('/api/admin/orders',admin);expect(results.summary).toMatchObject({effectiveCount:0,effectiveTotal:0});
 const second=await open(customerId);expect((await request(root+'/orders/'+second+'/cancel','POST',{operationId:op(),version:1},pos)).status).toBe(204);expect((await order(second)).status).toBe('CANCELLED');
});
it('ranking Taiwan month, tenth ties, zeros, hidden; revision invalidates cached privacy',async()=>{
 const now=Date.parse('2032-12-15T00:00:00Z');const before=Date.parse('2032-11-30T23:59:59+08:00'),inside=Date.parse('2032-12-01T00:00:00+08:00');
 for(let n=0;n<12;n++){const c=await customer('排名合成'+String(n).padStart(2,'0'));const id=await open(c);await env.DB.prepare("UPDATE orders SET status='COMPLETED',total=?,completed_at=? WHERE id=?").bind(n===11?0:n<9?1000-n:1,inside,id).run();}
 const extra=await open();await env.DB.prepare("UPDATE orders SET status='COMPLETED',total=999999,completed_at=? WHERE id=?").bind(before,extra).run();
 const ranking=await rankings(env.DB,now);expect(ranking.entries).toHaveLength(11);expect(ranking.entries.slice(-2).map(r=>r.rank)).toEqual([10,10]);expect(ranking.entries[0]?.amount).toBe(1000);
 const c=(await data<{customer:{id:string;version:number;characterName:string;server:string}}>( '/api/admin/customers/'+(await order(extra)).customerId+'/history',admin)).customer;
 expect((await request('/api/admin/customers/'+c.id,'PATCH',{operationId:op(),version:c.version,characterName:c.characterName,server:c.server,hideRanking:true},admin)).status).toBe(204);
 expect(await env.DB.prepare('SELECT count(*) n FROM ranking_cache c JOIN ranking_state s ON c.revision=s.revision').first('n')).toBe(0);
 expect((await rankings(env.DB,Date.parse('2033-01-01T00:00:00+08:00'))).entries).toEqual([]);
});
it('filters summaries independent of pages, CSV BOM/formula defense, customer conflict no merge',async()=>{
 const c=await customer('=合成公式'),id=await open(c);await cart(id,[line()]);await complete(id);
 const row=await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<Record<string,string|number|null>>();
 await env.DB.batch(Array.from({length:51},()=>env.DB.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,total,created_by,created_at,updated_at,completed_at) SELECT ?,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,total,created_by,created_at,updated_at,completed_at FROM orders WHERE id=?").bind(op(),id)));
 const first=await data<{orders:Order[];summary:unknown}>('/api/admin/orders?status=COMPLETED',admin),second=await data<{orders:Order[];summary:unknown}>('/api/admin/orders?status=COMPLETED&offset=50',admin);expect(first.orders).toHaveLength(50);expect(second.orders).toHaveLength(2);expect(first.summary).toEqual(second.summary);expect(first.summary).toMatchObject({effectiveCount:52,effectiveTotal:6396});
 const csv=await request('/api/admin/orders/export?status=COMPLETED','GET',undefined,admin);expect(csv.status).toBe(200);const bytes=new Uint8Array(await csv.arrayBuffer());expect([...bytes.slice(0,3)]).toEqual([239,187,191]);const text=new TextDecoder().decode(bytes);expect(text).toContain("'=合成公式");expect(text.trim().split('\r\n')).toHaveLength(53);
 expect(row?.customer_id).toBe(c);const other=await customer('另一位合成');await assertCode(await request('/api/admin/customers/'+other,'PATCH',{operationId:op(),version:1,characterName:'=合成公式',server:'伊弗利特',hideRanking:false},admin),409,'CONFLICT');
});

it('menu appointment flag is editable and legacy payload remains compatible; replay normalized create',async()=>{
 const item={id:op(),categoryId:'00000000-0000-4000-8000-000000000001',name:'任意新服務',description:'',unitLabel:'份',price:333,sortOrder:0,isActive:true,isPublic:false,gameItemName:'',internalNote:'',isLimited:false,isRecommended:false,isAppointment:true};
 const create=()=>request('/api/admin/menu/items','POST',item,admin);const response=await create();expect(response.status).toBe(201);expect(await response.json()).toMatchObject({data:{isAppointment:true,unitMinutes:null,kind:'GENERAL',unitLabel:'份'}});expect((await create()).status).toBe(201);
 const {id:unused,...body}=item;expect(unused).toBe(item.id);const {isAppointment:omitted,...legacy}=body;expect(omitted).toBe(true);
 expect((await request('/api/admin/menu/items/'+item.id,'PATCH',{...legacy,version:1},admin)).status).toBe(200);expect((await data<PosCatalog>(root+'/catalog')).items.find(i=>i.id===item.id)?.isAppointment).toBe(true);
 expect((await request('/api/admin/menu/items/'+item.id,'PATCH',{...body,isAppointment:false,version:2},admin)).status).toBe(200);expect((await data<PosCatalog>(root+'/catalog')).items.find(i=>i.id===item.id)?.unitMinutes).toBeNull();
});

it('atomic draft resolves one customer concurrently, independent orders, operation replay and ranking sum',async()=>{
 const name='合成新草稿 '+op(),draft=(id=op())=>({operationId:op(),id,characterName:name,server:'伊弗利特',scheduleId,lines:[line(2)],note:'一次儲存'});
 const a=draft(),b={...draft(),characterName:name.toUpperCase()};const rs=await Promise.all([request(root+'/drafts','POST',a,pos),request(root+'/drafts','POST',b,pos),request(root+'/drafts','POST',a,pos)]);expect(rs.map(r=>r.status)).toEqual([204,204,204]);
 const first=await order(a.id),second=await order(b.id);expect(first.customerId).toBe(second.customerId);expect(first.total).toBe(246);expect(second.status).toBe('OPEN');
 expect(await env.DB.prepare('SELECT count(*) n FROM customers WHERE name_key=?').bind(name.normalize('NFKC').toLocaleLowerCase('en-US')).first('n')).toBe(1);expect(await env.DB.prepare('SELECT count(*) n FROM orders').first('n')).toBe(2);expect(await env.DB.prepare("SELECT count(*) n FROM order_events WHERE action='OPENED'").first('n')).toBe(2);
 await assertCode(await request(root+'/drafts','POST',{...a,note:'changed'},pos),409,'CONFLICT');
 expect((await complete(a.id)).status).toBe(204);expect((await order(b.id)).status).toBe('OPEN');expect((await complete(b.id)).status).toBe(204);
 expect((await rankings(env.DB)).entries.find(e=>e.characterName===first.customer.characterName)?.amount).toBe(492);
});
it('draft validation, stale schedule, atomic failure rollback, restricted all-state list and other original sessions',async()=>{
 const payload={operationId:op(),id:op(),characterName:'合成回滾'+op(),server:'伊弗利特',scheduleId,lines:[line()],note:''};
 await assertCode(await request(root+'/drafts','POST',payload,staff),403,'FORBIDDEN');await assertCode(await request(root+'/drafts','POST',{...payload,server:'任意'},pos),400,'VALIDATION_FAILED');await assertCode(await request(root+'/drafts','POST',{...payload,customerId:op()},pos),400,'VALIDATION_FAILED');
 await env.DB.exec("CREATE TRIGGER synthetic_pos_audit BEFORE INSERT ON order_events WHEN NEW.action='OPENED' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_FAIL'); END");await assertCode(await request(root+'/drafts','POST',payload,pos),500,'INTERNAL_ERROR');expect(await env.DB.prepare('SELECT count(*) n FROM customers WHERE character_name=?').bind(payload.characterName).first('n')).toBe(0);expect(await env.DB.prepare('SELECT count(*) n FROM pos_operations WHERE id=?').bind(payload.operationId).first('n')).toBe(0);await env.DB.exec('DROP TRIGGER synthetic_pos_audit');
 expect((await request(root+'/drafts','POST',payload,pos)).status).toBe(204);const done=await open((await order(payload.id)).customerId);await cart(done,[line()]);await complete(done);const cancelled=await open();await request(root+'/orders/'+cancelled+'/cancel','POST',{operationId:op(),version:1},pos);
 const voided=await open();await cart(voided,[line()]);await complete(voided);await request('/api/admin/orders/'+voided+'/void','POST',{operationId:op(),version:(await order(voided)).version,reason:'合成作廢'},admin);
 const list=await data<{orders:Record<string,unknown>[]}>(root+'/order-list?scheduleId='+scheduleId);expect(list.orders.map(o=>o.status).sort()).toEqual(['CANCELLED','COMPLETED','OPEN','VOIDED']);expect(Object.keys(list.orders[0]!).sort()).toEqual(['customer','id','schedule','scheduleId','status','total']);
 const search=await data<{orders:Order[]}>(root+'/order-list?scheduleId='+scheduleId+'&q='+encodeURIComponent(payload.characterName));expect(search.orders).toHaveLength(2);
 const original=await order(payload.id);await expect(env.DB.prepare("UPDATE business_dates SET status='CANCELLED' WHERE id=?").bind(scheduleId).run()).rejects.toThrow('CALENDAR_CONFLICT');const c=await data<PosCatalog>(root+'/catalog');expect(c.schedules.some(s=>s.id===scheduleId)).toBe(true);expect(c.orderSchedules.some(s=>s.id===scheduleId)).toBe(true);
 const others=await data<{orders:Order[]}>(root+'/order-list?otherOpen=1&scheduleId='+op());expect(others.orders.map(o=>o.id)).toEqual([payload.id]);expect(others.orders[0]!.schedule).toEqual(original.schedule);expect((await order(payload.id)).scheduleId).toBe(scheduleId);
 await assertCode(await request(root+'/order-list','GET',undefined,staff),403,'FORBIDDEN');await assertCode(await request('/api/admin/orders','GET',undefined,pos),403,'FORBIDDEN');
});
it('unchanged unavailable draft can be saved for explicit checkout removal, terminal writes refused',async()=>{
 const id=await open();await cart(id,[line(2)]);await env.DB.prepare('UPDATE menu_items SET is_active=0,version=version+1 WHERE id=?').bind(itemId).run();expect((await cart(id,[line(2)])).status).toBe(204);await assertCode(await cart(id,[line(3)]),409,'CONFLICT');expect((await check(id)).changes[0]?.newPrice).toBeNull();
 await env.DB.prepare('UPDATE menu_items SET is_active=1,is_appointment=1,version=version+1 WHERE id=?').bind(itemId).run();expect((await cart(id,[line(2)])).status).toBe(204);expect((await order(id)).lines[0]?.unitMinutes).toBeNull();expect((await check(id)).changes[0]?.newPrice).toBeNull();
 await request(root+'/orders/'+id+'/cancel','POST',{operationId:op(),version:(await order(id)).version},pos);await assertCode(await cart(id,[]),409,'CONFLICT');
});

it('seat fee toggles, persists, replays once and survives removal of the last item',async()=>{
 const id=op(),body={id,operationId:op(),characterName:'合成席料',server:'伊弗利特',scheduleId,lines:[line()],note:'',seatFee:true};
 for(const invalid of [{minimumCharge:30000},{seatFee:30000}])
  await assertCode(await request(root+'/drafts','POST',{...body,...invalid},pos),400,'VALIDATION_FAILED');
 for(let i=0;i<2;i++)expect((await request(root+'/drafts','POST',body,pos)).status).toBe(204);
 expect(await order(id)).toMatchObject({chargeKind:'SEAT',minimumCharge:30000,total:30123});
 for(const seatFee of [false,true]){
  const update={operationId:op(),version:(await order(id)).version,lines:[line()],note:'',seatFee};
  for(let i=0;i<2;i++)expect((await request(root+'/orders/'+id+'/cart','PUT',update,pos)).status).toBe(204);
  expect((await order(id)).total).toBe(seatFee?30123:123);
 }
 await env.DB.prepare('UPDATE menu_items SET is_active=0,version=version+1 WHERE id=?').bind(itemId).run();
 const c=await check(id);expect(c.updatedTotal).toBe(30000);expect(c.changes).toHaveLength(1);
 await assertCode(await complete(id),409,'CONFLICT');
 expect((await request(root+'/orders/'+id+'/sync','POST',{operationId:op(),version:c.order.version,token:c.token},pos)).status).toBe(204);
 expect(await order(id)).toMatchObject({status:'OPEN',lines:[],total:30000});
 const ready=await check(id),payment={operationId:op(),version:ready.order.version,expectedTotal:30000,token:ready.token};
 for(let i=0;i<2;i++)expect((await request(root+'/orders/'+id+'/complete','POST',payment,pos)).status).toBe(204);
 expect((await rankings(env.DB)).entries[0]?.amount).toBe(30000);
});
it('legacy 30000 stays distinct until explicit conversion, even if amount stays equal',async()=>{
 for(const seatFee of [true,false]){
  const id=await open();
  await env.DB.prepare("UPDATE orders SET charge_kind='MINIMUM',minimum_charge=30000,total=30000 WHERE id=?").bind(id).run();
  expect((await order(id)).chargeKind).toBe('MINIMUM');
  await assertCode(await cart(id,[line()]),400,'VALIDATION_FAILED');
  await assertCode(await complete(id),409,'CONFLICT');
  const body={operationId:op(),version:(await order(id)).version,lines:[line()],note:'',seatFee};
  for(let i=0;i<2;i++)expect((await request(root+'/orders/'+id+'/cart','PUT',body,pos)).status).toBe(204);
  expect(await order(id)).toMatchObject({chargeKind:'SEAT',minimumCharge:seatFee?30000:0,total:seatFee?30123:123});
  expect((await complete(id)).status).toBe(204);
 }
});

it('void review is exclusive, preserves completed orders until approval and rolls back failed writes',async()=>{
 const id=await open();await cart(id,[line()]);await complete(id);
 const path='/api/pos/orders/'+id+'/void-requests';
 const submit=(body:object,cookie=pos)=>request(path,'POST',body,cookie);
 const body={operationId:op(),version:(await order(id)).version,reason:'錯單'};
 expect((await submit(body,admin)).status).toBe(403);
 expect((await submit({...body,reason:'  '})).status).toBe(400);
 expect((await submit(body)).status).toBe(204);
 expect((await submit(body)).status).toBe(204);
 const pending=await order(id);
 expect(pending.status).toBe('COMPLETED');
 expect(pending.voidRequests).toHaveLength(1);
 expect((await submit({...body,version:pending.version,operationId:op()})).status).toBe(409);
 const queue='/api/admin/orders/void-requests';
 expect((await request(queue,'GET',undefined,pos)).status).toBe(403);
 expect(await data<{id:string}[]>(queue,admin)).toMatchObject([{id}]);
 const direct=(version:number)=>request('/api/admin/orders/'+id+'/void','POST',{operationId:op(),version,reason:'繞過'},admin);
 expect((await direct(pending.version)).status).toBe(409);
 const review=(application:string,version:number,decision='APPROVED',cookie=admin,key=op())=>request(queue+'/'+application+'/review','POST',{operationId:key,version,decision,reason:decision==='REJECTED'?'有效訂單':''},cookie);
 expect((await review(body.operationId,pending.version,'APPROVED',pos)).status).toBe(403);
 expect((await review(body.operationId,pending.version,'REJECTED')).status).toBe(204);
 const rejected=await order(id);
 expect(rejected.voidRequests?.[0]?.reviewReason).toBe('有效訂單');
 const again={...body,version:rejected.version,operationId:op()};
 expect((await submit(again)).status).toBe(204);
 const v=(await order(id)).version;
 expect((await review(body.operationId,v)).status).toBe(409);
 await env.DB.exec("CREATE TRIGGER synthetic_pos_audit BEFORE INSERT ON order_events WHEN NEW.action='VOID' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_FAIL'); END");
 expect((await review(again.operationId,v)).status).toBe(500);
 await env.DB.exec('DROP TRIGGER synthetic_pos_audit');
 expect((await order(id)).version).toBe(v);
 expect(await data<object[]>(queue,admin)).toHaveLength(1);
 const keys=[op(),op()];
 const results=await Promise.all(keys.map(k=>review(again.operationId,v,'APPROVED',admin,k)));
 expect(results.map(r=>r.status).sort()).toEqual([204,409]);
 expect((await review(again.operationId,v,'APPROVED',admin,keys[results.findIndex(r=>r.status===204)])).status).toBe(204);
 expect(await order(id)).toMatchObject({status:'VOIDED',voidReason:'錯單'});
 expect(await data<object[]>(queue,admin)).toHaveLength(0);
 const race=await open();await cart(race,[line()]);await complete(race);
 const version=(await order(race)).version;
 const attempts=await Promise.all(['/api/admin/orders/'+race+'/void','/api/pos/orders/'+race+'/void-requests'].map((url,i)=>request(url,'POST',{operationId:op(),version,reason:'競爭'},i?pos:admin)));
 expect(attempts.map(r=>r.status).sort()).toEqual([204,409]);
});

it('POS active first, then distance, past first and stable id on both sets',async()=>{
 const {schedulePriority}=await import('../../src/server/modules/pos/service');
 const slot=(id:string,startsAt:number,endsAt=startsAt+1)=>({id,startsAt,endsAt,businessDate:'2026-12-01'});
 const mixed=[slot('z',101),slot('past',99),slot('active',50,101),slot('a',101),slot('older',96)];
 expect(mixed.sort(schedulePriority(100)).map(s=>s.id)).toEqual(['active','past','a','z','older']);
 const catalog=await data<PosCatalog>('/api/pos/catalog');
 for(const list of [catalog.schedules,catalog.orderSchedules])expect(list[0]?.id).toBe(scheduleId);
});
