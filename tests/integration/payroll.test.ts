import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {migrate,seedUser,signin,request,assertCode} from './phase-two-fixture';
import type {PayrollPreview,PayrollQuery} from '../../src/shared/payroll';
import type {CheckoutCheck,Order} from '../../src/shared/pos';
const uuid=()=>crypto.randomUUID();let admin:string,mgr:string,own:string,pos:string,a:string,b:string,c:string,s1:string,s2:string,s3:string;
async function data<T>(path:string,cookie=mgr){const r=await request(path,'GET',undefined,cookie);expect(r.status).toBe(200);return (await r.json() as {data:T}).data;}
const preview=(id:string)=>data<PayrollPreview>('/api/payroll/schedules/'+id);
const post=(path:string,body:object,cookie=mgr)=>request(path,'POST',body,cookie);
async function attendance(s:string,ids:string[]){const p=await preview(s);const body={operationId:uuid(),token:p.token,staffIds:ids};const r=await request('/api/payroll/schedules/'+s+'/attendance','PUT',body,mgr);expect(r.status).toBe(204);return body;}
async function draft(s:string,charge=0,lines?:object[]){
 // Use ordinary merchandise for arbitrary public income in rounding and debt cases.
 const id=uuid(),seatFee=charge===30000;
 if(!lines){
  const item=uuid();
  await env.DB.prepare("INSERT INTO menu_items(id,category_id,name,price,is_appointment,created_at,updated_at) VALUES(?,'00000000-0000-4000-8000-000000000002',?,?,0,0,0)").bind(item,'合成茶點'+id,charge).run();
  lines=[{menuItemId:item,staffId:null,quantity:1}];
 }
 const body={operationId:uuid(),id,characterName:'合成薪資 '+id,server:'澳丁',scheduleId:s,lines,note:'合成第五批',seatFee};
 expect((await post('/api/pos/drafts',body,pos)).status).toBe(204);
 return id;
}
async function complete(id:string){const p=await data<CheckoutCheck>('/api/pos/orders/'+id+'/check',pos);expect((await post('/api/pos/orders/'+id+'/complete',{operationId:uuid(),version:p.order.version,token:p.token,expectedTotal:p.order.total},pos)).status).toBe(204);}
async function settle(s:string){const p=await preview(s),body={operationId:uuid(),token:p.token};expect((await post('/api/payroll/schedules/'+s+'/settle',body)).status).toBe(204);return body;}
async function voidOrder(id:string){const o=await data<Order>('/api/pos/orders/'+id,pos);const body={operationId:uuid(),version:o.version,reason:'合成錯單'};expect((await post('/api/admin/orders/'+id+'/void',body,admin)).status).toBe(204);expect((await post('/api/admin/orders/'+id+'/void',body,admin)).status).toBe(204);}
beforeAll(async()=>{
 await migrate();
 // These fixtures use explicit historical sessions; keep live calendar defaults out of the isolated database.
 await env.DB.prepare("UPDATE calendar_policy SET effective_date='2099-01-01'").run();
 a=uuid();b=uuid();c=uuid();for(const [id,name,position] of [[a,'合成現場經理','MANAGER'],[b,'合成兼職','PART_TIME'],[c,'合成指名','APPOINTMENT']])await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,rp_levels_json,created_at,updated_at) VALUES(?,?,?,?, '[\"LIGHT\"]',0,0)").bind(id!,name!,name!,position!).run();await seedUser('pay-admin',['ADMIN']);await seedUser('pay-mgr',['STAFF'],a);await seedUser('pay-own',['STAFF'],b);await seedUser('pay-pos',['POS_OPERATOR']);admin=await signin('pay-admin');mgr=await signin('pay-mgr');own=await signin('pay-own');pos=await signin('pay-pos');s1=uuid();s2=uuid();s3=uuid();for(const [id,day,start,end] of [[s1,'2026-10-10','2026-10-10T22:00:00+08:00','2026-10-11T02:00:00+08:00'],[s2,'2026-10-11','2026-10-11T21:00:00+08:00','2026-10-11T23:59:00+08:00'],[s3,'2026-10-11','2026-10-11T10:00:00+08:00','2026-10-11T12:00:00+08:00']])await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,?,?,?,0,'CONFIRMED',(SELECT id FROM users WHERE username='pay-admin'),0,0)").bind(id!,day!,Date.parse(start!),Date.parse(end!)).run();
});
it('position-scoped manager without ADMIN, self-only privacy and permission changes on next request',async()=>{
 const me=await data<{payrollManager:boolean}>('/api/auth/me');expect(me.payrollManager).toBe(true);
 await assertCode(await request('/api/admin/staff','GET',undefined,mgr),403,'FORBIDDEN');
 for(const cookie of [own,pos,admin])await assertCode(await request('/api/payroll/schedules','GET',undefined,cookie),403,'FORBIDDEN');
 await env.DB.prepare("UPDATE staff_profiles SET position='SERVER' WHERE id=?").bind(a).run();await assertCode(await request('/api/payroll/schedules','GET',undefined,mgr),403,'FORBIDDEN');await env.DB.prepare("UPDATE staff_profiles SET position='MANAGER' WHERE id=?").bind(a).run();
});
it('no schedule response autoattendance, OPEN blockers and missing attribution; CAS rejects stale attendance',async()=>{
 let p=await preview(s1);expect(p.attendanceConfirmed).toBe(false);expect(p.blockers.length).toBeGreaterThan(0);
 const d=await draft(s1,1);const stale=p.token;await attendance(s1,[a,b]);await assertCode(await request('/api/payroll/schedules/'+s1+'/attendance','PUT',{operationId:uuid(),token:stale,staffIds:[a]},mgr),409,'CONFLICT');
 p=await preview(s1);expect(p.openOrders).toBe(1);await assertCode(await post('/api/payroll/schedules/'+s1+'/settle',{operationId:uuid(),token:p.token}),409,'CONFLICT');await complete(d);
 const personal=await draft(s1,0,[{menuItemId:'00000000-0000-4000-8000-000000000011',staffId:c,quantity:1}]);await complete(personal);p=await preview(s1);expect(p.unassignedStaff).toEqual([c]);await voidOrder(personal);p=await preview(s1);expect(p.blockers).toEqual([]);
});
it('exact rounding, concurrent one settlement, frozen snapshots, full payment one result and self privacy',async()=>{
 const p=await preview(s1);expect(p.rows.find(r=>r.staffId===a)?.gross).toBe(70001);expect(p.rows.find(r=>r.staffId===b)?.gross).toBe(1);
 const body={operationId:uuid(),token:p.token};const rs=await Promise.all([post('/api/payroll/schedules/'+s1+'/settle',body),post('/api/payroll/schedules/'+s1+'/settle',body)]);expect(rs.map(r=>r.status)).toEqual([204,204]);expect((await preview(s1)).settled).toBe(true);
 await assertCode(await post('/api/payroll/schedules/'+s1+'/settle',{operationId:uuid(),token:p.token}),409,'CONFLICT');
 const q=await data<PayrollQuery>('/api/payroll?period=2026-10');expect(q.entries).toHaveLength(2);for(const row of q.entries){const body={operationId:uuid()},path='/api/payroll/settlements/'+row.settlementId+'/payments/'+row.staffId;const results=await Promise.all([post(path,body),post(path,body)]);expect(results.map(r=>r.status)).toEqual([204,204]);await assertCode(await post(path,{operationId:uuid()}),409,'CONFLICT');}
 const ownQ=await data<PayrollQuery>('/api/payroll?period=2026-10-10',own);expect(ownQ.entries).toHaveLength(1);expect(ownQ.entries[0]?.staffId).toBe(b);expect(ownQ.paid).toBe('1');expect(ownQ.complete).toBe(true);
 await env.DB.prepare("UPDATE staff_profiles SET position='OWNER' WHERE id=?").bind(a).run();expect((await preview(s1)).rows.find(r=>r.staffId===a)?.position).toBe('MANAGER');
 // Closed sessions cannot accept new orders after the immutable settlement.
 const id=uuid();await assertCode(await post('/api/pos/drafts',{id,operationId:uuid(),characterName:'合成已結算',server:'澳丁',scheduleId:s1,lines:[],note:''},pos),409,'CONFLICT');
});
it('void after settlement retains payment; exact original rounding delta and absent/insufficient balances carry forward',async()=>{
 const order=await env.DB.prepare("SELECT id FROM orders WHERE schedule_id=? AND status='COMPLETED'").bind(s1).first<string>('id');await voidOrder(order!);
 let q=await data<PayrollQuery>('/api/payroll?period=2026-10');expect(q.paid).toBe('70002');expect(q.debts.filter(d=>d.amount>0).map(d=>d.amount).sort()).toEqual([1,1]);
 await attendance(s3,[a]);await settle(s3);q=await data<PayrollQuery>('/api/payroll?period=2026-10-11');expect(q.entries[0]?.deduction).toBe(1);expect(q.debts.find(d=>d.staffId===b)?.remaining).toBe(1);
 await attendance(s2,[b]);await settle(s2);q=await data<PayrollQuery>('/api/payroll?period=2026-10-11');const r=q.entries.find(r=>r.staffId===b);expect(r).toMatchObject({gross:0,deduction:0,net:0});expect(q.debts.find(d=>d.staffId===b)?.remaining).toBe(1);expect(q.earned).toBe('105000');
 const original=(await data<PayrollQuery>('/api/payroll?period=2026-10-10')).entries;expect(original.find(r=>r.staffId===b)).toMatchObject({gross:1,paid:1,deduction:0});
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
it('minimum amount validation, empty order checkout remains blocked; readonly status and permission',async()=>{
 const r=await post('/api/pos/drafts',{id:uuid(),operationId:uuid(),characterName:'合成錯誤金額',server:'澳丁',scheduleId:s2,lines:[],note:'',minimumCharge:-1},pos);await assertCode(r,400,'VALIDATION_FAILED');
 await assertCode(await post('/api/payroll/settlements/'+uuid()+'/payments/'+b,{operationId:uuid()},own),403,'FORBIDDEN');
});
it('large debts deduct only owner, cap by later earnings, continue balance; repeated void rounding uses original frozen ratios',async()=>{
 const make=async(day:string)=>{const id=uuid();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,?,?,?,0,'CONFIRMED',(SELECT id FROM users WHERE username='pay-admin'),0,0)").bind(id,day,Date.parse(day+'T21:00:00+08:00'),Date.parse(day+'T23:00:00+08:00')).run();return id;};
 const origin=await make('2026-11-01'),next=await make('2026-11-02'),later=await make('2026-11-03');
 const one=await draft(origin,600000),two=await draft(origin,600001);await complete(one);await complete(two);await attendance(origin,[b]);await settle(origin);
 const before=(await data<PayrollQuery>('/api/payroll?period=2026-11-01')).entries[0]!;expect(before.gross).toBe(720001);await voidOrder(one);let q=await data<PayrollQuery>('/api/payroll?period=2026-11');expect(q.debts.filter(d=>d.staffId===b).reduce((n,d)=>n+d.remaining,0)).toBe(360000); // prior 1 Gil was already offset when origin settled
 await voidOrder(two);q=await data<PayrollQuery>('/api/payroll?period=2026-11');expect(q.debts.filter(d=>d.staffId===b).reduce((n,d)=>n+d.remaining,0)).toBe(720001);
 const earning=await draft(next,100);await complete(earning);await attendance(next,[a,b]);await settle(next);q=await data<PayrollQuery>('/api/payroll?period=2026-11-02');expect(q.entries.find(r=>r.staffId===b)).toMatchObject({gross:30,deduction:30,net:0});expect(q.entries.find(r=>r.staffId===a)?.deduction).toBe(0);expect(q.debts.filter(d=>d.staffId===b).reduce((n,d)=>n+d.remaining,0)).toBe(719971);
 await attendance(later,[a]);await settle(later);expect((await data<PayrollQuery>('/api/payroll?period=2026-11-03')).debts.filter(d=>d.staffId===b).reduce((n,d)=>n+d.remaining,0)).toBe(719971);
});
it('attendance/finalize and creation/finalize races have one consistent outcome, no partial receipt',async()=>{
 const id=uuid();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2026-12-02',1000,2000,0,'CONFIRMED',(SELECT id FROM users WHERE username='pay-admin'),0,0)").bind(id).run();await attendance(id,[a]);const p=await preview(id);
 const rs=await Promise.all([post('/api/payroll/schedules/'+id+'/settle',{operationId:uuid(),token:p.token}),request('/api/payroll/schedules/'+id+'/attendance','PUT',{operationId:uuid(),token:p.token,staffIds:[a,b]},mgr)]);expect(rs.map(r=>r.status).sort()).toEqual([204,409]);
 const latest=await preview(id);if(!latest.settled)await settle(id);const settled=await preview(id);expect(settled.rows.length).toBe(settled.attendance.length);
 const other=uuid();await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2026-12-03',3000,4000,0,'CONFIRMED',(SELECT id FROM users WHERE username='pay-admin'),0,0)").bind(other).run();await attendance(other,[a]);const q=await preview(other),order=uuid(),key=uuid();const race=await Promise.all([post('/api/payroll/schedules/'+other+'/settle',{operationId:uuid(),token:q.token}),post('/api/pos/drafts',{operationId:key,id:order,characterName:'合成競爭',server:'澳丁',scheduleId:other,lines:[],note:''},pos)]);expect(race.map(r=>r.status).sort()).toEqual([204,409]);const final=await preview(other);expect(final.settled?final.orders.length===0:final.openOrders===1).toBe(true);
 expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

it('seat fee is public only and void reverses both shares using the settled snapshot',async()=>{
 const s=uuid(),menu='00000000-0000-4000-8000-000000000011';
 await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2027-04-03',5000,6000,0,'CONFIRMED',(SELECT id FROM users WHERE username='pay-admin'),0,0)").bind(s).run();
 await env.DB.prepare('UPDATE menu_items SET price=100000 WHERE id=?').bind(menu).run();
 const id=await draft(s,30000,[{menuItemId:menu,staffId:c,quantity:1}]);
 await complete(id);await attendance(s,[c]);
 const p=await preview(s);
 expect(p.orders[0]).toMatchObject({total:130000,chargeKind:'SEAT',minimumCharge:30000});
 expect(p.publicAmount).toBe('30000');expect(p.rows[0]?.personalAmount).toBe('100000');
 const {rankings}=await import('../../src/server/modules/pos/records');
 expect((await rankings(env.DB)).entries.find(e=>e.characterName.endsWith(id))?.amount).toBe(130000);
 expect(await env.DB.prepare('SELECT amount FROM appointment_sources WHERE order_id=? AND staff_id=?').bind(id,c).first('amount')).toBe(100000);
 await settle(s);
 const path='/api/pos/orders/'+id;
 const application=uuid(),key=uuid();
 const original=await data<Order>(path,pos);
 expect((await post(path+'/void-requests',{operationId:application,version:original.version,reason:'測試沖銷'},pos)).status).toBe(204);
 expect((await rankings(env.DB)).entries.find(e=>e.characterName.endsWith(id))?.amount).toBe(130000);
 expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM payroll_debts WHERE order_id=?').bind(id).first('n')).toBe(0);
 const version=(await data<Order>(path,pos)).version;
 const approve=()=>post('/api/admin/orders/void-requests/'+application+'/review',{operationId:key,version,decision:'APPROVED'},admin);
 expect((await approve()).status).toBe(204);
 expect((await approve()).status).toBe(204);
 expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM payroll_debts WHERE order_id=?').bind(id).first('n')).toBe(1);

 expect((await rankings(env.DB)).entries.some(e=>e.characterName.endsWith(id))).toBe(false);
 expect(await env.DB.prepare('SELECT amount FROM payroll_debts WHERE order_id=?').bind(id).first('amount')).toBe(91000);
});
