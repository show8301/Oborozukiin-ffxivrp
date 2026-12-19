import { audit, guardedWrite } from '../../db/writes';
import { ApiError } from '../../http/api';
import type { Actor } from '../../http/api';
import { businessDay } from '../../../shared/schedules';
import type { Availability, Reply, Schedule, ScheduleEvent, ScheduleList } from '../../../shared/schedules';
import { columns, readSchedule, scheduleGuard } from './repository';
export type Candidate = { id: string; startsAt: number; endsAt: number; responseDeadline: number };
async function replay(db: D1Database,actor: Actor,operationId: string,payload: string) {
  const row = await db.prepare('SELECT actor_id,payload FROM schedule_operations WHERE id=?').bind(operationId).first<{actor_id:string;payload:string}>();
  if (!row) return false;
  if (row.actor_id !== actor.id || row.payload !== payload) throw new ApiError('CONFLICT');
  return true;
}
function receipt(db: D1Database,actor: Actor,id: string,payload: string,now: number) {
  return db.prepare('INSERT INTO schedule_operations VALUES(?,?,?,?)').bind(id,actor.id,payload,now);
}
async function commit(db: D1Database,actor: Actor,role: 'STAFF'|'ADMIN',operationId: string,payload: string,statements: D1PreparedStatement[]) {
  try { await guardedWrite(db,actor,role,Date.now(),[receipt(db,actor,operationId,payload,Date.now()),...statements,db.prepare('DELETE FROM media_conflict_guard')]); }
  catch (error) {
    // A concurrent identical retry may have committed first. Recheck receipt, never duplicate events.
    if (await replay(db,actor,operationId,payload)) return;
    if (error instanceof Error && error.message.includes('SCHEDULE_OVERLAP')) throw new ApiError('CONFLICT','timeOverlap');
    throw error;
  }
}
export async function createCandidates(db: D1Database,actor: Actor,operationId: string,entries: Candidate[],requestId: string) {
  const payload = JSON.stringify({create:entries});
  if (await replay(db,actor,operationId,payload)) return;
  const now = Date.now();
  const statements = entries.flatMap(row => [
    db.prepare('INSERT INTO business_dates(id,business_date,starts_at,ends_at,response_deadline,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(row.id,businessDay(row.startsAt),row.startsAt,row.endsAt,row.responseDeadline,actor.id,now,now),
    db.prepare("INSERT INTO schedule_events VALUES(?,?,?,'CREATED',?,?)").bind(crypto.randomUUID(),row.id,actor.id,JSON.stringify(row),now),
    audit(db,actor.id,'SCHEDULE_CREATED',row.id,now,requestId),
  ]);
  await commit(db,actor,'ADMIN',operationId,payload,statements);
}
export async function changeSchedule(db: D1Database,actor: Actor,id: string,version: number,operationId: string,
  change: { status: 'CONFIRMED'|'CANCELLED' } | { staffId: string; availability: Availability; note: string },admin: boolean,requestId: string) {
  const payload = JSON.stringify({id,version,change});
  if (await replay(db,actor,operationId,payload)) return;
  const existing = await readSchedule(db,id);
  if (!existing) throw new ApiError('NOT_FOUND');
  const decision = 'status' in change;
  if ((!admin && decision) || (!admin && 'staffId' in change && change.staffId !== actor.staffId)) throw new ApiError('FORBIDDEN');
  const now = Date.now();
  const states = decision ? change.status === 'CONFIRMED' ? ['PENDING'] : ['PENDING','CONFIRMED'] : admin ? ['PENDING','CONFIRMED'] : ['PENDING'];
  const statements = [scheduleGuard(db,id,version,states)];
  if(!admin&&!decision)statements.push(db.prepare("INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM business_dates WHERE id=? AND starts_at>unixepoch('subsec')*1000)").bind(id));
  const action = decision ? change.status : admin ? 'REPLY_BY_ADMIN' : 'REPLY_BY_SELF';
  // Snapshot before/after inside the same transaction; no private notes in public DTOs or logs.
  const beforeSql = decision ? 'NULL' : `(SELECT json_object('availability',availability,'note',note) FROM staff_availabilities WHERE business_date_id=? AND staff_id=?)`;
  statements.push(db.prepare(`INSERT INTO schedule_events VALUES(?,?,?,?,json_object('before',json(${beforeSql}),'after',json(?)),?)`)
    .bind(crypto.randomUUID(),id,actor.id,action,...(decision ? [] : [id,change.staffId]),JSON.stringify(decision ? {status:change.status,previousStatus:existing.status} : change),now));
  if (decision) statements.push(db.prepare('UPDATE business_dates SET status=?,version=version+1,updated_at=? WHERE id=?').bind(change.status,now,id));
  else {
    statements.push(db.prepare('INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM staff_profiles WHERE id=?)').bind(change.staffId));
    statements.push(db.prepare(`INSERT INTO staff_availabilities VALUES(?,?,?,?,?,?) ON CONFLICT(business_date_id,staff_id) DO UPDATE SET availability=excluded.availability,note=excluded.note,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(id,change.staffId,change.availability,change.note,actor.id,now));
    statements.push(db.prepare('UPDATE business_dates SET version=version+1,updated_at=? WHERE id=?').bind(now,id));
  }
  statements.push(audit(db,actor.id,'SCHEDULE_'+action,id,now,requestId));
  await commit(db,actor,admin ? 'ADMIN' : 'STAFF',operationId,payload,statements);
}
export async function listSchedules(db: D1Database,history: boolean,offset: number): Promise<ScheduleList> {
  const now = Date.now();
  // One batch snapshot avoids a reply from a different version being rendered alongside a decision.
  const results = await db.batch([
    db.prepare(`SELECT ${columns} FROM business_dates WHERE (ends_at<=? OR status='CANCELLED')=? ORDER BY starts_at ${history?'DESC':'ASC'},id LIMIT 51 OFFSET ?`).bind(now,Number(history),offset),
    db.prepare(`SELECT business_date_id AS scheduleId,staff_id AS staffId,availability,note,updated_at AS updatedAt FROM staff_availabilities WHERE business_date_id IN (SELECT id FROM business_dates WHERE (ends_at<=? OR status='CANCELLED')=? ORDER BY starts_at ${history?'DESC':'ASC'},id LIMIT 50 OFFSET ?)`).bind(now,Number(history),offset),
    db.prepare('SELECT id,nickname,position,employment_status AS employmentStatus FROM staff_profiles ORDER BY sort_order,id'),
  ]);
  return { schedules:(results[0]!.results as Schedule[]).slice(0,50),hasMore:results[0]!.results.length>50,replies:results[1]!.results as Reply[],staff:results[2]!.results as ScheduleList['staff'] };
}
export async function scheduleEvents(db: D1Database,id: string,offset: number): Promise<ScheduleEvent[]> {
  if (!await readSchedule(db,id)) throw new ApiError('NOT_FOUND');
  const {results} = await db.prepare(`SELECT e.id,e.action,u.username AS actor,e.occurred_at AS occurredAt,e.detail_json FROM schedule_events e JOIN users u ON u.id=e.actor_id WHERE e.business_date_id=? ORDER BY e.occurred_at DESC,e.id LIMIT 50 OFFSET ?`).bind(id,offset).all<{id:string;action:string;actor:string;occurredAt:number;detail_json:string}>();
  return results.map(({detail_json,...row})=>({...row,detail:JSON.parse(detail_json) as Record<string,unknown>}));
}
