import { defaultPosSchedules,materialize,resolveSchedule } from '../schedules/calendar';
import { voidAdjustments } from '../payroll/service';
import { canProvide } from '../../../shared/services';
import type { PersonalService, ExtraService } from '../../../shared/services';
import type { Actor } from '../../http/api';
import { ApiError } from '../../http/api';
import { audit,guardedWrite } from '../../db/writes';
import { managedMenu } from '../menu/service';
import { digest } from '../auth/password';
import type { CheckoutCheck, Customer, LineInput, Order, OrderLine, PosCatalog, OrderList, OrderSummary } from '../../../shared/pos';
import { canCheckout,SEAT_FEE,lineKey,safeTotal } from '../../../shared/pos';
import { customerColumns,customerDto,guard,orderDto,orderGuard,readOrder } from './repository';
import type { OrderRow } from './repository';
type ServiceCatalog=PosCatalog&{serviceVersions:{id:string;version:number}[]};
export function schedulePriority(now:number){
  type Slot=PosCatalog['schedules'][number];
  const active=(s:Slot)=>Number(s.startsAt<=now&&now<s.endsAt);
  return (a:Slot,b:Slot)=>active(b)-active(a)||Math.abs(a.startsAt-now)-Math.abs(b.startsAt-now)||a.startsAt-b.startsAt||a.id.localeCompare(b.id);
}
export async function catalog(db:D1Database,includeSchedules=true):Promise<ServiceCatalog>{
  const [menu,results]=await Promise.all([managedMenu(db),db.batch([
    db.prepare("SELECT id,nickname,position,version,rp_levels_json,offerings_json FROM staff_profiles WHERE employment_status='ACTIVE' ORDER BY sort_order,id"),
    db.prepare("SELECT id,staff_id AS staffId,name,price,version,unit_label AS unitLabel FROM personal_services WHERE deleted_at IS NULL ORDER BY staff_id,sort_order,id"),
    ...(includeSchedules?[db.prepare("SELECT id,business_date AS businessDate,starts_at AS startsAt,ends_at AS endsAt  ,status,EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=business_dates.id) AS payroll_closed FROM business_dates WHERE status='CONFIRMED' OR EXISTS(SELECT 1 FROM orders WHERE schedule_id=business_dates.id) ORDER BY starts_at DESC,id")]:[]),
  ])]);
  const virtual=includeSchedules?await defaultPosSchedules(db):[];
  const rows=[...(results[2]?.results??[]),...virtual.map(s=>({...s,payroll_closed:0}))] as (PosCatalog['schedules'][number]&{status:string;payroll_closed:number})[],orderSchedules=rows.map(({id,businessDate,startsAt,endsAt})=>({id,businessDate,startsAt,endsAt})),schedules=orderSchedules.filter((_,i)=>rows[i]!.status==='CONFIRMED'&&!rows[i]!.payroll_closed),now=Date.now();
  const services=results[1]!.results as (PersonalService&{staffId:string;version:number})[];
  const staff=(results[0]!.results as {id:string;nickname:string;position:string;version:number;rp_levels_json:string;offerings_json:string}[]).map(r=>({id:r.id,nickname:r.nickname,position:r.position,version:r.version,rpLevels:JSON.parse(r.rp_levels_json) as string[],offerings:JSON.parse(r.offerings_json) as ExtraService[],personalServices:services.filter(s=>s.staffId===r.id).map(({id,name,price,unitLabel,version})=>({id,name,price,unitLabel,version}))}));
  const serviceCategoryId=menu.categories.find(c=>c.id==='00000000-0000-4000-8000-000000000001')?.id??menu.items.find(i=>i.serviceCode?.startsWith('RP_'))?.categoryId??menu.items.find(i=>i.isAppointment)?.categoryId??null;
  orderSchedules.sort(schedulePriority(now));
  schedules.sort(schedulePriority(now));
  return {...menu,serviceCategoryId,serviceVersions:services.map(({id,version})=>({id,version})),orderSchedules,staff,schedules,currentScheduleId:schedules.find(s=>s.startsAt<=now&&now<s.endsAt)?.id??null};
}
export async function customers(db:D1Database,search:string){return (await db.prepare(`SELECT ${customerColumns} FROM customers WHERE instr(character_name,?)>0 ORDER BY character_name,server LIMIT 50`).bind(search).all<Customer>()).results.map(customerDto);}
export async function openOrders(db:D1Database,offset=0){return (await db.prepare("SELECT * FROM orders WHERE status='OPEN' ORDER BY created_at,id LIMIT 100 OFFSET ?").bind(offset).all<OrderRow>()).results.map(orderDto);}
async function replay(db:D1Database,actor:Actor,key:string,payload:string){const r=await db.prepare('SELECT actor_id,payload,result_id FROM pos_operations WHERE id=?').bind(key).first<{actor_id:string;payload:string;result_id:string}>();if(!r)return null;if(r.actor_id!==actor.id||r.payload!==payload)throw new ApiError('CONFLICT');return r.result_id;}
export async function commit(db:D1Database,actor:Actor,key:string,payload:string,resultId:string,statements:D1PreparedStatement[],admin=false){
  if(await replay(db,actor,key,payload))return;
  const now=Date.now();
  try{await guardedWrite(db,actor,admin?'ADMIN':null,now,[
    guard(db,"EXISTS(SELECT 1 FROM user_roles WHERE user_id=? AND role_code IN('ADMIN','POS_OPERATOR'))",[actor.id]),
    db.prepare('INSERT INTO pos_operations VALUES(?,?,?,?,?)').bind(key,actor.id,payload,resultId,now),
    ...statements,db.prepare('DELETE FROM media_conflict_guard'),
  ]);}catch(e){if(await replay(db,actor,key,payload))return;throw e;}
}
export async function createCustomer(db:D1Database,actor:Actor,key:string,id:string,characterName:string,server:string,requestId:string){
  const payload=JSON.stringify({customer:{id,characterName,server}});if(await replay(db,actor,key,payload))return id;
  await commit(db,actor,key,payload,id,[db.prepare('INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,?,?,?,?,?)').bind(id,characterName,characterName.normalize('NFKC').toLocaleLowerCase('en-US'),server,Date.now(),Date.now()),audit(db,actor.id,'CUSTOMER_CREATED',id,Date.now(),requestId)]);return id;
}
export async function createOrder(db:D1Database,actor:Actor,key:string,id:string,customerId:string,scheduleId:string,requestId:string){
  const payload=JSON.stringify({open:{id,customerId,scheduleId}});if(await replay(db,actor,key,payload))return;
  const customer=await db.prepare(`SELECT ${customerColumns} FROM customers WHERE id=?`).bind(customerId).first<Customer>();
  const schedule=await resolveSchedule(db,scheduleId);if(!customer||!schedule)throw new ApiError('NOT_FOUND');
  const now=Date.now(),current=(await defaultPosSchedules(db)).find(s=>s.startsAt<=now&&s.endsAt>now);
  await commit(db,actor,key,payload,id,[
    ...(current?[materialize(db,actor,current)]:[]),
    materialize(db,actor,schedule),
    guard(db,"EXISTS(SELECT 1 FROM customers WHERE id=? AND version=?)",[customer.id,customer.version]),
    guard(db,"EXISTS(SELECT 1 FROM business_dates WHERE id=? AND status='CONFIRMED') AND NOT EXISTS(SELECT 1 FROM business_dates WHERE status='CONFIRMED' AND starts_at<=? AND ends_at>? AND id<>? AND NOT EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=business_dates.id))",[scheduleId,now,now,scheduleId]),
    db.prepare('INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,charge_kind,created_by,created_at,updated_at) VALUES(?,?,?,?,?,\'SEAT\',?,?,?)').bind(id,customerId,scheduleId,JSON.stringify({businessDate:schedule.businessDate,startsAt:schedule.startsAt,endsAt:schedule.endsAt}),JSON.stringify({characterName:customer.characterName,server:customer.server}),actor.id,now,now),
    event(db,actor,id,'OPENED',{customerId,scheduleId,chargeKind:'SEAT',minimumCharge:0},requestId),
  ]);
}
function event(db:D1Database,actor:Actor,id:string,action:string,detail:unknown,requestId:string){return db.prepare('INSERT INTO order_events VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),id,actor.id,action,JSON.stringify({requestId,detail}),Date.now());}
function total(lines:OrderLine[]){try{return safeTotal(lines);}catch{throw new ApiError('VALIDATION_FAILED','total');}}
function sourceVersions(c:ServiceCatalog,lines:LineInput[]){
 return {menu:[...new Set(lines.flatMap(l=>l.menuItemId?[l.menuItemId]:[]))].sort().map(id=>({id,version:c.items.find(i=>i.id===id)?.version??null})),
 personal:[...new Set(lines.flatMap(l=>l.personalServiceId?[l.personalServiceId]:[]))].sort().map(id=>({id,version:c.serviceVersions.find(s=>s.id===id)?.version??null})),
 staff:[...new Set(lines.flatMap(l=>l.staffId?[l.staffId]:[]))].sort().map(id=>({id,version:c.staff.find(s=>s.id===id)?.version??null}))};
}
export function appointmentSources(db:D1Database,id:string){
 return db.prepare(`INSERT INTO appointment_sources SELECT ?,CASE WHEN json_extract(value,'$.personalServiceId') IS NULL THEN 'MENU' ELSE 'PERSONAL' END,COALESCE(json_extract(value,'$.personalServiceId'),json_extract(value,'$.menuItemId')),json_extract(value,'$.menuItemId'),json_extract(value,'$.personalServiceId'),json_extract(value,'$.staffId'),json_extract(value,'$.quantity'),NULL,COALESCE(json_extract(value,'$.unitLabel'),''),json_extract(value,'$.quantity')*json_extract(value,'$.unitPrice'),value FROM json_each((SELECT cart_json FROM orders WHERE id=?)) WHERE json_extract(value,'$.isAppointment')=1`).bind(id,id);
}
export function sourceGuards(db:D1Database,c:ServiceCatalog,lines:LineInput[]){
 const versions=sourceVersions(c,lines);
 return (['menu','staff','personal'] as const).map(type=>guard(db,`NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN ${type==='menu'?'menu_items':type==='staff'?'staff_profiles':'personal_services'} m ON m.id=json_extract(e.value,'$.id') ${type==='staff'?"AND m.employment_status='ACTIVE'":type==='personal'?'AND m.deleted_at IS NULL':''} WHERE (json_extract(e.value,'$.version') IS NULL AND m.id IS NOT NULL) OR (json_extract(e.value,'$.version') IS NOT NULL AND (m.id IS NULL OR m.version<>json_extract(e.value,'$.version'))))`,[JSON.stringify(versions[type])]));
}
function currentLine(c:ServiceCatalog,l:LineInput):OrderLine|null{
 const staff=c.staff.find(s=>s.id===l.staffId);
 if(l.personalServiceId){
  const p=staff?.personalServices?.find(p=>p.id===l.personalServiceId);
  return p&&!l.menuItemId?{...l,name:p.name,unitPrice:p.price,unitLabel:p.unitLabel,isAppointment:true,unitMinutes:null,staffName:staff!.nickname}:null;
 }
 const item=c.items.find(i=>i.id===l.menuItemId);
 if(!item?.isActive || item.isAppointment!==!!l.staffId || item.isAppointment&&(!staff||!canProvide(item.serviceCode,staff.rpLevels??[],staff.offerings??[])))return null;
 return {...l,name:item.name,unitPrice:item.price,unitLabel:item.unitLabel,isAppointment:item.isAppointment,unitMinutes:null,staffName:staff?.nickname??null};
}
export function cartLines(c:ServiceCatalog,inputs:LineInput[],previousLines:OrderLine[]=[]){
 const merged=new Map<string,LineInput>();
 for(const l of inputs){const k=lineKey(l),q=(merged.get(k)?.quantity??0)+l.quantity;if(!Number.isSafeInteger(q)||q<1)throw new ApiError('VALIDATION_FAILED','quantity');merged.set(k,{...l,quantity:q});}
 const lines=[...merged.values()].map(l=>{
  const current=currentLine(c,l),previous=previousLines.find(old=>lineKey(old)===lineKey(l));
  if(!current&&(!previous||l.quantity>previous.quantity))throw new ApiError(previous||c.items.some(i=>i.id===l.menuItemId&&!i.isActive)?'CONFLICT':'VALIDATION_FAILED','service');
  return previous?{...previous,quantity:l.quantity}:current!;
 });total(lines);return lines;
}
export async function saveCart(db:D1Database,actor:Actor,id:string,key:string,version:number,inputs:LineInput[],note:string,requestId:string,minimumCharge?:number,seatFee?:boolean){
  const payload=JSON.stringify({cart:{id,version,inputs,note,minimumCharge,seatFee}});if(await replay(db,actor,key,payload))return;
  const order=await needOrder(db,id),c=await catalog(db,false),lines=cartLines(c,inputs,order.lines),charge=resolveCharge(order,minimumCharge,seatFee);const amount=totalWithCharge(lines,charge);
  await commit(db,actor,key,payload,id,[orderGuard(db,id,version),...sourceGuards(db,c,lines),
    // A staff member may depart between catalog read and transaction; new attribution must still exist and be active.
    guard(db,`NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN staff_profiles p ON p.id=e.value WHERE p.id IS NULL OR p.employment_status<>'ACTIVE')`,[JSON.stringify(lines.filter(l=>l.staffId&&!order.lines.some(old=>lineKey(old)===lineKey(l))).map(l=>l.staffId))]),
    db.prepare('UPDATE orders SET cart_json=?,note=?,total=?,minimum_charge=?,charge_kind=\'SEAT\',version=version+1,updated_at=? WHERE id=?').bind(JSON.stringify(lines),note,amount,charge,Date.now(),id),event(db,actor,id,'CART_UPDATED',{lines,note,minimumCharge:charge,chargeKind:'SEAT',...(order.chargeKind==='MINIMUM'?{previous:{chargeKind:order.chargeKind,minimumCharge:order.minimumCharge}}:{})},requestId)]);
}
export async function needOrder(db:D1Database,id:string){const o=await readOrder(db,id);if(!o)throw new ApiError('NOT_FOUND');
  if(o.status==='COMPLETED'||o.status==='VOIDED'){
    o.voidRequests=(await db.prepare(requestRows+` WHERE r.order_id=? AND r.action='VOID_REQUEST' ORDER BY r.occurred_at DESC,r.id`)
      .bind(id).all<import('../../../shared/pos').VoidRequest>()).results;
  }
  return o;}
async function checkWithCatalog(db:D1Database,id:string){
 const order=await needOrder(db,id),c=await catalog(db,false),changes:CheckoutCheck['changes']=[],updatedLines:OrderLine[]=[];
 for(const line of order.lines){const latest=currentLine(c,line);
  if(!latest||latest.unitPrice!==line.unitPrice||latest.name!==line.name||latest.unitLabel!==line.unitLabel||latest.staffName!==line.staffName)
   changes.push({menuItemId:line.menuItemId,personalServiceId:line.personalServiceId??null,name:line.name,oldPrice:line.unitPrice,newPrice:latest?.unitPrice??null,reason:latest?'名稱／價格／單位或店員名稱已變更':'服務已取消提供、下架或刪除，將移除'});
  if(latest)updatedLines.push(latest);
 }
 const token=await digest(JSON.stringify(sourceVersions(c,order.lines)));
 const check:CheckoutCheck={order,changes,updatedLines,updatedTotal:totalWithCharge(updatedLines,order.minimumCharge??0),token};return {check,c};
}
export async function checkoutCheck(db:D1Database,id:string):Promise<CheckoutCheck>{return (await checkWithCatalog(db,id)).check;}
// Immutable event pairs. The request event ID is also the operation ID.
const requestRows=`SELECT r.id,r.occurred_at AS requestedAt,json_extract(r.detail_json,'$.detail.reason') AS reason,
  v.occurred_at AS reviewedAt,json_extract(v.detail_json,'$.detail.decision') AS decision,
  json_extract(v.detail_json,'$.detail.reason') AS reviewReason
  FROM order_events r LEFT JOIN order_events v ON v.order_id=r.order_id AND v.action='VOID_REVIEW'
  AND json_extract(v.detail_json,'$.detail.application')=r.id`;
export function pendingApplication(source:'?'|'o.receipt_id'){
 return `FROM order_events r WHERE r.order_id=${source} AND r.action='VOID_REQUEST'
  AND NOT EXISTS(SELECT 1 FROM order_events v WHERE v.order_id=r.order_id AND v.action='VOID_REVIEW'
    AND json_extract(v.detail_json,'$.detail.application')=r.id)`;
}
const pendingSql='SELECT 1 '+pendingApplication('?');

export async function pendingVoids(db:D1Database){
  return (await db.prepare(`SELECT o.id,o.version,o.total,o.schedule_id AS scheduleId,
    json_extract(o.schedule_json,'$.businessDate') AS businessDate,
    json_extract(o.customer_json,'$.characterName') AS customer,r.occurred_at AS requestedAt,
    u.username AS applicant,json_extract(r.detail_json,'$.detail.reason') AS reason
    FROM order_events r JOIN orders o ON o.id=r.order_id JOIN users u ON u.id=r.actor_id
    WHERE r.action='VOID_REQUEST' AND o.status='COMPLETED' AND NOT EXISTS(
      SELECT 1 FROM order_events v WHERE v.order_id=r.order_id AND v.action='VOID_REVIEW'
      AND json_extract(v.detail_json,'$.detail.application')=r.id)
    ORDER BY r.occurred_at,r.id`).all()).results;
}

type Review={application:string;decision:'APPROVED'|'REJECTED';reason:string};
export async function requestVoid(db:D1Database,actor:Actor,id:string,key:string,version:number,reason:string,requestId:string){
  if(actor.roles.includes('ADMIN')||!actor.roles.includes('POS_OPERATOR'))throw new ApiError('FORBIDDEN');
  const now=Date.now();
  await commit(db,actor,key,JSON.stringify({id,version,reason,action:'requestVoid'}),id,[
    guard(db,"NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=? AND role_code='ADMIN')",[actor.id]),
    ...voidRequestStatements(db,actor,id,key,version,reason,requestId,now),
  ]);
}

export function voidRequestStatements(db:D1Database,actor:Actor,id:string,key:string,version:number,reason:string,requestId:string,now:number){
  return [
    orderGuard(db,id,version,'COMPLETED'),
    guard(db,'NOT EXISTS('+pendingSql+')',[id]),
    db.prepare("INSERT INTO order_events VALUES(?,?,?,'VOID_REQUEST',?,?)").bind(key,id,actor.id,JSON.stringify({requestId,detail:{reason}}),now),
    db.prepare('UPDATE orders SET version=version+1 WHERE id=?').bind(id),
    audit(db,actor.id,'ORDER_VOID_REQUEST',id,now,requestId),
  ];
}

export async function finalize(db:D1Database,actor:Actor,id:string,key:string,version:number,action:'sync'|'complete'|'cancel'|'void',expectedTotal:number|null,token:string|null,reason:string,requestId:string,review?:Review){
  const payload=JSON.stringify({id,version,action,expectedTotal,token,reason,review});if(await replay(db,actor,key,payload))return;
  const order=await needOrder(db,id),now=Date.now(),statements=[orderGuard(db,id,version,action==='void'?'COMPLETED':'OPEN')];
  if(action==='sync'||action==='complete'){
    const {check:c,c:catalogue}=await checkWithCatalog(db,id);
    if(c.order.version!==order.version||token!==c.token)throw new ApiError('CONFLICT','menu');
    statements.push(...sourceGuards(db,catalogue,order.lines));
    if(order.chargeKind==='MINIMUM')throw new ApiError('CONFLICT','seatFee');
    if(action==='sync')statements.push(db.prepare('UPDATE orders SET cart_json=?,total=?,version=version+1,updated_at=? WHERE id=?').bind(JSON.stringify(c.updatedLines),c.updatedTotal,now,id));
    else{
      if(c.changes.length||!canCheckout(order)||c.updatedTotal!==order.total||expectedTotal!==order.total)throw new ApiError('CONFLICT','checkout');
      const customer=await db.prepare(`SELECT ${customerColumns} FROM customers WHERE id=?`).bind(order.customerId).first<Customer>();if(!customer)throw new ApiError('CONFLICT');
      statements.push(guard(db,'EXISTS(SELECT 1 FROM customers WHERE id=? AND version=?)',[customer.id,customer.version]));
      statements.push(db.prepare("UPDATE orders SET status='COMPLETED',customer_json=?,completed_by=?,completed_at=?,version=version+1,updated_at=? WHERE id=?").bind(JSON.stringify({characterName:customer.characterName,server:customer.server}),actor.id,now,now,id));
      statements.push(appointmentSources(db,id));

    }
  }else if(action==='cancel')statements.push(db.prepare("UPDATE orders SET status='CANCELLED',cancelled_by=?,cancelled_at=?,version=version+1,updated_at=? WHERE id=?").bind(actor.id,now,now,id));
  else {
    if(review){
      statements.push(guard(db,`EXISTS(${pendingSql} AND r.id=? AND json_extract(r.detail_json,'$.detail.reason')=?)`,[id,review.application,reason]),
        event(db,actor,id,'VOID_REVIEW',review,requestId));
      if(review.decision==='REJECTED'){
        statements.push(db.prepare('UPDATE orders SET version=version+1 WHERE id=?').bind(id),
          audit(db,actor.id,'ORDER_VOID_REJECT',id,now,requestId));
        return commit(db,actor,key,payload,id,statements,true);
      }
    }else statements.push(guard(db,'NOT EXISTS('+pendingSql+')',[id]));
    statements.push(...await voidAdjustments(db,id,order.scheduleId));statements.push(db.prepare("UPDATE orders SET status='VOIDED',voided_by=?,voided_at=?,void_reason=?,version=version+1,updated_at=? WHERE id=?").bind(actor.id,now,reason,now,id));}
  if(action==='complete'||action==='void')statements.push(db.prepare('UPDATE ranking_state SET revision=revision+1 WHERE id=1'));
  statements.push(event(db,actor,id,action.toUpperCase(),{reason,previous:order},requestId),audit(db,actor.id,'ORDER_'+action.toUpperCase(),id,now,requestId));
  await commit(db,actor,key,payload,id,statements,action==='void');
}

// Single transaction resolves customer identity and creates the complete draft, never an empty partial order.
export async function createDraft(db:D1Database,actor:Actor,key:string,id:string,characterName:string,server:string,scheduleId:string,inputs:LineInput[],note:string,requestId:string,minimumCharge?:number,seatFee?:boolean){
 const payload=JSON.stringify({draft:{id,characterName,server,scheduleId,inputs,note,minimumCharge:minimumCharge??0,seatFee}});if(await replay(db,actor,key,payload))return;
 const c=await catalog(db),schedule=c.schedules.find(s=>s.id===scheduleId);if(!schedule)throw new ApiError('CONFLICT','scheduleId');
 const charge=resolveCharge(undefined,minimumCharge,seatFee);
 const lines=cartLines(c,inputs),amount=totalWithCharge(lines,charge),now=Date.now(),nameKey=characterName.normalize('NFKC').toLocaleLowerCase('en-US'),candidate=crypto.randomUUID();
 const current=c.schedules.find(s=>s.id===c.currentScheduleId);
 await commit(db,actor,key,payload,id,[
  ...(current?[materialize(db,actor,{...current,status:'CONFIRMED',version:0,responseDeadline:current.startsAt})]:[]),
  materialize(db,actor,{...schedule,status:'CONFIRMED',version:0,responseDeadline:schedule.startsAt}),
  guard(db,"EXISTS(SELECT 1 FROM business_dates WHERE id=? AND status='CONFIRMED') AND NOT EXISTS(SELECT 1 FROM business_dates WHERE status='CONFIRMED' AND starts_at<=? AND ends_at>? AND id<>? AND NOT EXISTS(SELECT 1 FROM payroll_settlements WHERE schedule_id=business_dates.id))",[scheduleId,now,now,scheduleId]),
  ...sourceGuards(db,c,lines),
  guard(db,`NOT EXISTS(SELECT 1 FROM json_each(?) e LEFT JOIN staff_profiles p ON p.id=e.value WHERE p.id IS NULL OR p.employment_status<>'ACTIVE')`,[JSON.stringify(lines.filter(l=>l.staffId).map(l=>l.staffId))]),
  db.prepare('INSERT INTO customers(id,character_name,name_key,server,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(name_key,server) DO NOTHING').bind(candidate,characterName,nameKey,server,now,now),
  db.prepare("INSERT INTO orders(id,customer_id,schedule_id,schedule_json,customer_json,cart_json,note,total,minimum_charge,charge_kind,created_by,created_at,updated_at) SELECT ?,id,?,?,json_object('characterName',character_name,'server',server),?,?,?,?,'SEAT',?,?,? FROM customers WHERE name_key=? AND server=?").bind(id,scheduleId,JSON.stringify(schedule),JSON.stringify(lines),note,amount,charge,actor.id,now,now,nameKey,server),
  event(db,actor,id,'OPENED',{scheduleId,lines,note,minimumCharge:charge,chargeKind:'SEAT'},requestId),audit(db,actor.id,'ORDER_CREATED',id,now,requestId),
 ]);
}
export async function listOrders(db:D1Database,scheduleId:string,search:string,otherOpen:boolean,offset:number,admin=false):Promise<OrderList>{
 const where=otherOpen?"status='OPEN' AND schedule_id<>?":"schedule_id=?";
 const rows=await db.prepare(`SELECT id,customer_json,schedule_id,schedule_json,status,total FROM orders WHERE ${where} ${admin?'':"AND NOT EXISTS(SELECT 1 FROM order_events p WHERE p.order_id=orders.id AND p.action='GUEST_PAYMENT')"} AND instr(json_extract(customer_json,'$.characterName'),?)>0 ORDER BY created_at DESC,id DESC LIMIT 101 OFFSET ?`).bind(scheduleId,search,offset).all<{id:string;customer_json:string;schedule_id:string;schedule_json:string;status:OrderSummary['status'];total:number}>();
 return {orders:rows.results.slice(0,100).map(r=>({id:r.id,customer:JSON.parse(r.customer_json) as OrderSummary['customer'],scheduleId:r.schedule_id,schedule:JSON.parse(r.schedule_json) as OrderSummary['schedule'],status:r.status,total:r.total})),hasMore:rows.results.length>100};
}

function resolveCharge(order:Order|undefined,minimumCharge?:number,seatFee?:boolean){
  if(order?.chargeKind==='MINIMUM' && seatFee===undefined)
    throw new ApiError('VALIDATION_FAILED','seatFee');
  if(minimumCharge!==undefined && (minimumCharge!==0 || seatFee!==undefined || order?.minimumCharge))
    throw new ApiError('VALIDATION_FAILED','minimumCharge');
  if(seatFee===undefined)return order?.minimumCharge??0;
  return seatFee?SEAT_FEE:0;
}
function totalWithCharge(lines:OrderLine[],charge:number){const amount=total(lines)+charge;if(!Number.isSafeInteger(charge)||charge<0||!Number.isSafeInteger(amount))throw new ApiError('VALIDATION_FAILED','minimumCharge');return amount;}
