import {orderMode} from './cutover';
import {guestEnabled} from '../../../shared/cutover';
import {shiftAction} from './access';
import { board,boardScenes,recallable } from './board';
import { reviewTicket,decide,withdraw } from './tickets';
import { place,guestMenu,dutyOptions,changeDuty } from './ordering';
import { Hono } from 'hono';
import { ApiError,orderPreview,sameOrigin,type AppEnv, type ApiContext } from '../../http/api';
import { choice,idField,integer,jsonObject,textField } from '../../http/validation';
import { requireSession } from '../auth/session';
import { SEAT_FEE,SERVERS,type OrderLine } from '../../../shared/pos';
import { customers } from '../pos/service';
import { confirm } from './admission';
import { ownTickets } from './access';
import { closingScenes,authorizeDesk,issue,lookup,sessions } from './desk';
import { clearGuest,current,generate,limit,verify } from './credentials';

export const guestRoutes=new Hono<AppEnv>();
guestRoutes.use('*',async(c,next)=>{
 if(!orderPreview(c))throw new ApiError('NOT_FOUND');
 const mode=await orderMode(c.env.DB);
 if(c.req.method==='GET'&&c.req.path==='/api/guest/availability')return c.json({data:mode});
 if(!guestEnabled(mode))throw new ApiError('NOT_FOUND');
 if(mode==='RECOVERY'&&/\/(submit|issue|reissue|verify|confirm)\/?$/.test(c.req.path))throw new ApiError('CONFLICT');
 await next();
});
guestRoutes.use('/desk/*',requireSession(),async(c,next)=>{
 await authorizeDesk(c.env.DB,c.get('actor'));
 await next();
});
guestRoutes.get('/desk/schedules',async c=>c.json({data:await sessions(c.env.DB)}));
guestRoutes.get('/desk/customers',async c=>{
 const q=textField(c.req.query('q')??'','q',1,100).trim();
 if(!q)throw new ApiError('VALIDATION_FAILED');
 const rows=await customers(c.env.DB,q);
 return c.json({data:rows.map(({characterName,server})=>({characterName,server}))});
});

async function identity(c:ApiContext,extra:string[]){
 const body=await jsonObject(c.req.raw,['schedule','characterName','server',...extra]);
 const characterName=textField(body.characterName,'characterName',1,100).trim();
 if(!characterName)throw new ApiError('VALIDATION_FAILED');
 return {body,schedule:idField(body.schedule),who:{characterName,server:choice(body.server,'server',SERVERS)}};
}
guestRoutes.post('/desk/check',sameOrigin,async c=>{
 const {schedule,who}=await identity(c,[]);
 return c.json({data:await lookup(c.env.DB,c.get('actor'),schedule,who)});
});
guestRoutes.post('/desk/issue',sameOrigin,async c=>{
 const {schedule,who,body}=await identity(c,['received']);
 if(body.received!==SEAT_FEE)throw new ApiError('VALIDATION_FAILED');
 return c.json({data:await issue(c.env.DB,c.get('actor'),schedule,who,null,()=>generate(c))});
});
guestRoutes.post('/desk/reissue',sameOrigin,async c=>{
 const {schedule,who,body}=await identity(c,['id','generation']);
 const replacement={id:idField(body.id),generation:integer(body.generation,'generation',1)};
 return c.json({data:await issue(c.env.DB,c.get('actor'),schedule,who,replacement,()=>generate(c))});
});

guestRoutes.post('/verify',sameOrigin,async c=>{
 await limit(c,'code',c.req.header('CF-Connecting-IP')??'loopback');
 const body=await jsonObject(c.req.raw,['code']);
 if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code))throw new ApiError('VALIDATION_FAILED');
 await verify(c,body.code);
 return c.body(null,204);
});
guestRoutes.get('/me',async c=>{
 const entry=await current(c);
 if(!entry)return c.json({data:null});
 const {identity,tickets}=await ownTickets(c.env.DB,entry.hash,entry.schedule_id);
 const delegated=identity.group_code?await recallable(c.env.DB,entry.hash,entry.schedule_id):[];
 const mine=tickets.map(({id,lines,total,state,version,submitted_at,canWithdraw})=>({
  id,total,state,version,canWithdraw:!!canWithdraw,submittedAt:submitted_at,
  lines:(JSON.parse(String(lines)) as OrderLine[])
   .map(({name,quantity,unitPrice,unitLabel,staffName})=>({name,quantity,unitPrice,unitLabel,staffName}))
 }));
 return c.json({data:{id:identity.id,characterName:identity.character_name,server:identity.server,
  businessDate:entry.business_date,returning:!!entry.group_code,group:identity.group_code,tickets:mine,delegated}});
});
guestRoutes.post('/confirm',sameOrigin,async c=>{
 const body=await jsonObject(c.req.raw,['id','group']);
 const entry=await current(c);
 if(!entry||entry.id!==idField(body.id))throw new ApiError('FORBIDDEN');
 const group=textField(body.group??'','group',0,64).trim().toUpperCase();
 if(group){
  await limit(c,'group',entry.id);
  if(entry.group_code&&entry.group_code!==group)
   throw new ApiError('VALIDATION_FAILED','group');
 }
 return c.json({data:await confirm(c.env.DB,entry.schedule_id,entry.hash,group,entry.id)});
});
guestRoutes.post('/leave',sameOrigin,async c=>{
 const entry=await current(c);
 if(entry)await c.env.DB.prepare('UPDATE guest_entries SET session_hash=NULL,confirmed=0 WHERE session_hash=? AND id=?')
  .bind(entry.hash,entry.id).run();
 clearGuest(c);
 return c.body(null,204);
});

