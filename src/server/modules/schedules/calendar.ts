import { dateFromCalendarId,defaultSchedule,monthDates } from '../../../shared/calendar';
import type { CalendarMonth } from '../../../shared/calendar';
import { businessDay } from '../../../shared/schedules';
import type { Schedule,Reply,ScheduleList,BusinessTime } from '../../../shared/schedules';
import type { Actor } from '../../http/api';
import { ApiError } from '../../http/api';
import { audit,guardedWrite } from '../../db/writes';
import { columns,readSchedule,scheduleGuard } from './repository';

export function validDate(date:string){return /^20\d\d-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;}
export async function calendarMonth(db:D1Database,month:string):Promise<CalendarMonth>{
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))throw new ApiError('VALIDATION_FAILED','month');
 const dates=monthDates(month),first=dates[0]!,last=dates.at(-1)!;
 const results=await db.batch([
  db.prepare(`SELECT ${columns},calendar_date FROM business_dates WHERE business_date BETWEEN ? AND ? ORDER BY starts_at,id`).bind(first,last),
  db.prepare('SELECT business_date_id AS scheduleId,staff_id AS staffId,availability,note,updated_at AS updatedAt FROM staff_availabilities WHERE business_date_id IN(SELECT id FROM business_dates WHERE business_date BETWEEN ? AND ?)').bind(first,last),
  db.prepare('SELECT id,nickname,position,employment_status AS employmentStatus FROM staff_profiles ORDER BY sort_order,id'),
  db.prepare('SELECT effective_date FROM calendar_policy WHERE id=1'),
  // Legacy sessions may cross into a default date. Do not synthesize overlapping availability.
  db.prepare("SELECT starts_at,ends_at FROM business_dates WHERE status<>'CANCELLED' AND starts_at<? AND ends_at>?").bind(Date.parse(last+'T23:59:59+08:00')+1,Date.parse(first+'T00:00:00+08:00')),
 ]);
 const rows=results[0]!.results as (Schedule&{calendar_date:string|null})[],replies=results[1]!.results as Reply[],staff=results[2]!.results as ScheduleList['staff'],effective=String((results[3]!.results[0] as {effective_date:string}).effective_date);
 const intervals=results[4]!.results as {starts_at:number;ends_at:number}[];
 const days=dates.map(date=>{
  const existing=rows.filter(r=>r.businessDate===date),fallback=defaultSchedule(date);
  const allowed=date>=effective&&!intervals.some(r=>r.starts_at<fallback.endsAt&&r.ends_at>fallback.startsAt);
  const schedules:Schedule[]=existing.length?existing.map(({calendar_date,...row})=>{void calendar_date;return row;}):allowed?[fallback]:[];
  const ids=new Set(schedules.filter(s=>s.status!=='CANCELLED').map(s=>s.id));
  const willing=new Set(replies.filter(r=>ids.has(r.scheduleId)&&r.availability==='YES'&&staff.some(s=>s.id===r.staffId&&s.employmentStatus==='ACTIVE')).map(r=>r.staffId)).size;
  return {date,schedules,legacy:existing.some(r=>!r.calendar_date),willing};
 });
 return {month,days,schedules:days.flatMap(d=>d.schedules),replies,staff,hasMore:false};
}
// Used only inside the caller's guarded transaction. Reads never persist defaults.
export function materialize(db:D1Database,actor:Actor,schedule:Schedule){
 return db.prepare(`INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,status,created_by,created_at,updated_at,calendar_date)
 SELECT ?,?,?,?,?,?,?,?, ?,? WHERE NOT EXISTS(SELECT 1 FROM business_dates WHERE id=?)
 AND NOT EXISTS(SELECT 1 FROM business_dates WHERE business_date=?)
 AND ? >= (SELECT effective_date FROM calendar_policy WHERE id=1)`)
 .bind(schedule.id,schedule.businessDate,schedule.startsAt,schedule.endsAt,schedule.responseDeadline,schedule.status,actor.id,Date.now(),Date.now(),schedule.businessDate,schedule.id,schedule.businessDate,schedule.businessDate);
}
export async function resolveSchedule(db:D1Database,id:string){
 const existing=await readSchedule(db,id);if(existing)return existing;
 const date=dateFromCalendarId(id);if(!date||!validDate(date))return null;
 const month=await calendarMonth(db,date.slice(0,7));return month.schedules.find(s=>s.id===id)??null;
}
export async function calendarChange(db:D1Database,actor:Actor,id:string,version:number,operationId:string,change:{open:boolean}|{staffId:string;willing:boolean},admin:boolean,requestId:string){
 const payload=JSON.stringify({calendar:id,version,change});
 const replay=async()=>{const r=await db.prepare('SELECT actor_id,payload FROM schedule_operations WHERE id=?').bind(operationId).first<{actor_id:string;payload:string}>();if(!r)return false;if(r.actor_id!==actor.id||r.payload!==payload)throw new ApiError('CONFLICT');return true;};
 if(await replay())return;
 const schedule=await resolveSchedule(db,id);if(!schedule)throw new ApiError('NOT_FOUND');
 const toggle='open' in change;
 if(toggle&&!admin||!toggle&&!admin&&change.staffId!==actor.staffId)throw new ApiError('FORBIDDEN');
 const now=Date.now(),statements=[materialize(db,actor,schedule),scheduleGuard(db,id,version===0?1:version,toggle?['PENDING','CONFIRMED','CANCELLED']:['PENDING','CONFIRMED'])];
 if(!toggle){
  statements.push(db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM staff_profiles WHERE id=? AND employment_status='ACTIVE') AND (?=1 OR EXISTS(SELECT 1 FROM business_dates WHERE id=? AND starts_at>unixepoch('subsec')*1000))`).bind(change.staffId,Number(admin),id));
  // Keep historical notes when checking/unchecking.
  statements.push(db.prepare("INSERT INTO staff_availabilities VALUES(?,?,?,'',?,?) ON CONFLICT(business_date_id,staff_id) DO UPDATE SET availability=excluded.availability,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(id,change.staffId,change.willing?'YES':'NO',actor.id,now));
 }
 const after=toggle?{status:change.open?'CONFIRMED':'CANCELLED'}:{staffId:change.staffId,availability:change.willing?'YES':'NO'};
 statements.splice(2,0,db.prepare(`INSERT INTO schedule_events VALUES(?,?,?,?,json_object('before',json(${toggle?"(SELECT json_object('status',status) FROM business_dates WHERE id=?)":"(SELECT json_object('availability',availability,'note',note) FROM staff_availabilities WHERE business_date_id=? AND staff_id=?)"}),'after',json(?)),?)`).bind(crypto.randomUUID(),id,actor.id,toggle?'CALENDAR_DAY_CHANGED':admin?'CALENDAR_REPLY_ADMIN':'CALENDAR_REPLY_SELF',id,...(toggle?[]:[change.staffId]),JSON.stringify(after),now));
 statements.push(db.prepare(`UPDATE business_dates SET ${toggle?'status=?,':''}version=version+1,updated_at=? WHERE id=?`).bind(...(toggle?[change.open?'CONFIRMED':'CANCELLED']:[]),now,id));
 statements.push(audit(db,actor.id,toggle?'CALENDAR_DAY_CHANGED':'CALENDAR_REPLY',id,now,requestId),db.prepare('INSERT INTO schedule_operations VALUES(?,?,?,?)').bind(operationId,actor.id,payload,now),db.prepare('DELETE FROM media_conflict_guard'));
 try{await guardedWrite(db,actor,admin?'ADMIN':'STAFF',now,statements);}catch(e){if(await replay())return;throw e;}
}
// POS offers virtual defaults for the current and following month; all persisted history remains available.
export async function defaultPosSchedules(db:D1Database){
 const today=businessDay(Date.now()),nextDate=new Date(today.slice(0,7)+'-15T12:00:00Z');nextDate.setUTCMonth(nextDate.getUTCMonth()+1);
 const next=nextDate.toISOString().slice(0,7),dates=[...monthDates(today.slice(0,7)),...monthDates(next)].filter(d=>d>=today),last=dates.at(-1)!;
 const result=await db.batch([
  db.prepare('SELECT effective_date FROM calendar_policy WHERE id=1'),
  db.prepare('SELECT business_date,starts_at,ends_at,status FROM business_dates WHERE business_date BETWEEN ? AND ? OR (starts_at<? AND ends_at>?)').bind(today,last,Date.parse(last+'T21:00:00+08:00')+3*3600000,Date.parse(today+'T21:00:00+08:00')),
 ]);
 const effective=(result[0]!.results[0] as {effective_date:string}).effective_date,rows=result[1]!.results as {business_date:string;starts_at:number;ends_at:number;status:string}[];
 return dates.filter(d=>d>=effective&&!rows.some(r=>r.business_date===d)).map(defaultSchedule).filter(s=>s.status==='CONFIRMED'&&!rows.some(r=>r.status!=='CANCELLED'&&r.starts_at<s.endsAt&&r.ends_at>s.startsAt));
}
// An unmaterialized open day has no replies. Never substitute another day's team.
export async function dutyRoster(db:D1Database, today=businessDay(Date.now())):Promise<import('../../../shared/calendar').DutyRoster>{
 const fallback=defaultSchedule(today);
 const day=await db.prepare(`SELECT
  EXISTS(SELECT 1 FROM business_dates WHERE business_date=?1) AS persisted,
  EXISTS(SELECT 1 FROM business_dates WHERE business_date=?1 AND status='CONFIRMED') AS confirmed,
  (SELECT effective_date FROM calendar_policy WHERE id=1)<=?1 AND NOT EXISTS(
   SELECT 1 FROM business_dates WHERE status<>'CANCELLED' AND starts_at<?2 AND ends_at>?3
  ) AS allowed`).bind(today,fallback.endsAt,fallback.startsAt).first<{persisted:number;confirmed:number;allowed:number}>();
 if(!day)throw new Error('Missing calendar state');
 const isToday=day.persisted?!!day.confirmed:!!day.allowed&&fallback.status==='CONFIRMED';
 if(isToday&&!day.persisted)return {date:today,isToday,people:[]};
 const attendance=isToday?`AND p.id IN (SELECT a.staff_id FROM business_dates d JOIN staff_availabilities a ON a.business_date_id=d.id
   WHERE d.business_date=? AND d.status='CONFIRMED' AND a.availability='YES')`:'';
 const rows=await db.prepare(`SELECT p.id,p.nickname,p.character_name AS characterName,p.keywords_json,
  (SELECT media_id FROM staff_image_slots WHERE staff_id=p.id AND slot=0) AS avatarId
  FROM staff_profiles p WHERE p.is_public=1 AND p.employment_status='ACTIVE'
  ${attendance}
  ORDER BY p.sort_order,p.id`).bind(...(isToday?[today]:[])).all<{id:string;nickname:string;characterName:string;keywords_json:string;avatarId:string|null}>();
 return {date:isToday?today:null,isToday,people:rows.results.map(({keywords_json,...person})=>({...person,keywords:JSON.parse(keywords_json) as string[]}))};
}

export async function nextBusiness(db:D1Database):Promise<BusinessTime|null>{
 const [existing,virtual]=await Promise.all([db.prepare("SELECT id,business_date AS businessDate,starts_at AS startsAt,ends_at AS endsAt FROM business_dates WHERE status='CONFIRMED' AND starts_at>? ORDER BY starts_at,id LIMIT 1").bind(Date.now()).first<BusinessTime>(),defaultPosSchedules(db)]);
 const first=[...(existing?[existing]:[]),...virtual.filter(s=>s.startsAt>Date.now())].sort((a,b)=>a.startsAt-b.startsAt)[0];
 return first?{id:first.id,businessDate:first.businessDate,startsAt:first.startsAt,endsAt:first.endsAt}:null;
}
