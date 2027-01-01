import {orderMode} from '../guest/cutover';
import type { MiddlewareHandler } from 'hono';
import { Hono } from 'hono';
import type { AppEnv } from '../../http/api';
import { ApiError,orderPreview,requireLocalPhaseTwo,sameOrigin } from '../../http/api';
import { requireSession } from '../auth/session';
import { booleanField,choice,idField,integer,jsonObject,textField } from '../../http/validation';
import type { LineInput } from '../../../shared/pos';
import { SERVERS } from '../../../shared/pos';
import { requestVoid,catalog,checkoutCheck,createCustomer,createOrder,customers,finalize,needOrder,openOrders,saveCart,createDraft,listOrders } from './service';
export const posRoutes=new Hono<AppEnv>();
posRoutes.use('*',requireLocalPhaseTwo,requireSession(),async(c,next)=>{if(!c.get('actor').roles.some(r=>r==='ADMIN'||r==='POS_OPERATOR'))throw new ApiError('FORBIDDEN');
 const mode=await orderMode(c.env.DB);
 if(!orderPreview(c)&&mode!=='LEGACY')throw new ApiError('FORBIDDEN');
 if(mode==='LIVE'||mode==='RECOVERY')throw new ApiError('FORBIDDEN');
 if(mode==='DRAIN'&&c.req.method==='POST'&&/\/(orders|customers|drafts)\/?$/.test(c.req.path))throw new ApiError('CONFLICT');
 await next();});
posRoutes.get('/catalog',async c=>{const {serviceVersions,...data}=await catalog(c.env.DB);void serviceVersions;return c.json({data});});
posRoutes.get('/customers',async c=>c.json({data:await customers(c.env.DB,textField(c.req.query('q')??'','q',0,100))}));
posRoutes.post('/customers',sameOrigin,async c=>{
  const b=await jsonObject(c.req.raw,['operationId','id','characterName','server']);const name=textField(b.characterName,'characterName',1,100).trim();if(!name)throw new ApiError('VALIDATION_FAILED','characterName');
  const id=await createCustomer(c.env.DB,c.get('actor'),idField(b.operationId),idField(b.id),name,choice(b.server,'server',SERVERS),c.get('requestId'));return c.json({data:{id}},201);
});
posRoutes.get('/orders',async c=>c.json({data:await openOrders(c.env.DB,integer(Number(c.req.query('offset')??0),'offset'))}));
posRoutes.post('/orders',sameOrigin,async c=>{const b=await jsonObject(c.req.raw,['operationId','id','customerId','scheduleId']);await createOrder(c.env.DB,c.get('actor'),idField(b.operationId),idField(b.id),idField(b.customerId),idField(b.scheduleId),c.get('requestId'));return c.body(null,204);});
// Legacy POS must not expose a private guest receipt through its ID or checkout preview.
const receiptBoundary:MiddlewareHandler<AppEnv>=async(c,next)=>{
 const id=c.req.param('id');
 if(id&&!c.get('actor').roles.includes('ADMIN')&&await c.env.DB.prepare(
  "SELECT 1 FROM order_events WHERE order_id=? AND action='GUEST_PAYMENT'").bind(idField(id)).first())
  throw new ApiError('NOT_FOUND');
 await next();
};
posRoutes.use('/orders/:id',receiptBoundary);
posRoutes.use('/orders/:id/*',receiptBoundary);
posRoutes.get('/orders/:id',async c=>c.json({data:await needOrder(c.env.DB,idField(c.req.param('id')))}));
posRoutes.put('/orders/:id/cart',sameOrigin,async c=>{
 const b=await jsonObject(c.req.raw,['operationId','version','lines','note','minimumCharge','seatFee']);const lines=parseLines(b.lines);
 await saveCart(c.env.DB,c.get('actor'),idField(c.req.param('id')),idField(b.operationId),integer(b.version,'version',1),lines,textField(b.note,'note',0,2000),c.get('requestId'),b.minimumCharge===undefined?undefined:integer(b.minimumCharge,'minimumCharge'),b.seatFee===undefined?undefined:Boolean(booleanField(b.seatFee,'seatFee')));return c.body(null,204);
});
posRoutes.post('/orders/:id/void-requests',sameOrigin,async c=>{
  const b=await jsonObject(c.req.raw,['operationId','version','reason']);
  const reason=textField(b.reason,'reason',1,2000).trim();
  if(!reason)throw new ApiError('VALIDATION_FAILED','reason');
  await requestVoid(c.env.DB,c.get('actor'),idField(c.req.param('id')),idField(b.operationId),integer(b.version,'version',1),reason,c.get('requestId'));
  return c.body(null,204);
});
posRoutes.get('/orders/:id/check',async c=>c.json({data:await checkoutCheck(c.env.DB,idField(c.req.param('id')))}));
for(const action of ['sync','complete','cancel'] as const)posRoutes.post('/orders/:id/'+action,sameOrigin,async c=>{
 const b=await jsonObject(c.req.raw,['operationId','version','expectedTotal','token']);await finalize(c.env.DB,c.get('actor'),idField(c.req.param('id')),idField(b.operationId),integer(b.version,'version',1),action,b.expectedTotal===undefined?null:integer(b.expectedTotal,'expectedTotal'),b.token===undefined?null:textField(b.token,'token',1,100),'',c.get('requestId'));return c.body(null,204);
});

function parseLines(value:unknown):LineInput[]{if(!Array.isArray(value)||value.length>100)throw new ApiError('VALIDATION_FAILED','lines');
 return value.map((v:unknown)=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new ApiError('VALIDATION_FAILED','lines');const l=v as Record<string,unknown>;if(Object.keys(l).some(k=>!['menuItemId','personalServiceId','staffId','quantity'].includes(k)))throw new ApiError('VALIDATION_FAILED','lines');const personalServiceId=l.personalServiceId==null?null:idField(l.personalServiceId,'personalServiceId');const menuItemId=l.menuItemId==null?null:idField(l.menuItemId);if(!!personalServiceId===!!menuItemId)throw new ApiError('VALIDATION_FAILED','service');return {menuItemId,...(personalServiceId?{personalServiceId}:{}),staffId:l.staffId===null?null:idField(l.staffId,'staffId'),quantity:integer(l.quantity,'quantity',1)};});
}

posRoutes.post('/drafts',sameOrigin,async c=>{
 const b=await jsonObject(c.req.raw,['operationId','id','characterName','server','scheduleId','lines','note','minimumCharge','seatFee']);
 const name=textField(b.characterName,'characterName',1,100).trim();if(!name)throw new ApiError('VALIDATION_FAILED','characterName');
 await createDraft(c.env.DB,c.get('actor'),idField(b.operationId),idField(b.id),name,choice(b.server,'server',SERVERS),idField(b.scheduleId),parseLines(b.lines),textField(b.note,'note',0,2000),c.get('requestId'),b.minimumCharge===undefined?undefined:integer(b.minimumCharge,'minimumCharge'),b.seatFee===undefined?undefined:Boolean(booleanField(b.seatFee,'seatFee')));return c.body(null,204);
});
posRoutes.get('/order-list',async c=>c.json({data:await listOrders(c.env.DB,c.req.query('scheduleId')?idField(c.req.query('scheduleId')):'',textField(c.req.query('q')??'','q',0,100),choice(c.req.query('otherOpen')??'0','otherOpen',['0','1'])==='1',integer(Number(c.req.query('offset')??0),'offset'),c.get('actor').roles.includes('ADMIN'))}));
