import { beforeAll,beforeEach,expect,it } from 'vitest';
import { env } from 'cloudflare:workers';
import { migrate,seedUser,signin,request,assertCode } from './phase-two-fixture';
import type { ScheduleList } from '../../src/shared/schedules';
let admin:string,staff:string,staffId:string,other:string;
beforeAll(async()=>{
  await migrate();
  // This suite verifies the legacy API; calendar defaults have their own isolated suite.
  await env.DB.prepare("UPDATE calendar_policy SET effective_date='2099-01-01'").run();staffId=crypto.randomUUID();const now=Date.now();
  await env.DB.prepare("INSERT INTO staff_profiles(id,character_name,nickname,position,created_at,updated_at) VALUES(?,'合成櫃檯','合成櫃檯','FRONT_DESK',?,?)").bind(staffId,now,now).run();
  await seedUser('schedule-admin',['ADMIN']);await seedUser('schedule-staff',['STAFF'],staffId);await seedUser('schedule-pos',['POS_OPERATOR']);
  admin=await signin('schedule-admin');staff=await signin('schedule-staff');other=await signin('schedule-pos');
});
beforeEach(async()=>{await env.DB.exec('DROP TRIGGER IF EXISTS synthetic_schedule_audit');await env.DB.batch(['schedule_events','staff_availabilities','business_dates','schedule_operations'].map(table=>env.DB.prepare('DELETE FROM '+table)));});
const base='/api/admin/schedules';
function candidate(start='2030-10-10T22:00:00+08:00',end='2030-10-11T02:00:00+08:00') {return {id:crypto.randomUUID(),startsAt:Date.parse(start),endsAt:Date.parse(end),responseDeadline:Date.parse('2020-01-01T00:00:00Z')};}
async function create(entries=[candidate()],operationId=crypto.randomUUID()) {const r=await request(base,'POST',{operationId,entries},admin);expect(r.status).toBe(204);return entries;}
async function list(cookie=admin,path=base):Promise<ScheduleList>{const r=await request(path,'GET',undefined,cookie);expect(r.status).toBe(200);return (await r.json() as {data:ScheduleList}).data;}
async function version(id:string){return (await list()).schedules.find(s=>s.id===id)!.version;}
function reply(id:string,v:number,cookie=staff,extra:object={}) {return request((cookie===staff?'/api/staff-portal/schedules':base)+'/'+id+'/availability','PUT',{operationId:crypto.randomUUID(),version:v,availability:'YES',note:'僅內部合成備註',...(cookie===admin?{staffId}:{}),...extra},cookie);}
function decision(id:string,v:number,status='CONFIRMED',operationId=crypto.randomUUID()){return request(base+'/'+id+'/decision','POST',{operationId,version:v,status},admin);}
it('checks authentication, role, ownership, CSRF, validation and 405',async()=>{
  await assertCode(await request(base),401,'UNAUTHENTICATED');
  await assertCode(await request(base,'GET',undefined,other),403,'FORBIDDEN');
  await assertCode(await request('/api/staff-portal/schedules','GET',undefined,admin),403,'FORBIDDEN');
  await assertCode(await request(base,'POST',{},admin,'https://invalid.example'),403,'CSRF_REJECTED');
  await assertCode(await request(base,'POST',{operationId:crypto.randomUUID(),entries:[]},admin),400,'VALIDATION_FAILED');
  const [row]=await create();
  await assertCode(await reply(row!.id,1,staff,{staffId:crypto.randomUUID()}),400,'VALIDATION_FAILED');
  await assertCode(await reply(row!.id,1,staff,{availability:'UNKNOWN'}),400,'VALIDATION_FAILED');
  const wrong=await request(base+'/'+row!.id+'/decision','DELETE',undefined,admin);expect(wrong.status).toBe(405);expect(wrong.headers.get('allow')).toBe('POST');
});
it('batch dates preserve Taiwan start days, allow nonoverlapping same day, reject overlap atomically and retry once',async()=>{
  const rows=[candidate(),candidate('2030-10-11T21:00:00+08:00','2030-10-11T23:59:00+08:00'),candidate('2030-10-10T15:00:00+08:00','2030-10-10T16:00:00+08:00')];
  const op=crypto.randomUUID();await create(rows,op);await create(rows,op);
  expect((await list()).schedules.map(s=>s.businessDate)).toEqual(['2030-10-10','2030-10-10','2030-10-11']);
  expect(await env.DB.prepare('SELECT count(*) n FROM schedule_events').first('n')).toBe(3);
  const more=candidate('2030-10-12T21:00:00+08:00','2030-10-12T23:00:00+08:00');
  await assertCode(await request(base,'POST',{operationId:crypto.randomUUID(),entries:[more,candidate('2030-10-11T01:00:00+08:00','2030-10-11T03:00:00+08:00')]},admin),409,'CONFLICT');
  expect((await list()).schedules).toHaveLength(3);expect(await env.DB.prepare('SELECT count(*) n FROM schedule_events').first('n')).toBe(3);
  await assertCode(await request(base,'POST',{operationId:op,entries:[more]},admin),409,'CONFLICT');
});
it('deadline reminder permits replies; confirmed roster, admin changes, public allowlist, cancel and history',async()=>{
  const [row]=await create();const id=row!.id;
  expect((await reply(id,1)).status).toBe(204);
  const data=await list(staff,'/api/staff-portal/schedules');expect(data.staff.find(s=>s.id===staffId)?.position).toBe('FRONT_DESK');expect(data.replies[0]).toMatchObject({staffId,availability:'YES',note:'僅內部合成備註'});
  expect((await decision(id,2)).status).toBe(204);
  await assertCode(await reply(id,3),409,'CONFLICT');
  expect((await reply(id,3,admin,{availability:'MAYBE',note:'管理者調整合成備註'})).status).toBe(204);
  const publicResponse=await request('/api/public/next-business-date');const publicBody=await publicResponse.json();
  expect(publicBody).toEqual({data:{id,businessDate:'2030-10-10',startsAt:row!.startsAt,endsAt:row!.endsAt}});
  const events=await request(base+'/'+id+'/events','GET',undefined,admin);expect(JSON.stringify(await events.json())).toContain('管理者調整合成備註');
  const op=crypto.randomUUID();expect((await decision(id,4,'CANCELLED',op)).status).toBe(204);expect((await decision(id,4,'CANCELLED',op)).status).toBe(204);
  expect(await (await request('/api/public/next-business-date')).json()).toEqual({data:null});
  const history=await list(admin,base+'?view=history');expect(history.schedules[0]?.status).toBe('CANCELLED');expect(history.replies[0]?.availability).toBe('MAYBE');
  await assertCode(await reply(id,5,admin),409,'CONFLICT');await assertCode(await decision(id,5),409,'CONFLICT');
  expect(await env.DB.prepare("SELECT count(*) n FROM schedule_events WHERE action='CANCELLED'").first('n')).toBe(1);
});
it('concurrent confirm/reply has one winner, stale writes and audit failures roll back',async()=>{
  const [row]=await create();const id=row!.id;
  const results=await Promise.all([reply(id,1),decision(id,1)]);expect(results.map(r=>r.status).sort()).toEqual([204,409]);
  const snapshot=(await list()).schedules[0]!;expect(snapshot.version).toBe(2);
  await assertCode(await reply(id,1,admin),409,'CONFLICT');
  await env.DB.exec("CREATE TRIGGER synthetic_schedule_audit BEFORE INSERT ON audit_events WHEN NEW.action='SCHEDULE_REPLY_BY_ADMIN' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_AUDIT_FAILURE'); END");
  const before=await env.DB.prepare('SELECT * FROM staff_availabilities').all();
  await assertCode(await reply(id,2,admin),500,'INTERNAL_ERROR');
  expect((await list()).schedules[0]?.version).toBe(2);expect((await env.DB.prepare('SELECT * FROM staff_availabilities').all()).results).toEqual(before.results);
});
it('concurrent identical creates and reply retries produce one business result',async()=>{
  const entries=[candidate()],operationId=crypto.randomUUID();
  const responses=await Promise.all([request(base,'POST',{entries,operationId},admin),request(base,'POST',{entries,operationId},admin)]);expect(responses.map(r=>r.status)).toEqual([204,204]);
  const id=entries[0]!.id,body={operationId:crypto.randomUUID(),version:1,availability:'YES',note:'retry'};
  const replies=await Promise.all([request('/api/staff-portal/schedules/'+id+'/availability','PUT',body,staff),request('/api/staff-portal/schedules/'+id+'/availability','PUT',body,staff)]);
  expect(replies.map(r=>r.status)).toEqual([204,204]);expect(await version(id)).toBe(2);
  expect(await env.DB.prepare('SELECT count(*) n FROM schedule_events').first('n')).toBe(2);
});
it('concurrent overlapping creates have one winner; adjacent intervals remain valid',async()=>{
  const first=candidate(),second=candidate();
  const results=await Promise.all([request(base,'POST',{operationId:crypto.randomUUID(),entries:[first]},admin),request(base,'POST',{operationId:crypto.randomUUID(),entries:[second]},admin)]);
  expect(results.map(r=>r.status).sort()).toEqual([204,409]);expect((await list()).schedules).toHaveLength(1);
  await create([candidate('2030-10-11T02:00:00+08:00','2030-10-11T03:00:00+08:00')]);expect((await list()).schedules).toHaveLength(2);
});
