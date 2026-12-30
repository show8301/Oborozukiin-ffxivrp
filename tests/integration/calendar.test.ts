import { beforeAll,expect,it } from 'vitest';
import { env } from 'cloudflare:workers';
import { migrate,seedUser,signin,request } from './phase-two-fixture';
import type { CalendarMonth } from '../../src/shared/calendar';
import { calendarId } from '../../src/shared/calendar';
let admin:string,staff:string,staffId:string;
beforeAll(async()=>{
 await migrate();const now=Date.now();staffId=crypto.randomUUID();
 await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'月曆合成','月曆合成','DEPUTY',?,?)").bind(staffId,now,now).run();
 await seedUser('calendar-admin',['ADMIN','STAFF','POS_OPERATOR'],staffId);
 // The immutable unique binding intentionally permits only one account; use a separate staff for self.
 const own=crypto.randomUUID();await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'本人合成','本人合成','SERVER',?,?)").bind(own,now,now).run();
 await seedUser('calendar-self',['STAFF'],own);admin=await signin('calendar-admin');staff=await signin('calendar-self');
 await env.DB.prepare("UPDATE calendar_policy SET effective_date='2030-01-01'").run();
});
async function month(){const r=await request('/api/admin/schedules/calendar?month=2030-01','GET',undefined,admin);expect(r.status).toBe(200);return (await r.json() as {data:CalendarMonth}).data;}
function change(date:string,version:number,body:object,cookie=admin,operationId=crypto.randomUUID()) {return request((cookie===staff?'/api/staff-portal':'/api/admin')+'/schedules/calendar/'+calendarId(date),'PUT',{version,operationId,...body},cookie);}
it('read-only defaults, Monday/Thursday closures, unique lazy writes, retries, close/restore and active-only counts',async()=>{
 const before=await env.DB.prepare('SELECT count(*) n FROM business_dates').first('n');
 const m=await month();await month();expect(await env.DB.prepare('SELECT count(*) n FROM business_dates').first('n')).toBe(before);
 expect(m.days.find(d=>d.date==='2030-01-03')!.schedules[0]!.status).toBe('CANCELLED');
 const op=crypto.randomUUID(),results=await Promise.all([change('2030-01-02',0,{willing:true},staff,op),change('2030-01-02',0,{willing:true},staff,op)]);expect(results.map(r=>r.status)).toEqual([204,204]);
 expect((await month()).days.find(d=>d.date==='2030-01-02')!.willing).toBe(1);
 expect((await change('2030-01-02',2,{open:false})).status).toBe(204);expect((await month()).days.find(d=>d.date==='2030-01-02')!.willing).toBe(0);
 expect((await change('2030-01-02',3,{willing:true},staff)).status).toBe(409);
 expect((await change('2030-01-02',3,{open:true})).status).toBe(204);expect((await month()).days.find(d=>d.date==='2030-01-02')!.willing).toBe(1);
 expect(await env.DB.prepare('SELECT count(*) n FROM business_dates WHERE business_date=?').bind('2030-01-02').first('n')).toBe(1);
 const conflict=await Promise.all([change('2030-01-04',0,{open:false}),change('2030-01-04',0,{willing:true},staff)]);expect(conflict.map(r=>r.status).sort()).toEqual([204,409]);
});
it('orders protect day closure, POS materializes same ID, payroll remains independent, roles and cutoff enforced',async()=>{
 expect((await change('2030-01-05',0,{willing:true,staffId})).status).toBe(204);
 const id=crypto.randomUUID(),body={id,operationId:crypto.randomUUID(),characterName:'月曆合成客人',server:'鳳凰',scheduleId:calendarId('2030-01-05'),lines:[],note:''};
 expect((await request('/api/pos/drafts','POST',body,admin)).status).toBe(204);
 expect((await change('2030-01-05',2,{open:false})).status).toBe(409);
 expect(await env.DB.prepare('SELECT count(*) n FROM payroll_attendance WHERE schedule_id=?').bind(body.scheduleId).first('n')).toBe(0);
 expect((await change('2030-01-06',0,{open:false},staff)).status).toBe(400);
 expect((await change('2030-01-06',0,{willing:true,staffId},staff)).status).toBe(400);
 // A historical, started session keeps its legacy MAYBE and note; self cannot change it.
 const legacy=crypto.randomUUID(),user=await env.DB.prepare("SELECT id FROM users WHERE username='calendar-admin'").first<string>('id');
 await env.DB.prepare("INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at) VALUES(?,'2020-01-01',?,?,?,'CONFIRMED',?,?,?)").bind(legacy,Date.parse('2020-01-01T13:00Z'),Date.parse('2020-01-01T16:00Z'),1,user,1,1).run();
 expect((await request('/api/staff-portal/schedules/calendar/'+legacy,'PUT',{version:1,operationId:crypto.randomUUID(),willing:true},staff)).status).toBe(409);
 expect((await request('/api/admin/schedules/calendar/'+legacy,'PUT',{version:1,operationId:crypto.randomUUID(),willing:true,staffId},admin)).status).toBe(204);
});
it('closing versus POS opening commits one compatible result; explicit payroll attendance blocks closing',async()=>{
 expect((await change('2030-01-08',0,{willing:true,staffId})).status).toBe(204);
 const scheduleId=calendarId('2030-01-08');
 const results=await Promise.all([
  change('2030-01-08',2,{open:false}),
  request('/api/pos/drafts','POST',{id:crypto.randomUUID(),operationId:crypto.randomUUID(),characterName:'並發合成',server:'鳳凰',scheduleId,lines:[],note:''},admin),
 ]);expect(results.map(r=>r.status).sort()).toEqual([204,409]);
 const status=await env.DB.prepare('SELECT status FROM business_dates WHERE id=?').bind(scheduleId).first('status'),orders=await env.DB.prepare('SELECT count(*) n FROM orders WHERE schedule_id=?').bind(scheduleId).first('n');
 expect(status==='CANCELLED'?orders===0:orders===1).toBe(true);
 expect((await change('2030-01-09',0,{willing:true,staffId})).status).toBe(204);
 const id=calendarId('2030-01-09'),response=await request('/api/payroll/schedules/'+id,'GET',undefined,admin),p=(await response.json() as {data:{token:string;attendanceConfirmed:boolean}}).data;
 expect(p.attendanceConfirmed).toBe(false);
 expect((await request('/api/payroll/schedules/'+id+'/attendance','PUT',{operationId:crypto.randomUUID(),token:p.token,staffIds:[staffId]},admin)).status).toBe(204);
 expect((await change('2030-01-09',2,{open:false})).status).toBe(409);
});

