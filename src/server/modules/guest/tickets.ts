import {finalize,pendingApplication,voidRequestStatements} from '../pos/service';
import {appointmentSources} from '../pos/service';
import { ApiError, type Actor } from '../../http/api';
import { runBatch } from '../../db/writes';
import { guard } from '../pos/repository';
import { detail, duty, staffWrite } from './access';

export async function withdraw(db:D1Database,hash:string,id:string,version:number){
 await runBatch(db,[
  guard(db,`EXISTS(SELECT 1 FROM ${detail} JOIN guest_entries e ON e.id=s.operator_id
   WHERE o.id=? AND o.state='PENDING' AND o.version=? AND e.session_hash=? AND e.confirmed=1 AND g.stopped_at IS NULL)`,
   [id,version,hash]),
  db.prepare("UPDATE guest_orders SET state='WITHDRAWN',version=version+1 WHERE id=?").bind(id),
  db.prepare(`INSERT INTO guest_events(id,schedule_id,order_id,entry_id,action,occurred_at)
    SELECT ?,s.schedule_id,o.id,s.operator_id,'WITHDRAW',? FROM ${detail} WHERE o.id=?`).bind(crypto.randomUUID(),Date.now(),id),
  db.prepare('DELETE FROM media_conflict_guard')
 ]);
}

// The receipt is created from the frozen submission only, never from today's catalog.
function receipt(db:D1Database,actor:Actor,id:string,receiptId:string,now:number){
 return [
  db.prepare(`INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,cart_json,
    total,minimum_charge,charge_kind,created_by,created_at,updated_at,completed_by,completed_at)
    SELECT ?,e.customer_id,s.schedule_id,json_object('businessDate',b.business_date,'startsAt',b.starts_at,'endsAt',b.ends_at),
    json_object('characterName',c.character_name,'server',c.server),'COMPLETED',o.lines,o.total,0,'SEAT',
    o.accepted_by,s.submitted_at,?,?,? FROM ${detail} JOIN guest_entries e ON e.id=s.consumer_id
    JOIN customers c ON c.id=e.customer_id WHERE o.id=?`).bind(receiptId,now,actor.id,now,id),
  appointmentSources(db,receiptId),
  db.prepare("INSERT INTO order_events VALUES(?,?,?,'GUEST_PAYMENT',?,?)").bind(crypto.randomUUID(),receiptId,actor.id,JSON.stringify({ticket:id}),now),
  db.prepare('UPDATE ranking_state SET revision=revision+1 WHERE id=1')
 ];
}

export async function decide(db:D1Database,actor:Actor,id:string,version:number,
 action:'ACCEPT'|'REJECT'|'COLLECT',reason=''){
 const now=Date.now(),paid=action==='COLLECT';
 const state={ACCEPT:'ACCEPTED',REJECT:'REJECTED',COLLECT:'PAID'}[action];
 const receiptId=paid?crypto.randomUUID():null;
 const permission=`${duty} AND (o.provider_id IS NULL OR o.provider_id=staff)`;
 await staffWrite(db,actor,`${detail} WHERE o.id=? AND o.version=? AND o.state=? AND o.pending_reason IS NULL AND ${permission}`,
 [id,version,paid?'ACCEPTED':'PENDING'],[
  ...(receiptId?receipt(db,actor,id,receiptId,now):[]),
  db.prepare(`UPDATE guest_orders SET state=?,version=version+1,
   accepted_by=coalesce(accepted_by,?),collected_by=?,receipt_id=? WHERE id=?`)
   .bind(state,action==='ACCEPT'?actor.id:null,paid?actor.id:null,receiptId,id),
  db.prepare(`INSERT INTO guest_events(id,schedule_id,order_id,actor_id,action,reason,occurred_at)
   SELECT ?,s.schedule_id,o.id,?,?,?,? FROM ${detail} WHERE o.id=?`)
   .bind(crypto.randomUUID(),actor.id,action,reason,now,id)
 ]);
}

// Unpaid review keeps the original state and reservation until ADMIN approval.
// Paid reviews continue through the existing receipt review and payroll adjustment.
export async function reviewUnpaid(db:D1Database, actor:Actor, id:string, version:number,
 action:'REQUEST'|'APPROVE'|'DENY'|'DIRECT', reason:string){
 const request=action==='REQUEST',review=action==='APPROVE'||action==='DENY';
 const cancel=action==='APPROVE'||action==='DIRECT';
 if(action!=='APPROVE'&&!reason.trim())throw new ApiError('VALIDATION_FAILED');
 const permission=request?`NOT admin AND ${duty} AND (o.provider_id IS NULL OR o.provider_id=staff)`:'admin';
 await staffWrite(db,actor,`${detail} WHERE o.id=? AND o.version=? AND o.state='ACCEPTED'
  AND (o.pending_reason IS NOT NULL)=? AND ${permission}`,[id,version,Number(review)],[
  db.prepare(`INSERT INTO guest_events(id,schedule_id,order_id,actor_id,action,reason,occurred_at)
   SELECT ?,s.schedule_id,o.id,?,?,CASE WHEN ? THEN o.pending_reason ELSE ? END,? FROM ${detail} WHERE o.id=?`)
   .bind(crypto.randomUUID(),actor.id,'VOID_'+action,Number(action==='APPROVE'),reason,Date.now(),id),
  db.prepare(`UPDATE guest_orders SET version=version+1,pending_reason=?,
    state=CASE WHEN ? THEN 'CANCELLED' ELSE state END WHERE id=?`)
    .bind(request?reason:null,Number(cancel),id)
 ]);
}

export async function reviewTicket(db:D1Database,actor:Actor,id:string,version:number,
 action:'REQUEST'|'APPROVE'|'DENY'|'DIRECT',reason:string,requestId:string){
 const row=await db.prepare(`SELECT o.receipt_id AS receipt,coalesce(r.version,o.version) AS version FROM guest_orders o LEFT JOIN orders r ON r.id=o.receipt_id WHERE o.id=?`)
  .bind(id).first<{receipt:string|null;version:number}>();
 if(!row||row.version!==version)throw new ApiError('CONFLICT');
 if(!row.receipt)return reviewUnpaid(db,actor,id,version,action,reason);
 const receipt=row.receipt;
 const key=crypto.randomUUID();
 if(action==='REQUEST'){
  await staffWrite(db,actor,`${detail} WHERE o.id=? AND o.receipt_id=? AND o.state='PAID'
   AND NOT admin AND ${duty} AND (o.provider_id IS NULL OR o.provider_id=staff)`,[id,receipt],
   voidRequestStatements(db,actor,receipt,key,version,reason,requestId,Date.now()));
  return;
 }
 if(!actor.roles.includes('ADMIN'))throw new ApiError('FORBIDDEN');
 if(action==='DIRECT')return finalize(db,actor,receipt,key,version,'void',null,null,reason,requestId);
 const application=await db.prepare(`SELECT r.id,json_extract(r.detail_json,'$.detail.reason') AS reason ${pendingApplication('?')}`)
  .bind(receipt).first<{id:string;reason:string}>();
 if(!application)throw new ApiError('CONFLICT');
 await finalize(db,actor,receipt,key,version,'void',null,null,application.reason,requestId,
  {application:application.id,decision:action==='APPROVE'?'APPROVED':'REJECTED',reason});
}
