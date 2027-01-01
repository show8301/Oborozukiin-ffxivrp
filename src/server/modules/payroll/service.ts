import type { ChargeKind } from '../../../shared/pos';
import { materialize,resolveSchedule } from '../schedules/calendar';
import { scheduleGuard } from '../schedules/repository';
import { BASES,calculatePay,isPayrollManager,safeGil } from '../../../shared/payroll';
import type { PayRow,PayrollPreview,PayrollQuery } from '../../../shared/payroll';
import type { Actor } from '../../http/api';
import { ApiError } from '../../http/api';
import { audit,guardedWrite } from '../../db/writes';
import { guard } from '../pos/repository';
import { digest } from '../auth/password';
import { debts,entryDto,epoch,parseFrozen,settlement } from './repository';
import type { EntryRow,Frozen } from './repository';
const managementSQL="EXISTS(SELECT 1 FROM staff_profiles p JOIN users u ON u.staff_id=p.id JOIN user_roles r ON r.user_id=u.id AND r.role_code='STAFF' WHERE u.id=? AND p.employment_status='ACTIVE' AND p.position IN('OWNER','DEPUTY','MANAGER'))";
export async function access(db:D1Database,actor:Actor){
 if(!actor.staffId||!actor.roles.includes('STAFF'))throw new ApiError('FORBIDDEN');
 const p=await db.prepare("SELECT position FROM staff_profiles WHERE id=? AND employment_status='ACTIVE'").bind(actor.staffId).first<{position:string}>();if(!p)throw new ApiError('FORBIDDEN');return isPayrollManager(p.position);
}
async function manager(db:D1Database,actor:Actor){if(!await access(db,actor))throw new ApiError('FORBIDDEN');}
function event(db:D1Database,actor:Actor,scheduleId:string,action:string,detail:unknown){return db.prepare('INSERT INTO payroll_events VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),scheduleId,actor.id,action,JSON.stringify(detail),Date.now());}
async function replay(db:D1Database,actor:Actor,key:string,payload:string){const old=await db.prepare('SELECT actor_id,payload FROM payroll_operations WHERE id=?').bind(key).first<{actor_id:string;payload:string}>();if(!old)return false;if(old.actor_id!==actor.id||old.payload!==payload)throw new ApiError('CONFLICT');return true;}
async function commit(db:D1Database,actor:Actor,key:string,payload:string,revision:number,statements:D1PreparedStatement[]){
 await manager(db,actor);if(await replay(db,actor,key,payload))return;
 try{await guardedWrite(db,actor,'STAFF',Date.now(),[guard(db,managementSQL,[actor.id]),guard(db,'EXISTS(SELECT 1 FROM payroll_state WHERE id=1 AND revision=?)',[revision]),db.prepare('INSERT INTO payroll_operations VALUES(?,?,?,?)').bind(key,actor.id,payload,Date.now()),...statements,db.prepare('DELETE FROM media_conflict_guard')]);}catch(e){if(await replay(db,actor,key,payload))return;throw e;}
}
export async function preview(db:D1Database,scheduleId:string):Promise<PayrollPreview&{revision:number;scheduleVersion:number}>{
 const revision=await epoch(db);
 const results=await db.batch([
 db.prepare('SELECT id,business_date AS businessDate,starts_at AS startsAt,ends_at AS endsAt,status,version FROM business_dates WHERE id=?').bind(scheduleId),
 db.prepare('SELECT staff_json FROM payroll_attendance WHERE schedule_id=?').bind(scheduleId),
 db.prepare("SELECT id,nickname,position,employment_status AS employmentStatus FROM staff_profiles ORDER BY sort_order,id"),
 db.prepare('SELECT id,version,status,total,cart_json,charge_kind,minimum_charge FROM orders WHERE schedule_id=? ORDER BY id').bind(scheduleId),
 db.prepare(`SELECT stopped_at,
  EXISTS(SELECT 1 FROM guest_submissions s JOIN guest_orders o ON o.submission_id=s.id
   WHERE s.schedule_id=g.schedule_id AND o.state IN ('PENDING','ACCEPTED')) AS outstanding
  FROM guest_shifts g WHERE g.schedule_id=?`).bind(scheduleId),
 ]);
 const schedule=(results[0]!.results[0] as (PayrollPreview['schedule']&{version:number})|undefined)??await resolveSchedule(db,scheduleId);if(!schedule)throw new ApiError('NOT_FOUND');
 const staff=results[2]!.results as (PayrollPreview['staff'][number]&{employmentStatus:string})[],att=results[1]!.results[0] as {staff_json:string}|undefined,attendance=att?JSON.parse(att.staff_json) as string[]:[];
 const orders=(results[3]!.results as {id:string;version:number;status:string;total:number;cart_json:string;charge_kind:ChargeKind;minimum_charge:number}[]).map(o=>({id:o.id,version:o.version,status:o.status,total:o.total,lines:JSON.parse(o.cart_json) as {staffId:string|null;isAppointment:boolean;quantity:number;unitPrice:number}[],chargeKind:o.charge_kind,minimumCharge:o.minimum_charge}));
 const current=await settlement(db,scheduleId);if(current){const f=parseFrozen(current);return {...f,revision,scheduleVersion:schedule.version,token:await digest(JSON.stringify({revision,settlement:current.id})),settled:true};}
 let publicAmount=0n;const personal=new Map<string,bigint>();
 for(const o of orders.filter(o=>o.status==='COMPLETED')){publicAmount+=BigInt(o.minimumCharge);for(const l of o.lines){const amount=BigInt(l.quantity)*BigInt(l.unitPrice);if(l.isAppointment&&l.staffId)personal.set(l.staffId,(personal.get(l.staffId)??0n)+amount);else publicAmount+=amount;}}
 const openOrders=orders.filter(o=>o.status==='OPEN').length,unassignedStaff=[...personal.keys()].filter(id=>!attendance.includes(id)),pending=await debts(db);
 const rows:PayRow[]=attendance.map(id=>{const p=staff.find(p=>p.id===id);if(!p)throw new ApiError('CONFLICT');const calc=calculatePay(BASES[p.position],p.position==='PART_TIME'?60:70,publicAmount,personal.get(id)??0n,attendance.length);const debt=pending.filter(d=>d.staff_id===id&&d.starts_at<schedule.startsAt).reduce((n,d)=>n+BigInt(d.remaining),0n),deduction=safeGil(debt>BigInt(calc.gross)?BigInt(calc.gross):debt);return {...calc,staffId:id,nickname:p.nickname,position:p.position,deduction,net:calc.gross-deduction};});
 const shift=results[4]!.results[0] as {stopped_at:number|null;outstanding:number}|undefined;
 const blockers=[...(shift?.stopped_at===null?['尚未停止點餐']:[]),...(shift?.outstanding?['仍有待接或待收款訂單']:[]),...(schedule.status!=='CONFIRMED'?['場次尚未確認或已取消']:[]),...(openOrders?['仍有未結帳訂單']:[]),...(!att||!attendance.length?['尚未確認非空實際出席名單']:[]),...(unassignedStaff.length?['成交服務歸屬者未列實際出席，請先釐清']:[])];
 const token=await digest(JSON.stringify({revision,scheduleId,scheduleVersion:schedule.version,status:schedule.status}));return {revision,scheduleVersion:schedule.version,schedule,staff:staff.map(({id,nickname,position,employmentStatus})=>({id,nickname,position,employmentStatus})),attendance,attendanceConfirmed:!!att,orders,rows,blockers,openOrders,unassignedStaff,publicAmount:publicAmount.toString(),token,settled:false};
}
export async function confirmAttendance(db:D1Database,actor:Actor,scheduleId:string,key:string,token:string,ids:string[],requestId:string){
 await manager(db,actor);const payload=JSON.stringify({attendance:scheduleId,token,ids});if(await replay(db,actor,key,payload))return;
 const p=await preview(db,scheduleId);if(p.token!==token||p.settled||p.schedule.status!=='CONFIRMED')throw new ApiError('CONFLICT');
 const active=(await db.prepare("SELECT id FROM staff_profiles").all<{id:string}>()).results;
 if(!ids.length||ids.some(id=>!active.some(s=>s.id===id)))throw new ApiError('VALIDATION_FAILED','staffIds');
 await commit(db,actor,key,payload,p.revision,[materialize(db,actor,{...p.schedule,status:'CONFIRMED',version:p.scheduleVersion,responseDeadline:p.schedule.startsAt}),scheduleGuard(db,scheduleId,p.scheduleVersion||1,['CONFIRMED']),db.prepare('INSERT INTO payroll_attendance VALUES(?,?,?,?) ON CONFLICT(schedule_id) DO UPDATE SET staff_json=excluded.staff_json,confirmed_by=excluded.confirmed_by,confirmed_at=excluded.confirmed_at').bind(scheduleId,JSON.stringify(ids),actor.id,Date.now()),event(db,actor,scheduleId,'ATTENDANCE_CONFIRMED',{previous:p.attendance,staffIds:ids}),audit(db,actor.id,'PAYROLL_ATTENDANCE',scheduleId,Date.now(),requestId)]);
}
export async function settle(db:D1Database,actor:Actor,scheduleId:string,key:string,token:string,requestId:string){
 await manager(db,actor);const payload=JSON.stringify({settle:scheduleId,token});if(await replay(db,actor,key,payload))return;
 const p=await preview(db,scheduleId);if(p.settled||p.token!==token||p.blockers.length)throw new ApiError('CONFLICT');
 const id=crypto.randomUUID(),pending=await debts(db),f:Frozen={...p,formula:'ATTENDANCE_V1'};if(new TextEncoder().encode(JSON.stringify(f)).length>1_000_000)throw new ApiError('PAYLOAD_TOO_LARGE','settlementSnapshot');const statements=[scheduleGuard(db,scheduleId,p.scheduleVersion,['CONFIRMED']),db.prepare('INSERT INTO payroll_settlements VALUES(?,?,?,?,?,?,?)').bind(id,scheduleId,p.schedule.businessDate,p.schedule.startsAt,JSON.stringify(f),actor.id,Date.now())];
 const offsets:{debtId:string;staffId:string;amount:number}[]=[];
 statements.push(db.prepare(`INSERT INTO payroll_entries SELECT ?,json_extract(value,'$.staffId'),json_extract(value,'$.nickname'),json_extract(value,'$.gross'),json_extract(value,'$.deduction'),json_extract(value,'$.net'),value FROM json_each(?)`).bind(id,JSON.stringify(p.rows)));
 for(const r of p.rows){let remaining=r.deduction;for(const d of pending.filter(d=>d.staff_id===r.staffId&&d.starts_at<p.schedule.startsAt&&d.remaining>0)){const amount=Math.min(remaining,d.remaining);if(amount)offsets.push({debtId:d.id,staffId:r.staffId,amount});remaining-=amount;if(!remaining)break;}}
 statements.push(db.prepare(`INSERT INTO payroll_offsets SELECT json_extract(value,'$.debtId'),?,json_extract(value,'$.staffId'),json_extract(value,'$.amount') FROM json_each(?)`).bind(id,JSON.stringify(offsets)));

 statements.push(event(db,actor,scheduleId,'SETTLED',{settlementId:id}),audit(db,actor.id,'PAYROLL_SETTLED',id,Date.now(),requestId));await commit(db,actor,key,payload,p.revision,statements);
}
export async function pay(db:D1Database,actor:Actor,settlementId:string,staffId:string,key:string,requestId:string){
 await manager(db,actor);const payload=JSON.stringify({pay:settlementId,staffId});if(await replay(db,actor,key,payload))return;
 const revision=await epoch(db),r=await db.prepare('SELECT e.net,s.schedule_id FROM payroll_entries e JOIN payroll_settlements s ON s.id=e.settlement_id WHERE e.settlement_id=? AND e.staff_id=?').bind(settlementId,staffId).first<{net:number;schedule_id:string}>();if(!r)throw new ApiError('NOT_FOUND');
 await commit(db,actor,key,payload,revision,[db.prepare('INSERT INTO payroll_payments VALUES(?,?,?,?,?)').bind(settlementId,staffId,r.net,actor.id,Date.now()),event(db,actor,r.schedule_id,'PAID',{settlementId,staffId,amount:r.net}),audit(db,actor.id,'PAYROLL_PAID',settlementId,Date.now(),requestId)]);
}
export async function query(db:D1Database,actor:Actor,period:string):Promise<PayrollQuery>{
 const management=await access(db,actor),start=period.length===7?period+'-01':period,endDate=new Date(start+'T00:00:00Z');if(period.length===7)endDate.setUTCMonth(endDate.getUTCMonth()+1);else endDate.setUTCDate(endDate.getUTCDate()+1);const end=endDate.toISOString().slice(0,10);const rs=await db.prepare(`SELECT e.*,s.business_date,s.schedule_id,p.amount,p.paid_at FROM payroll_entries e JOIN payroll_settlements s ON s.id=e.settlement_id LEFT JOIN payroll_payments p ON p.settlement_id=e.settlement_id AND p.staff_id=e.staff_id WHERE s.business_date>=? AND s.business_date<? AND (?=1 OR e.staff_id=?) ORDER BY s.starts_at,s.id,e.staff_id`).bind(start,end,Number(management),actor.staffId).all<EntryRow>();
 const entries=rs.results.map(entryDto),sum=(f:(r:typeof entries[number])=>number)=>entries.reduce((n,r)=>n+BigInt(f(r)),0n),earned=sum(r=>r.gross),deducted=sum(r=>r.deduction),payable=sum(r=>r.net),paid=sum(r=>r.paid);
 return {manager:management,entries,earned:earned.toString(),deducted:deducted.toString(),payable:payable.toString(),paid:paid.toString(),unpaid:(payable-paid).toString(),complete:entries.length>0&&entries.every(r=>r.paidAt!==null),debts:(await debts(db,management?null:actor.staffId)).map(d=>({id:d.id,staffId:d.staff_id,nickname:d.nickname,orderId:d.order_id,amount:d.amount,remaining:d.remaining}))};
}
// Called inside the existing ADMIN void transaction. Original snapshots and payments never change.
export async function voidAdjustments(db:D1Database,orderId:string,scheduleId:string){
 const revision=await epoch(db),s=await settlement(db,scheduleId);if(!s)return [guard(db,'EXISTS(SELECT 1 FROM payroll_state WHERE revision=? AND id=1)',[revision])];
 const f=parseFrozen(s),voided=new Set((await db.prepare("SELECT id FROM orders WHERE schedule_id=? AND status='VOIDED'").bind(scheduleId).all<{id:string}>()).results.map(o=>o.id));voided.add(orderId);
 const prior=(await db.prepare('SELECT staff_id,amount FROM payroll_debts WHERE settlement_id=?').bind(s.id).all<{staff_id:string;amount:number}>()).results;
 let publicAmount=0n;const personal=new Map<string,bigint>();
 for(const o of f.orders.filter(o=>o.status==='COMPLETED'&&!voided.has(o.id))){publicAmount+=BigInt(o.minimumCharge);for(const raw of o.lines){const l=raw as {quantity:number;unitPrice:number;isAppointment:boolean;staffId:string|null},a=BigInt(l.quantity)*BigInt(l.unitPrice);if(l.isAppointment&&l.staffId)personal.set(l.staffId,(personal.get(l.staffId)??0n)+a);else publicAmount+=a;}}
 const statements=[guard(db,'EXISTS(SELECT 1 FROM payroll_state WHERE id=1 AND revision=?)',[revision])];
 const records=f.rows.map(r=>{const c=calculatePay(r.base,r.percent,publicAmount,personal.get(r.staffId)??0n,f.rows.length),previous=prior.filter(d=>d.staff_id===r.staffId).reduce((n,d)=>n+BigInt(d.amount),0n),delta=safeGil(BigInt(r.gross)-BigInt(c.gross)-previous);return {id:crypto.randomUUID(),staffId:r.staffId,amount:delta,calculation:{originalGross:r.gross,prior:previous.toString(),recalculated:c}};});
 statements.push(db.prepare(`INSERT INTO payroll_debts SELECT json_extract(value,'$.id'),?,json_extract(value,'$.staffId'),?,json_extract(value,'$.amount'),json_extract(value,'$.calculation'),? FROM json_each(?)`).bind(s.id,orderId,Date.now(),JSON.stringify(records)));

 return statements;
}
