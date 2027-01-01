import { materialize,resolveSchedule } from '../schedules/calendar';
import type { Actor } from '../../http/api';
import { ApiError } from '../../http/api';
import { guardedWrite } from '../../db/writes';
import { guard } from '../pos/repository';

// Resolve live capabilities inside the same SQL statement as the protected resource.
export const operator = `WITH principal AS (
 SELECT u.id AS uid, p.id AS staff, p.position AS job,
 EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role_code='ADMIN') AS admin,
 EXISTS(SELECT 1 FROM user_roles WHERE user_id=u.id AND role_code='STAFF') AS member
 FROM users u JOIN sessions t ON t.user_id=u.id
 LEFT JOIN staff_profiles p ON p.id=u.staff_id AND p.employment_status='ACTIVE'
 WHERE t.token_hash=? AND u.id=? AND t.revoked_at IS NULL AND t.expires_at>?
 AND t.credential_version=u.credential_version AND u.is_active=1 AND u.must_change_password=0
 AND t.credential_version=? AND (u.staff_id IS NULL OR p.id IS NOT NULL)
)`;
export const desk = "(admin OR (member AND job='FRONT_DESK'))";
export const willing = `member AND EXISTS(SELECT 1 FROM staff_availabilities a
 WHERE a.business_date_id=g.schedule_id AND a.staff_id=staff AND a.availability='YES')`;
export const duty = `(${willing} AND EXISTS(SELECT 1 FROM guest_duties d
 WHERE d.schedule_id=g.schedule_id AND d.staff_id=staff))`;
export const visible = '(admin OR ('+duty+' AND (o.provider_id IS NULL OR o.provider_id=staff)))';
export const active = `g.stopped_at IS NULL AND b.status='CONFIRMED' AND b.starts_at<=?
 AND NOT EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=g.schedule_id)`;
export const scene = 'guest_shifts g JOIN business_dates b ON b.id=g.schedule_id';
export const detail = 'guest_orders o JOIN guest_submissions s ON s.id=o.submission_id JOIN guest_shifts g ON g.schedule_id=s.schedule_id JOIN business_dates b ON b.id=g.schedule_id';

export async function staffWrite(db:D1Database, actor:Actor, check:string,
 values:(string|number|null)[], writes:D1PreparedStatement[], setup:D1PreparedStatement[]=[] ) {
 await guardedWrite(db,actor,null,Date.now(),[
  ...setup,
  guard(db,operator+' SELECT EXISTS(SELECT 1 FROM principal CROSS JOIN '+check+')',
    [actor.tokenHash,actor.id,Date.now(),actor.credentialVersion,...values]),
  ...writes,db.prepare('DELETE FROM media_conflict_guard')
 ]);
}

export async function readTicket(db:D1Database, actor:Actor, id:string){
 const row=await db.prepare(`${operator} SELECT o.id,o.lines,o.total,o.provider_id,o.state,o.version,
 o.pending_reason,o.accepted_by,o.collected_by,s.schedule_id FROM principal CROSS JOIN ${detail}
 WHERE o.id=? AND ${visible}`).bind(actor.tokenHash,actor.id,Date.now(),actor.credentialVersion,id).first();
 if(!row)throw new ApiError('NOT_FOUND');
 return row;
}

// A group number never substitutes for a server-verified browser credential.
export const guest = `guest_entries me JOIN guest_entries target
 ON target.schedule_id=me.schedule_id AND target.group_code=me.group_code
 JOIN guest_shifts g ON g.schedule_id=me.schedule_id JOIN business_dates b ON b.id=g.schedule_id`;
export const memberCheck = `me.session_hash=? AND me.schedule_id=? AND target.id=? AND me.confirmed=1 AND me.group_code IS NOT NULL`;

export async function shiftAction(db:D1Database,actor:Actor,schedule:string,
 action:'START'|'RESUME'|'PAUSE'|'STOP',version=0){
 const now=Date.now();
 // A willing employee can start before the first admission. An unauthorized
 // attempt rolls the shift creation back with the capability guard.
 const setup=[db.prepare(`INSERT INTO guest_shifts(schedule_id,opened_by,opened_at)
    SELECT id,?,? FROM business_dates WHERE id=? AND status='CONFIRMED'
    ON CONFLICT(schedule_id) DO NOTHING`).bind(actor.id,now,schedule)];
 const writes:D1PreparedStatement[]=[];
 if(action==='START'){
  const slot=await resolveSchedule(db,schedule);
  if(!slot||slot.status!=='CONFIRMED')throw new ApiError('CONFLICT');
  if(slot.version===0)setup.unshift(materialize(db,actor,slot));
 }
 let permission=desk;
 if(action==='STOP'){
  writes.push(db.prepare('UPDATE guest_shifts SET stopped_at=?,stopped_by=? WHERE schedule_id=?').bind(now,actor.id,schedule));
 }else{
  permission=(action==='PAUSE'?'member':willing)+' AND staff=?';
  if(action==='RESUME')permission+=' AND EXISTS(SELECT 1 FROM staff_profiles WHERE id=staff AND is_public=1)';
  if(action==='START'){
   writes.push(db.prepare('INSERT INTO guest_duties(schedule_id,staff_id,started_at) VALUES(?,?,?)').bind(schedule,actor.staffId,now));
  }else{
   permission+=` AND EXISTS(SELECT 1 FROM guest_duties WHERE schedule_id=g.schedule_id AND staff_id=staff AND version=?)`;
   writes.push(db.prepare('UPDATE guest_duties SET accepting=?,version=version+1 WHERE schedule_id=? AND staff_id=?').bind(Number(action==='RESUME'),schedule,actor.staffId));
  }
 }
 writes.push(db.prepare('INSERT INTO guest_events(id,schedule_id,actor_id,action,occurred_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),schedule,actor.id,action,now));
 await staffWrite(db,actor,`${scene} WHERE g.schedule_id=? AND ${active} AND ${permission}`,
 [schedule,now,...(action==='STOP'?[]:[actor.staffId,...(action==='START'?[]:[version])])],writes,setup);
}

// Projection for a returning browser. No other member's purchases or account details.
export async function ownTickets(db:D1Database,sessionHash:string,schedule:string){
 const row=await db.prepare(`SELECT e.id,CASE WHEN e.confirmed THEN e.group_code END AS group_code,c.character_name,c.server
 FROM guest_entries e JOIN customers c ON c.id=e.customer_id JOIN guest_shifts g ON g.schedule_id=e.schedule_id
 WHERE e.session_hash=? AND e.schedule_id=? AND g.stopped_at IS NULL`)
 .bind(sessionHash,schedule).first<{id:string;group_code:string|null;character_name:string;server:string}>();
 if(!row)throw new ApiError('FORBIDDEN');
 if(!row.group_code)return {identity:row,tickets:[]};
 const tickets=await db.prepare(`SELECT o.id,o.lines,o.total,o.state,o.version,s.submitted_at,s.operator_id=e.id AS canWithdraw
 FROM guest_entries e JOIN guest_shifts g ON g.schedule_id=e.schedule_id
 JOIN guest_submissions s ON s.consumer_id=e.id JOIN guest_orders o ON o.submission_id=s.id
 WHERE e.id=? AND e.confirmed=1 AND e.session_hash=? AND g.stopped_at IS NULL
 ORDER BY s.submitted_at DESC,o.id`).bind(row.id,sessionHash).all();
 return {identity:row,tickets:tickets.results};
}
