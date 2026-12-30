import { calendarMonth,calendarChange,nextBusiness,dutyRoster } from './calendar';
import { Hono } from 'hono';
import { ApiError, requireLocalPhaseTwo, sameOrigin } from '../../http/api';
import type { AppEnv } from '../../http/api';
import { booleanField,choice,idField,integer,jsonObject,textField } from '../../http/validation';
import { requireSession } from '../auth/session';
import { AVAILABILITIES } from '../../../shared/schedules';
import { changeSchedule,createCandidates,listSchedules,scheduleEvents } from './service';
function offset(value: string|undefined) { if (value === undefined) return 0; if (!/^\d{1,7}$/.test(value)) throw new ApiError('VALIDATION_FAILED','offset'); return Number(value); }
function timestamp(value: unknown,name: string) {
  const number = integer(value,name);
  if (number > Date.UTC(2100,0,1) || number < Date.UTC(2000,0,1)) throw new ApiError('VALIDATION_FAILED',name);
  return number;
}
export const dutyRoutes = new Hono<AppEnv>().get('/',async c=>{
  c.header('Cache-Control','no-store');
  return c.json({data:await dutyRoster(c.env.DB)});
});
export const publicScheduleRoutes = new Hono<AppEnv>().get('/',async c => {
  return c.json({data:await nextBusiness(c.env.DB)});
});
function routes(admin: boolean) {
  const router = new Hono<AppEnv>();
  const auth = requireSession({role:admin?'ADMIN':'STAFF'});
  router.get('/',requireLocalPhaseTwo,auth,async c => {
    const history = c.req.query('view');
    if (history && !['upcoming','history'].includes(history)) throw new ApiError('VALIDATION_FAILED','view');
    return c.json({data:await listSchedules(c.env.DB,history==='history',offset(c.req.query('offset')))});
  });
  router.get('/calendar',requireLocalPhaseTwo,auth,async c=>c.json({data:await calendarMonth(c.env.DB,c.req.query('month')??'')}));
  router.put('/calendar/:id',requireLocalPhaseTwo,sameOrigin,auth,async c=>{
    const b=await jsonObject(c.req.raw,['operationId','version','willing',...(admin?['open','staffId']:[])]);
    const change='open' in b ? {open:!!booleanField(b.open,'open')} : {willing:!!booleanField(b.willing,'willing'),staffId:admin?idField(b.staffId,'staffId'):c.get('actor').staffId!};
    if('open' in b&&('willing' in b||'staffId' in b))throw new ApiError('VALIDATION_FAILED');
    await calendarChange(c.env.DB,c.get('actor'),idField(c.req.param('id')),integer(b.version,'version'),idField(b.operationId),change,admin,c.get('requestId'));
    return c.body(null,204);
  });
  if (admin) {
    router.post('/',requireLocalPhaseTwo,sameOrigin,auth,async c => {
      const body = await jsonObject(c.req.raw,['operationId','entries']);
      const operationId = idField(body.operationId,'operationId');
      if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length>10) throw new ApiError('VALIDATION_FAILED','entries');
      const entries = body.entries.map((entry: unknown)=>{
        if (!entry || typeof entry!=='object' || Array.isArray(entry)) throw new ApiError('VALIDATION_FAILED','entries');
        const row = entry as Record<string,unknown>;
        if (Object.keys(row).length!==4 || Object.keys(row).some(k=>!['id','startsAt','endsAt','responseDeadline'].includes(k))) throw new ApiError('VALIDATION_FAILED','entries');
        const result = {id:idField(row.id),startsAt:timestamp(row.startsAt,'startsAt'),endsAt:timestamp(row.endsAt,'endsAt'),responseDeadline:timestamp(row.responseDeadline,'responseDeadline')};
        if (result.endsAt<=result.startsAt) throw new ApiError('VALIDATION_FAILED','endsAt');
        return result;
      });
      if (new Set(entries.map(r=>r.id)).size!==entries.length) throw new ApiError('VALIDATION_FAILED','entries');
      await createCandidates(c.env.DB,c.get('actor'),operationId,entries,c.get('requestId'));
      return c.body(null,204);
    });
    router.post('/:id/decision',requireLocalPhaseTwo,sameOrigin,auth,async c=>{
      const body = await jsonObject(c.req.raw,['version','operationId','status']);
      await changeSchedule(c.env.DB,c.get('actor'),idField(c.req.param('id')),integer(body.version,'version',1),idField(body.operationId,'operationId'),{status:choice(body.status,'status',['CONFIRMED','CANCELLED'])},true,c.get('requestId'));
      return c.body(null,204);
    });
    router.get('/:id/events',requireLocalPhaseTwo,auth,async c=>c.json({data:await scheduleEvents(c.env.DB,idField(c.req.param('id')),offset(c.req.query('offset')))}));
  }
  router.put('/:id/availability',requireLocalPhaseTwo,sameOrigin,auth,async c=>{
    const body = await jsonObject(c.req.raw,['version','operationId','availability','note',...(admin?['staffId']:[])]);
    await changeSchedule(c.env.DB,c.get('actor'),idField(c.req.param('id')),integer(body.version,'version',1),idField(body.operationId,'operationId'),{
      staffId:admin?idField(body.staffId,'staffId'):c.get('actor').staffId!,availability:choice(body.availability,'availability',AVAILABILITIES),note:textField(body.note,'note',0,2000),
    },admin,c.get('requestId'));
    return c.body(null,204);
  });
  return router;
}
export const adminScheduleRoutes = routes(true);
export const ownScheduleRoutes = routes(false);