guestRoutes.use('/duty/*',requireSession({role:'STAFF'}));
guestRoutes.get('/duty/scenes',async c=>c.json({data:await dutyOptions(c.env.DB,c.get('actor'))}));
guestRoutes.post('/duty/change',sameOrigin,async c=>{
 const body=await jsonObject(c.req.raw,['schedule','action','version']);
 await changeDuty(c.env.DB,c.get('actor'),idField(body.schedule),
  choice(body.action,'action',['START','RESUME','PAUSE'] as const),integer(body.version,'version'));
 return c.body(null,204);
});

async function confirmedGuest(c:ApiContext){
 const entry=await current(c);
 if(!entry?.confirmed||!entry.group_code)throw new ApiError('FORBIDDEN');
 return entry;
}
guestRoutes.get('/menu',async c=>{
 const e=await confirmedGuest(c);
 return c.json({data:await guestMenu(c.env.DB,e.hash,e.schedule_id,e.id)});
});
guestRoutes.post('/submit',sameOrigin,async c=>{
 const e=await confirmedGuest(c);
 const body=await jsonObject(c.req.raw,['id','operator','schedule','consumer','lines']);
 if(idField(body.operator)!==e.id||idField(body.schedule)!==e.schedule_id)throw new ApiError('FORBIDDEN');
 if(!Array.isArray(body.lines)||!body.lines.length||body.lines.length>100)throw new ApiError('VALIDATION_FAILED','lines');
 const expected:string[]=[];
 const lines=body.lines.map((value:unknown)=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new ApiError('VALIDATION_FAILED');
  const line=value as Record<string,unknown>;
  const ref=(v:unknown)=>v==null?null:idField(v);
  if(Object.keys(line).some(k=>!['menuItemId','personalServiceId','staffId','quantity','name','unitPrice','staffName','unitLabel'].includes(k)))
   throw new ApiError('VALIDATION_FAILED');
  expected.push(JSON.stringify([line.name,integer(line.unitPrice,'unitPrice'),line.unitLabel,line.staffName]));
  return {menuItemId:ref(line.menuItemId),personalServiceId:ref(line.personalServiceId),staffId:ref(line.staffId),quantity:integer(line.quantity,'quantity',1)};
 });
 const input={id:idField(body.id),consumer:idField(body.consumer),schedule:e.schedule_id,lines,expected};
 try{return c.json({data:await place(c.env.DB,e.hash,input)});}
 catch(error){
  if(error instanceof ApiError&&error.code==='VALIDATION_FAILED')throw new ApiError('CONFLICT','lines');
  throw error;
 }
});


guestRoutes.post('/withdraw',sameOrigin,async c=>{
 const entry=await confirmedGuest(c);
 const body=await jsonObject(c.req.raw,['id','version']);
 await withdraw(c.env.DB,entry.hash,idField(body.id),integer(body.version,'version',1));
 return c.body(null,204);
});

guestRoutes.use('/board/*',requireSession());
guestRoutes.get('/board/scenes',async c=>c.json({data:await boardScenes(c.env.DB,c.get('actor'))}));
guestRoutes.get('/board/list',async c=>{
 const schedule=idField(c.req.query('schedule'),'schedule');
 const offset=integer(Number(c.req.query('offset')??0),'offset');
 return c.json({data:await board(c.env.DB,c.get('actor'),schedule,offset,c.req.query('pending')==='1')});
});
guestRoutes.post('/board/change',sameOrigin,async c=>{
 const body=await jsonObject(c.req.raw,['id','action','version']);
 const action=choice(body.action,'action',['ACCEPT','REJECT','COLLECT'] as const);
 await decide(c.env.DB,c.get('actor'),idField(body.id),integer(body.version,'version',1),action);
 return c.body(null,204);
});

guestRoutes.post('/desk/stop',sameOrigin,async c=>{
 const body=await jsonObject(c.req.raw,['schedule']);
 await shiftAction(c.env.DB,c.get('actor'),idField(body.schedule),'STOP');
 return c.body(null,204);
});

guestRoutes.post('/board/void',sameOrigin,async c=>{
 const b=await jsonObject(c.req.raw,['id','version','action','reason']);
 const action=choice(b.action,'action',['REQUEST','DIRECT','DENY','APPROVE'] as const);
 const reason=textField(b.reason??'','reason',0,2000).trim();
 if(action!=='APPROVE'&&!reason)throw new ApiError('VALIDATION_FAILED','reason');
 await reviewTicket(c.env.DB,c.get('actor'),idField(b.id),integer(b.version,'version',1),
  action,action==='APPROVE'?'':reason,c.get('requestId'));
 return c.body(null,204);
});

guestRoutes.get('/desk/closing',async c=>c.json({data:await closingScenes(c.env.DB,c.get('actor'))}));
