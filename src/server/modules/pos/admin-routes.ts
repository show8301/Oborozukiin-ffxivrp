import { staffRankings } from './staff-rankings';
import { Hono } from 'hono';
import type { ApiContext,AppEnv } from '../../http/api';
import { ApiError,requireLocalPhaseTwo,sameOrigin } from '../../http/api';
import { booleanField,choice,idField,integer,jsonObject,textField } from '../../http/validation';
import { requireSession } from '../auth/session';
import { SERVERS } from '../../../shared/pos';
import { changeCustomer,exportCsv,history,rankings,records } from './records';
import type { Filters } from './records';
import { pendingVoids,finalize,needOrder } from './service';
function day(s:string|undefined,end=false){if(!s)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new ApiError('VALIDATION_FAILED','date');const n=Date.parse(s+'T00:00:00+08:00');if(!Number.isFinite(n)||new Date(n+8*3600000).toISOString().slice(0,10)!==s)throw new ApiError('VALIDATION_FAILED','date');return n+(end?86400000:0);}
function filters(c:ApiContext):Filters{const q=c.req.query();const f={orderNo:textField(q.orderNo??'','orderNo',0,100),characterName:textField(q.characterName??'','characterName',0,100),server:q.server?choice(q.server,'server',SERVERS):'',status:q.status?choice(q.status,'status',['OPEN','COMPLETED','CANCELLED','VOIDED']):'',dateField:choice(q.dateField??'created','dateField',['created','completed'] as const),from:day(q.from),to:day(q.to,true),customerId:q.customerId?idField(q.customerId):''};if(f.from!==null&&f.to!==null&&f.from>=f.to)throw new ApiError('VALIDATION_FAILED','date');return f;}
function offset(c:ApiContext){const value=Number(c.req.query('offset')??0);return integer(value,'offset');}
export const adminOrderRoutes=new Hono<AppEnv>();
adminOrderRoutes.use('*',requireLocalPhaseTwo,requireSession({role:'ADMIN'}));
adminOrderRoutes.get('/',async c=>c.json({data:await records(c.env.DB,filters(c),offset(c))}));
adminOrderRoutes.get('/export',async c=>{const csv=await exportCsv(c.env.DB,filters(c));c.header('Content-Type','text/csv; charset=utf-8');c.header('Content-Disposition','attachment; filename="oborozuki-orders.csv"');return c.body(csv);});
adminOrderRoutes.get('/void-requests',async c=>c.json({data:await pendingVoids(c.env.DB)}));
adminOrderRoutes.post('/void-requests/:id/review',sameOrigin,async c=>{
  const b=await jsonObject(c.req.raw,['operationId','version','decision','reason']);
  const decision=choice(b.decision,'decision',['APPROVED','REJECTED'] as const);
  const reason=textField(b.reason??'','reason',0,2000).trim();
  if(decision==='REJECTED'&&!reason)throw new ApiError('VALIDATION_FAILED','reason');
  const application=idField(c.req.param('id'));
  const row=await c.env.DB.prepare(`SELECT order_id,json_extract(detail_json,'$.detail.reason') AS reason
    FROM order_events WHERE id=? AND action='VOID_REQUEST'`).bind(application).first<{order_id:string;reason:string}>();
  if(!row)throw new ApiError('NOT_FOUND');
  await finalize(c.env.DB,c.get('actor'),row.order_id,idField(b.operationId),integer(b.version,'version',1),'void',null,null,row.reason,c.get('requestId'),{application,decision,reason:decision==='APPROVED'?'':reason});
  return c.body(null,204);
});
adminOrderRoutes.get('/:id',async c=>{const id=idField(c.req.param('id'));const order=await needOrder(c.env.DB,id);const events=(await c.env.DB.prepare('SELECT e.action,e.detail_json,e.occurred_at,u.username AS actor FROM order_events e JOIN users u ON u.id=e.actor_id WHERE order_id=? ORDER BY e.occurred_at,e.id LIMIT 100').bind(id).all()).results;return c.json({data:{order,events}});});
adminOrderRoutes.post('/:id/void',sameOrigin,async c=>{const b=await jsonObject(c.req.raw,['operationId','version','reason']);const reason=textField(b.reason,'reason',1,2000).trim();if(!reason)throw new ApiError('VALIDATION_FAILED','reason');await finalize(c.env.DB,c.get('actor'),idField(c.req.param('id')),idField(b.operationId),integer(b.version,'version',1),'void',null,null,reason,c.get('requestId'));return c.body(null,204);});
export const adminCustomerRoutes=new Hono<AppEnv>();
adminCustomerRoutes.use('*',requireLocalPhaseTwo,requireSession({role:'ADMIN'}));
adminCustomerRoutes.get('/:id/history',async c=>c.json({data:await history(c.env.DB,idField(c.req.param('id')),offset(c))}));
adminCustomerRoutes.patch('/:id',sameOrigin,async c=>{const b=await jsonObject(c.req.raw,['operationId','version','characterName','server','hideRanking']);const name=textField(b.characterName,'characterName',1,100).trim();if(!name)throw new ApiError('VALIDATION_FAILED','characterName');await changeCustomer(c.env.DB,c.get('actor'),idField(c.req.param('id')),idField(b.operationId),integer(b.version,'version',1),name,choice(b.server,'server',SERVERS),!!booleanField(b.hideRanking,'hideRanking'),c.get('requestId'));return c.body(null,204);});
export const publicRankingRoutes=new Hono<AppEnv>()
 .get('/staff',async c=>{if(new URL(c.req.url).search)throw new ApiError('VALIDATION_FAILED','query');return c.json({data:await staffRankings(c.env.DB)});})
 .get('/',async c=>c.json({data:await rankings(c.env.DB)}));
