import type { Actor } from '../../http/api';
import { ApiError } from '../../http/api';
import { runBatch } from '../../db/writes';
import { guard } from '../pos/repository';
import { SEAT_FEE } from '../../../shared/pos';
import { active as openScene, desk, operator, scene, staffWrite } from './access';

// Only the desk service can supply credential fingerprints.
const active=`${openScene} AND EXISTS(SELECT 1 FROM order_cutover WHERE id=1 AND mode='LIVE')`;

export async function admit(db:D1Database,actor:Actor,schedule:string,customer:string,codeHash:string,setup:D1PreparedStatement[]=[],id:string=crypto.randomUUID()){
 if(!codeHash)throw new ApiError('VALIDATION_FAILED');
 const existing=()=>db.prepare(`${operator} SELECT e.id FROM principal CROSS JOIN guest_entries e
 JOIN guest_shifts g ON g.schedule_id=e.schedule_id
 WHERE e.schedule_id=? AND e.customer_id=? AND g.stopped_at IS NULL AND ${desk}`)
 .bind(actor.tokenHash,actor.id,Date.now(),actor.credentialVersion,schedule,customer).first<string>('id');
 const prior=await existing();
 if(prior)return prior;
 const fee=crypto.randomUUID(), now=Date.now();
 try{
  await staffWrite(db,actor,`business_dates b WHERE b.id=? AND b.status='CONFIRMED' AND b.starts_at<=?
   AND ${desk} AND NOT EXISTS(SELECT 1 FROM guest_shifts WHERE schedule_id=b.id AND stopped_at IS NOT NULL)
   AND NOT EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=b.id)
   AND EXISTS(SELECT 1 FROM customers WHERE id=?)`,[schedule,now,customer],[
   db.prepare('INSERT INTO guest_shifts(schedule_id,opened_by,opened_at) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(schedule,actor.id,now),
   db.prepare(`INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,status,
     total,minimum_charge,charge_kind,created_by,created_at,updated_at,completed_by,completed_at)
     SELECT ?,c.id,b.id,json_object('businessDate',b.business_date,'startsAt',b.starts_at,'endsAt',b.ends_at),
     json_object('characterName',c.character_name,'server',c.server),'COMPLETED',?,?,'SEAT',?,?,?,?,?
     FROM customers c CROSS JOIN business_dates b WHERE c.id=? AND b.id=?`)
    .bind(fee,SEAT_FEE,SEAT_FEE,actor.id,now,now,actor.id,now,customer,schedule),
   db.prepare('INSERT INTO guest_entries(id,schedule_id,customer_id,fee_order_id,code_hash) VALUES(?,?,?,?,?)')
    .bind(id,schedule,customer,fee,codeHash),
   db.prepare("INSERT INTO order_events VALUES(?,?,?,'ADMISSION',?,?)").bind(crypto.randomUUID(),fee,actor.id,JSON.stringify({entry:id}),now),
   db.prepare("INSERT INTO guest_events(id,schedule_id,entry_id,actor_id,action,occurred_at) VALUES(?,?,?,?,'ADMIT',?)")
    .bind(crypto.randomUUID(),schedule,id,actor.id,now),
   db.prepare('UPDATE ranking_state SET revision=revision+1 WHERE id=1')
  ],setup);
  return id;
 }catch(error){
  const winner=await existing();
  if(winner)return winner;
  throw error;
 }
}

export function reissue(db:D1Database,actor:Actor,schedule:string,id:string,generation:number,hash:string,checks:D1PreparedStatement[]=[]){
 if(!hash)throw new ApiError('VALIDATION_FAILED');
 return staffWrite(db,actor,`${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
 WHERE g.schedule_id=? AND e.id=? AND e.generation=? AND e.code_hash IS NOT ? AND ${desk} AND ${active}`,
 [schedule,id,generation,hash,Date.now()],[
  ...checks,
  db.prepare('UPDATE guest_entries SET confirmed=0,session_hash=NULL,code_hash=?,generation=generation+1 WHERE id=?').bind(hash,id),
  db.prepare("INSERT INTO guest_events(id,schedule_id,entry_id,actor_id,action,occurred_at) VALUES(?,?,?,?,'REISSUE',?)")
   .bind(crypto.randomUUID(),schedule,id,actor.id,Date.now())
 ]);
}

// Verification grants identity review only. Joining requires a second explicit action.
export async function redeem(db:D1Database,schedule:string,codeHash:string,sessionHash:string){
 if(!codeHash||!sessionHash)throw new ApiError('VALIDATION_FAILED');
 await runBatch(db,[
  guard(db,`EXISTS(SELECT 1 FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
   JOIN orders f ON f.id=e.fee_order_id AND f.status='COMPLETED'
   WHERE g.schedule_id=? AND e.code_hash=? AND ${active})`,[schedule,codeHash,Date.now()]),
  db.prepare('UPDATE guest_entries SET confirmed=0,code_hash=NULL,session_hash=? WHERE schedule_id=? AND code_hash=?')
   .bind(sessionHash,schedule,codeHash),
  db.prepare('DELETE FROM media_conflict_guard')
 ]);
}

// Reject the surplus range and numeric-only results instead of biasing a position.
function createPNR(){
 const sample=new Uint32Array(1);
 const space=36**6;
 for(;;){
  crypto.getRandomValues(sample);
  if(sample[0]!>=space)continue;
  const value=sample[0]!.toString(36).padStart(6,'0').toUpperCase();
  if(/[A-Z]/.test(value))return value;
 }
}

export async function confirm(db:D1Database,schedule:string,sessionHash:string,group?:string,expectedEntry?:string){
 const now=Date.now(), code=group?.trim().toUpperCase()||null;
 if(code&&!/^(?=.*[A-Z])[A-Z0-9]{6}$/.test(code))throw new ApiError('VALIDATION_FAILED','group');
 const entry=await db.prepare(`SELECT e.id,e.group_code FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
 WHERE g.schedule_id=? AND e.session_hash=? AND ${active}`).bind(schedule,sessionHash,now).first<{id:string;group_code:string|null}>();
 if(!entry||(expectedEntry&&entry.id!==expectedEntry))throw new ApiError('FORBIDDEN');
 if(entry.group_code){
  await runBatch(db,[
   guard(db,`EXISTS(SELECT 1 FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
    WHERE g.schedule_id=? AND e.id=? AND e.session_hash=? AND e.group_code=? AND ${active})`,
    [schedule,entry.id,sessionHash,entry.group_code,Date.now()]),
   db.prepare('UPDATE guest_entries SET confirmed=1 WHERE id=? AND confirmed=0').bind(entry.id),
   db.prepare('DELETE FROM media_conflict_guard')
  ]);
  return entry.group_code;
 }
 for(let attempt=0;attempt<5;attempt++){
  const target=code??createPNR();
  try{
    await runBatch(db,[
     guard(db,`EXISTS(SELECT 1 FROM ${scene} JOIN guest_entries e ON e.schedule_id=g.schedule_id
      WHERE g.schedule_id=? AND e.id=? AND e.session_hash=? AND e.group_code IS NULL AND ${active})`,
      [schedule,entry.id,sessionHash,Date.now()]),
     ...(code?[guard(db,'EXISTS(SELECT 1 FROM guest_groups WHERE schedule_id=? AND code=?)',[schedule,code])]:
      [db.prepare('INSERT INTO guest_groups VALUES(?,?)').bind(schedule,target)]),
     db.prepare('UPDATE guest_entries SET group_code=?,confirmed=1 WHERE id=?').bind(target,entry.id),
     db.prepare('DELETE FROM media_conflict_guard')
    ]);
   return target;
  }catch(error){
   // A collision must never be treated as a request to join the existing group.
   if(code||!(error instanceof ApiError&&error.code==='CONFLICT'))throw error;
   if(!await db.prepare('SELECT 1 FROM guest_groups WHERE schedule_id=? AND code=?').bind(schedule,target).first())throw error;
  }
 }
 throw new ApiError('CONFLICT');
}
