import { ApiError,type Actor } from '../../http/api';
import { catalog } from '../pos/service';
import { sessions } from './desk';
import { active, guest, operator, shiftAction, willing } from './access';
import { canProvide } from '../../../shared/services';
import type { DutySlot,GuestProduct,OrderingMenu } from '../../../shared/guest-order';
import { submit,type Submission } from './submission';

export async function dutyOptions(db:D1Database,actor:Actor):Promise<DutySlot[]>{
 const slots=await sessions(db);
 if(!slots.length)return [];
 const rows=await db.prepare(`${operator}
  SELECT g.schedule_id AS id,p.is_public AS published,d.version,d.accepting,
   EXISTS(SELECT 1 FROM guest_orders o WHERE o.provider_id=staff AND o.state IN ('PENDING','ACCEPTED')) AS busy,
   ${willing} AS willing
  FROM principal CROSS JOIN (SELECT value AS schedule_id FROM json_each(?)) g
  JOIN staff_profiles p ON p.id=staff LEFT JOIN guest_duties d ON d.staff_id=staff AND d.schedule_id=g.schedule_id
  WHERE member`).bind(actor.tokenHash,actor.id,Date.now(),actor.credentialVersion,JSON.stringify(slots.map(s=>s.id)))
  .all<{id:string;published:number;version:number|null;accepting:number|null;busy:number;willing:number}>();
 const byId=new Map(rows.results.map(row=>[row.id,row]));
 return slots.flatMap(slot=>{
  const row=byId.get(slot.id);
  return row?[{...slot,willing:!!row.willing,started:!!row.version,accepting:!!row.accepting,
   available:!!row.published,busy:!!row.busy,version:row.version??0}]:[];
 });
}

export async function changeDuty(db:D1Database,actor:Actor,id:string,action:'START'|'RESUME'|'PAUSE',version:number){
 if(!actor.staffId||!actor.roles.includes('STAFF'))throw new ApiError('FORBIDDEN');
 if(action==='START'&&!((await sessions(db)).some(s=>s.id===id)))throw new ApiError('CONFLICT');
 await shiftAction(db,actor,id,action,version);
}

export async function guestMenu(db:D1Database,hash:string,schedule:string,entry:string):Promise<OrderingMenu>{
 const members=await db.prepare(`SELECT target.id,c.character_name AS characterName,c.server FROM ${guest}
  JOIN customers c ON c.id=target.customer_id
  WHERE me.id=? AND me.session_hash=? AND me.schedule_id=? AND me.confirmed=1 AND ${active}
  ORDER BY target.id=me.id DESC,c.character_name,c.server`).bind(entry,hash,schedule,Date.now())
  .all<OrderingMenu['members'][number]>();
 if(!members.results.length)throw new ApiError('FORBIDDEN');
 const [menu,status]=await Promise.all([catalog(db,false),db.prepare(`SELECT d.staff_id AS id,d.accepting,
   EXISTS(SELECT 1 FROM guest_orders o WHERE o.provider_id=d.staff_id AND o.state IN ('PENDING','ACCEPTED')) AS busy
   FROM guest_duties d JOIN staff_profiles p ON p.id=d.staff_id
   JOIN users u ON u.staff_id=p.id AND u.is_active=1 JOIN user_roles r ON r.user_id=u.id AND r.role_code='STAFF'
   JOIN staff_availabilities a ON a.business_date_id=d.schedule_id AND a.staff_id=d.staff_id
   WHERE d.schedule_id=? AND p.is_public=1 AND p.employment_status='ACTIVE' AND a.availability='YES'`)
   .bind(schedule).all<{id:string;accepting:number;busy:number}>()]);
 const items=menu.items.filter(i=>i.isPublic&&i.isActive);
 function offer(item:{id:string;name:string;price:number;unitLabel:string},staff?:{id:string;nickname:string},personal=false):GuestProduct{
  return {menuItemId:personal?null:item.id,personalServiceId:personal?item.id:null,staffId:staff?.id??null,
    name:item.name,unitPrice:item.price,unitLabel:item.unitLabel,staffName:staff?.nickname??null};
 }
 const providers:OrderingMenu['providers']=[];
 const staffState=new Map(status.results.map(row=>[row.id,row]));
 for(const staff of menu.staff){
  const row=staffState.get(staff.id);
  if(!row)continue;
  const services=items.filter(i=>i.isAppointment&&canProvide(i.serviceCode,staff.rpLevels??[],staff.offerings??[]))
   .map(i=>offer(i,staff));
  for(const item of staff.personalServices??[])services.push(offer(item,staff,true));
  if(services.length)providers.push({id:staff.id,nickname:staff.nickname,
   status:row.busy?'BUSY':row.accepting?'READY':'PAUSED',items:services});
 }
 return {schedule,operator:entry,members:members.results,refreshments:items.filter(i=>!i.isAppointment).map(i=>offer(i)),providers};
}

export async function place(db:D1Database,hash:string,input:Submission){
 const id=await submit(db,hash,input);
 const tickets=await db.prepare(`SELECT o.id,o.total,o.provider_id AS provider FROM guest_orders o
  JOIN guest_submissions s ON o.submission_id=s.id JOIN guest_entries e ON s.operator_id=e.id
  WHERE s.id=? AND e.session_hash=? AND e.confirmed=1 AND e.schedule_id=? ORDER BY o.id`)
  .bind(id,hash,input.schedule).all<{id:string;total:number;provider:string|null}>();
 if(!tickets.results.length)throw new ApiError('FORBIDDEN');
 return {id,tickets:tickets.results.map(({id,total,provider})=>({id,total,service:provider!==null}))};
}