it('public duty uses Taiwan today, public active YES only and fresh replies',async()=>{
 const {dutyRoster}=await import('../../src/server/modules/schedules/calendar');
 const read=()=>dutyRoster(env.DB,'2030-01-18');
 const update=(sql:string)=>env.DB.prepare('UPDATE staff_profiles SET '+sql).run();
 const closed=()=>dutyRoster(env.DB,'2030-01-17');
 expect(await read()).toEqual({date:'2030-01-18',isToday:true,people:[]});
 await update('is_public=1');
 expect((await closed()).people).toHaveLength(2);
 expect((await change('2030-01-18',0,{willing:true},staff)).status).toBe(204);
 expect((await read()).people).toHaveLength(1);
 expect((await closed()).people).toHaveLength(2);
 expect((await change('2030-01-18',2,{willing:true,staffId})).status).toBe(204);
 const roster=await read();
 expect(roster.people).toHaveLength(2);
 expect(Object.keys(roster.people[0]!).sort()).toEqual(['avatarId','characterName','id','keywords','nickname']);
 expect((await change('2030-01-18',3,{willing:false},staff)).status).toBe(204);
 expect((await read()).people.map(p=>p.id)).toEqual([staffId]);
 await update("employment_status='DEPARTED' WHERE position='SERVER'");
 await update("is_public=0 WHERE position='DEPUTY'");
 expect(await read()).toEqual({date:'2030-01-18',isToday:true,people:[]});
 expect(await closed()).toEqual({date:null,isToday:false,people:[]});
 await update("employment_status='ACTIVE',is_public=1");
 expect((await change('2030-01-18',4,{open:false})).status).toBe(204);
 expect(await read()).toEqual({date:null,isToday:false,people:roster.people});
 expect((await change('2030-01-17',0,{open:true})).status).toBe(204);
 expect(await closed()).toEqual({date:'2030-01-17',isToday:true,people:[]});
});
