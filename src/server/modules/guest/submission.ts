import { ApiError } from '../../http/api';
import { runBatch } from '../../db/writes';
import { guard } from '../pos/repository';
import { cartLines, catalog, sourceGuards } from '../pos/service';
import { safeTotal, type LineInput, type OrderLine } from '../../../shared/pos';
import { lineKey } from '../../../shared/pos';
import { active, guest, memberCheck } from './access';

export type Submission = {
 id:string; schedule:string; consumer:string; lines:LineInput[]; expected?:string[];
};

async function replay(db:D1Database,hash:string,input:Submission,payload:string){
 const row=await db.prepare(`SELECT s.payload FROM guest_submissions s JOIN guest_entries e ON s.operator_id=e.id
 WHERE s.id=? AND e.session_hash=? AND e.confirmed=1 AND s.schedule_id=?`).bind(input.id,hash,input.schedule).first<string>('payload');
 if(row===null)return false;
 if(row!==payload)throw new ApiError('CONFLICT');
 return true;
}

export async function submit(db:D1Database,hash:string,input:Submission){
 const {id,schedule,consumer,lines}=input;
 if(!id.trim()||!hash||!lines.length || lines.length>100 || lines.some(l=>!Number.isSafeInteger(l.quantity)||l.quantity<1||
   (l.personalServiceId&&!l.staffId) || !!l.menuItemId===!!l.personalServiceId))throw new ApiError('VALIDATION_FAILED');
 // Strip unexpected properties before replay comparison or snapshot construction.
 const clean=lines.map(({menuItemId,personalServiceId,staffId,quantity})=>({
  menuItemId,personalServiceId:personalServiceId??null,staffId,quantity
 }));
 const payload=JSON.stringify({consumer,lines:clean,expected:input.expected});
 if(await replay(db,hash,input,payload))return id;
 const now=Date.now();
 const auth=[hash,schedule,consumer,now];
 const allowed=`FROM ${guest} WHERE ${memberCheck} AND ${active}`;
 if(!await db.prepare('SELECT 1 '+allowed).bind(...auth).first())throw new ApiError('FORBIDDEN');
 const c=await catalog(db,false);
 const publicIds=new Set(c.items.filter(i=>i.isPublic).map(i=>i.id));
 if(lines.some(l=>l.menuItemId&&!publicIds.has(l.menuItemId)))
  throw new ApiError('CONFLICT','menuItemId');
 const snapshot=cartLines(c,clean);
 // The quote expresses what the browser reviewed. Only the server builds the receipt.
 if(input.expected){
  const quotes=input.expected;
  if(snapshot.length!==clean.length||snapshot.some((line,i)=>lineKey(line)!==lineKey(clean[i]!)||
    quotes[i]!==JSON.stringify([line.name,line.unitPrice,line.unitLabel,line.staffName])))
   throw new ApiError('CONFLICT','lines');
 }
 safeTotal(snapshot);
 const groups=new Map<string|null,OrderLine[]>();
 for(const line of snapshot){
  const group=groups.get(line.staffId)??[];
  group.push(line);
  groups.set(line.staffId,group);
 }
 // Keep the D1 batch bounded independently of the number of providers.
 const providers=[...groups.keys()].filter((key):key is string=>key!==null);
 const writes=[
  guard(db,'EXISTS(SELECT 1 '+allowed+')',auth),
  guard(db,`NOT EXISTS(SELECT 1 FROM json_each(?) wanted WHERE NOT (EXISTS(SELECT 1 FROM guest_duties d JOIN staff_profiles p ON p.id=d.staff_id
    JOIN users u ON u.staff_id=p.id AND u.is_active=1 JOIN user_roles r ON r.user_id=u.id AND r.role_code='STAFF'
    JOIN staff_availabilities a ON a.business_date_id=d.schedule_id AND a.staff_id=d.staff_id
    WHERE d.schedule_id=? AND d.staff_id=wanted.value AND d.accepting=1 AND p.is_public=1
    AND p.employment_status='ACTIVE' AND a.availability='YES') AND NOT EXISTS(
    SELECT 1 FROM guest_orders WHERE provider_id=wanted.value AND state IN ('PENDING','ACCEPTED'))))`,[JSON.stringify(providers),schedule]),
  ...sourceGuards(db,c,snapshot),
  db.prepare(`INSERT INTO guest_submissions SELECT ?,me.schedule_id,me.id,target.id,?,? ${allowed}`).bind(id,payload,now,...auth)
 ];
 const tickets=Array.from(groups,([provider,items])=>({
  id:crypto.randomUUID(),provider,items,total:safeTotal(items)
 }));
 writes.push(
  db.prepare(`INSERT INTO guest_orders(id,submission_id,provider_id,lines,total)
    SELECT json_extract(value,'$.id'),?,json_extract(value,'$.provider'),json_extract(value,'$.items'),
     json_extract(value,'$.total') FROM json_each(?)`).bind(id,JSON.stringify(tickets)),
  db.prepare(`INSERT INTO guest_events(id,schedule_id,order_id,entry_id,action,occurred_at)
    SELECT o.id,s.schedule_id,o.id,s.operator_id,'SUBMIT',? FROM guest_submissions s
    JOIN guest_orders o ON o.submission_id=s.id WHERE s.id=?`).bind(now,id)
 );
 try{
  await runBatch(db,[...writes,db.prepare('DELETE FROM media_conflict_guard')]);
 }catch(error){
  if(!await replay(db,hash,input,payload))throw error;
 }
 return id;
}
