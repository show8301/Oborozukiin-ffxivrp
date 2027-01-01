import { ApiError, type Actor } from '../../http/api';
import { guard } from '../pos/repository';
import { defaultPosSchedules, materialize, resolveSchedule } from '../schedules/calendar';
import { desk, operator } from './access';
import { admit, reissue } from './admission';
import type { Server } from '../../../shared/pos';

type Identity={characterName:string;server:Server};
type Entry={id:string;generation:number;amount:number;paidAt:number;used:number;status:string};
type CustomerRow=Identity & {customerId:string};
const key=(name:string)=>name.normalize('NFKC').toLocaleLowerCase('en-US');
const principal=(actor:Actor)=>[actor.tokenHash,actor.id,Date.now(),actor.credentialVersion];

export async function authorizeDesk(db:D1Database,actor:Actor){
 if(!await db.prepare(operator+' SELECT 1 FROM principal WHERE '+desk).bind(...principal(actor)).first())
  throw new ApiError('FORBIDDEN');
}

export async function sessions(db:D1Database){
 const now=Date.now();
 const [rows,defaults]=await Promise.all([
  db.prepare(`SELECT b.id,b.business_date AS businessDate,b.starts_at AS startsAt,b.ends_at AS endsAt
    FROM business_dates b LEFT JOIN guest_shifts g ON g.schedule_id=b.id
    WHERE b.status='CONFIRMED' AND b.starts_at<=? AND (b.ends_at>? OR g.schedule_id IS NOT NULL)
    AND g.stopped_at IS NULL AND NOT EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=b.id)
    ORDER BY b.starts_at DESC`).bind(now,now).all<{id:string;businessDate:string;startsAt:number;endsAt:number}>(),
  defaultPosSchedules(db)
 ]);
 return [...rows.results,...defaults.filter(s=>s.startsAt<=now&&now<s.endsAt).map(({id,businessDate,startsAt,endsAt})=>({id,businessDate,startsAt,endsAt}))];
}

export async function lookup(db:D1Database,actor:Actor,schedule:string,who:Identity){
 const row=await db.prepare(`${operator} SELECT c.id AS customerId,c.character_name AS characterName,c.server,
  e.id,e.generation,o.total AS amount,o.completed_at AS paidAt,o.status,e.code_hash IS NULL AS used
  FROM principal CROSS JOIN customers c LEFT JOIN guest_entries e ON e.customer_id=c.id AND e.schedule_id=?
  LEFT JOIN orders o ON o.id=e.fee_order_id WHERE ${desk} AND c.name_key=? AND c.server=?`)
  .bind(...principal(actor),schedule,key(who.characterName),who.server).first<CustomerRow&Entry>();
 return {characterName:row?.characterName??who.characterName,server:who.server,
   entry:row?.id?{id:row.id,generation:row.generation,amount:row.amount,paidAt:row.paidAt,status:row.status,used:!!row.used}:null};
}

export async function issue(db:D1Database,actor:Actor,schedule:string,who:Identity,
 replacement:{id:string;generation:number}|null,generate:()=>Promise<{code:string;hash:string}>){
 const current=await lookup(db,actor,schedule,who);
 if(replacement){
  if(current.entry?.id!==replacement.id||current.entry.generation!==replacement.generation||current.entry.status!=='COMPLETED')
   throw new ApiError('CONFLICT');
 }else if(current.entry)return {...current,code:null};
 const slot=await resolveSchedule(db,schedule);
 const now=Date.now();
 if(!slot||slot.status!=='CONFIRMED'||slot.startsAt>now)throw new ApiError('CONFLICT');
 const customerKey=key(who.characterName);
 const customer=await db.prepare('SELECT id FROM customers WHERE name_key=? AND server=?')
  .bind(customerKey,who.server).first<string>('id')??crypto.randomUUID();
 for(let attempt=0;attempt<4;attempt++){
  const {code,hash}=await generate();
  const proposal=crypto.randomUUID();
  try{
   if(replacement)await reissue(db,actor,schedule,replacement.id,replacement.generation,hash,[
    guard(db,`EXISTS(SELECT 1 FROM guest_entries e JOIN customers c ON c.id=e.customer_id JOIN orders o ON o.id=e.fee_order_id
     WHERE e.id=? AND c.name_key=? AND c.server=? AND o.status='COMPLETED')`,[replacement.id,customerKey,who.server])
   ]);
   else await admit(db,actor,schedule,customer,hash,[
    materialize(db,actor,slot),
    db.prepare(`INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(name_key,server) DO NOTHING`).bind(customer,who.characterName,customerKey,who.server,now,now),
    guard(db,'EXISTS(SELECT 1 FROM customers WHERE id=? AND name_key=? AND server=?)',[customer,customerKey,who.server]),
    guard(db,'EXISTS(SELECT 1 FROM business_dates b WHERE b.id=? AND (b.ends_at>? OR EXISTS(SELECT 1 FROM guest_shifts WHERE schedule_id=b.id)))',[schedule,now])
   ],proposal);
  }catch(error){
   if(!(error instanceof ApiError&&error.code==='CONFLICT'))throw error;
   if(!replacement){
    const winner=await lookup(db,actor,schedule,who);
    if(winner.entry)return {...winner,code:null};
   }
   if(await db.prepare('SELECT 1 FROM guest_issued_codes WHERE digest=?').bind(hash).first())continue;
   throw error;
  }
  // Only this generation's winning response can disclose the secret.
  const result=await lookup(db,actor,schedule,who);
  const owns=result.entry&&result.entry.id===(replacement?.id??proposal)&&await db.prepare("SELECT 1 FROM guest_entries WHERE id=? AND code_hash=? AND generation=?")
    .bind(result.entry.id,hash,result.entry.generation).first();
  return {...result,code:owns?code:null};
 }
 throw new ApiError('CONFLICT');
}

export async function closingScenes(db:D1Database,actor:Actor){
 const rows=await db.prepare(`${operator}
 SELECT g.schedule_id AS id,b.business_date AS businessDate,b.starts_at AS startsAt,
  g.stopped_at IS NOT NULL AS stopped,
  (SELECT count(*) FROM guest_entries e WHERE e.schedule_id=g.schedule_id) AS seats,
  (SELECT count(*) FROM guest_submissions s JOIN guest_orders o ON o.submission_id=s.id
   WHERE s.schedule_id=g.schedule_id AND o.state='PENDING') AS waiting,
  (SELECT count(*) FROM guest_submissions s JOIN guest_orders o ON o.submission_id=s.id
   WHERE s.schedule_id=g.schedule_id AND o.state='ACCEPTED') AS unpaid
 FROM principal CROSS JOIN guest_shifts g JOIN business_dates b ON b.id=g.schedule_id
 WHERE ${desk} ORDER BY g.stopped_at IS NULL DESC,b.starts_at DESC`)
 .bind(...principal(actor)).all<{id:string;businessDate:string;startsAt:number;stopped:number;seats:number;waiting:number;unpaid:number}>();
 return rows.results.map(r=>({...r,stopped:!!r.stopped}));
}
