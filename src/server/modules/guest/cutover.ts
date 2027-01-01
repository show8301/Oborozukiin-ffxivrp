import {Hono} from 'hono';
import {ApiError,orderPreview,sameOrigin,type AppEnv} from '../../http/api';
import {choice,integer,jsonObject} from '../../http/validation';
import {guardedWrite,audit} from '../../db/writes';
import {guard} from '../pos/repository';
import {requireSession} from '../auth/session';
import {modes,type Mode,type Cutover} from '../../../shared/cutover';

export async function orderMode(db:D1Database){
 const mode=await db.prepare('SELECT mode FROM order_cutover WHERE id=1').first<Mode>('mode');
 if(!mode)throw new ApiError('SERVICE_UNAVAILABLE');
 return mode;
}

export async function overview(db:D1Database){
 return db.prepare(`SELECT mode,revision,
  (SELECT count(*) FROM orders WHERE status='OPEN') AS open,
  (SELECT count(*) FROM guest_orders WHERE state='PENDING') AS waiting,
  (SELECT count(*) FROM guest_orders WHERE state='ACCEPTED') AS unpaid,
  (SELECT count(*) FROM guest_orders WHERE state='ACCEPTED' AND pending_reason IS NOT NULL)+
   (SELECT count(*) FROM order_events e JOIN guest_orders o ON o.receipt_id=e.order_id
    WHERE e.action='VOID_REQUEST' AND o.state='PAID' AND NOT EXISTS(SELECT 1 FROM order_events v
     WHERE v.order_id=e.order_id AND v.action='VOID_REVIEW' AND json_extract(v.detail_json,'$.detail.application')=e.id)) AS reviews
 FROM order_cutover WHERE id=1`).first<Cutover>();
}

export const cutoverRoutes=new Hono<AppEnv>();
cutoverRoutes.use('*',async(c,next)=>{
 if(!orderPreview(c))throw new ApiError('NOT_FOUND');
 await next();
},requireSession({role:'ADMIN'}));
cutoverRoutes.get('/',async c=>c.json({data:await overview(c.env.DB)}));
cutoverRoutes.post('/',sameOrigin,async c=>{
 const body=await jsonObject(c.req.raw,['mode','revision']);
 const mode=choice(body.mode,'mode',modes),revision=integer(body.revision,'revision',1);
 const db=c.env.DB,actor=c.get('actor'),now=Date.now();
 if(mode==='LIVE'&&((c.env as WorkerEnv & {GUEST_CODE_SECRET?:string}).GUEST_CODE_SECRET?.length??0)<32)
  throw new ApiError('SERVICE_UNAVAILABLE');
 await guardedWrite(db,actor,'ADMIN',now,[
  guard(db,'EXISTS(SELECT 1 FROM order_cutover WHERE id=1 AND revision=?)',[revision]),
  db.prepare('UPDATE order_cutover SET mode=?,revision=revision+1 WHERE id=1').bind(mode),
  audit(db,actor.id,'ORDER_MODE_'+mode,String(revision+1),now,c.get('requestId'))
 ]);
 return c.body(null,204);
});
