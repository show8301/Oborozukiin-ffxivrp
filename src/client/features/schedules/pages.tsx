import { Feedback } from '../../components/ui/feedback';
import { POSITION_NAMES } from '../../../shared/payroll';
import { useEffect,useState,useRef } from 'react';
import { api,jsonRequest,message } from '../api';
import { useSession } from '../../layouts/protected';
import { availabilityNames,taipeiTime,businessDay,statusNames } from '../../../shared/schedules';
import type { Availability,BusinessTime,Schedule,ScheduleEvent,ScheduleList } from '../../../shared/schedules';
import type { CalendarMonth,CalendarDay } from '../../../shared/calendar';
import { MenuDialog } from '../menu/menu-dialog';
import './schedules.css';
const positionNames:Record<string,string> = POSITION_NAMES;
export function NextBusinessDate() {
  const [data,setData] = useState<BusinessTime|null>(null),[state,setState] = useState('loading');
  useEffect(()=>{const controller=new AbortController();void api<BusinessTime|null>('/public/next-business-date',{signal:controller.signal}).then(value=>{setData(value);setState('ready');}).catch(()=>{if(!controller.signal.aborted)setState('error');});return()=>controller.abort();},[]);
  if(state==='loading')return <Feedback kind="loading" title="營業日期讀取中…" compact />;
  if(state==='error')return <Feedback kind="error" title="暫時無法讀取營業日期" compact>請稍後重整。</Feedback>;
  return <p>{data?`${taipeiTime(data.startsAt)} ～ ${taipeiTime(data.endsAt)}（台灣時間）`:'營業日期籌備中'}</p>;
}
function eventDescription(event:ScheduleEvent,staff:ScheduleList['staff']) {
  const detail=event.detail;
  if(event.action==='CALENDAR_DAY_CHANGED'){const before=detail.before as {status?:keyof typeof statusNames}|null,after=detail.after as {status?:keyof typeof statusNames}|null;return `${before?.status?statusNames[before.status]:''} → ${after?.status?statusNames[after.status]:''}`;}
  if(event.action==='CREATED')return typeof detail.startsAt==='number'&&typeof detail.endsAt==='number'?`${taipeiTime(detail.startsAt)} ～ ${taipeiTime(detail.endsAt)}`:'';
  if(event.action==='CONFIRMED'||event.action==='CANCELLED')return '';
  const after=detail.after as {staffId?:string;availability?:Availability;note?:string}|null;
  const before=detail.before as {availability?:Availability;note?:string}|null;
  return `${staff.find(s=>s.id===after?.staffId)?.nickname??'店員'}：${before?.availability?availabilityNames[before.availability]:'未回覆'} → ${after?.availability?availabilityNames[after.availability]:'未回覆'}；原備註：${before?.note||'無'}；新備註：${after?.note||'無'}`;
}
function Events({id,staff}:{id:string;staff:ScheduleList['staff']}) {
  const [open,setOpen]=useState(false);
  const [events,setEvents]=useState<ScheduleEvent[]|null>(null),[offset,setOffset]=useState(0),[problem,setProblem]=useState('');
  async function load(next:number){try{setEvents(await api<ScheduleEvent[]>(`/admin/schedules/${id}/events?offset=${next}`));setOffset(next);setProblem('');}catch(e){setProblem(message(e));}}
  const names:Record<string,string>={CALENDAR_DAY_CHANGED:'營業／店休調整',CALENDAR_REPLY_ADMIN:'管理者調整意願',CALENDAR_REPLY_SELF:'本人勾選意願',CREATED:'建立候選',CONFIRMED:'確認營業',CANCELLED:'取消營業',REPLY_BY_ADMIN:'管理者代填／調整',REPLY_BY_SELF:'本人回覆'};
  return <><button onClick={()=>{setOpen(true);void load(0);}}>查看異動紀錄</button>{open&&<MenuDialog title="異動紀錄" busy={false} close={()=>setOpen(false)}>{!events&&!problem&&<Feedback kind="loading" title="讀取中…" />}{problem&&<Feedback kind="error">{problem}</Feedback>}{events&&<><ol>{events.map(e=><li key={e.id}>{taipeiTime(e.occurredAt)} · {e.actor} · {names[e.action]??e.action}<p className="schedule-note">{eventDescription(e,staff)}</p></li>)}</ol><button disabled={!offset} onClick={()=>void load(Math.max(0,offset-50))}>較新紀錄</button><button disabled={events.length<50} onClick={()=>void load(offset+50)}>較舊紀錄</button></>}</MenuDialog>}</>;
}
function RepliesTable({schedule,data}:{schedule:Schedule;data:ScheduleList}) {
  const replies=data.replies.filter(r=>r.scheduleId===schedule.id);
  return <div className="schedule-table-wrap"><table><caption>所有店員回覆</caption><thead><tr><th>店員</th><th>職位</th><th>回覆</th><th>備註</th></tr></thead><tbody>{data.staff.map(staff=>{const reply=replies.find(r=>r.staffId===staff.id);return <tr key={staff.id}><th scope="row">{staff.nickname}{staff.employmentStatus==='DEPARTED'?'（已離職）':''}</th><td>{positionNames[staff.position]??staff.position}</td><td>{reply?availabilityNames[reply.availability]:'未回覆'}</td><td className="schedule-note">{reply?.note||'—'}</td></tr>;})}</tbody></table></div>;
}

export function SchedulesPage({admin=false}:{admin?:boolean}) {
 const session=useSession(),base=admin?'/admin/schedules':'/staff-portal/schedules';
 const [month,setMonth]=useState(()=>businessDay(Date.now()).slice(0,7)),[data,setData]=useState<CalendarMonth|null>(null),[selected,setSelected]=useState<string|null>(null),[staffId,setStaffId]=useState(''),[busy,setBusy]=useState(false),[problem,setProblem]=useState(''),[notice,setNotice]=useState('');
 const lock=useRef(false),retry=useRef<{payload:string;id:string}|null>(null);
 useEffect(()=>{const controller=new AbortController();setData(null);setProblem('');setSelected(null);void api<CalendarMonth>(`${base}/calendar?month=${month}`,{signal:controller.signal}).then(setData).catch(e=>{if(!controller.signal.aborted)setProblem(message(e));});return()=>controller.abort();},[base,month]);
 async function load(){setData(await api<CalendarMonth>(`${base}/calendar?month=${month}`));}
 async function change(schedule:Schedule,value:{open:boolean}|{willing:boolean;staffId?:string}) {
  if(lock.current)return;lock.current=true;setBusy(true);setProblem('');setNotice('');
  const body={version:schedule.version,...value},payload=JSON.stringify({id:schedule.id,...body});
  const operationId=retry.current?.payload===payload?retry.current.id:crypto.randomUUID();retry.current={payload,id:operationId};
  try{await api(`${base}/calendar/${schedule.id}`,jsonRequest('PUT',{...body,operationId}));retry.current=null;await load();setNotice('已儲存並重新讀取。');}
  catch(e){setProblem(message(e)+'；尚未確認儲存，請重新讀取後確認，或以原內容重試。');}
  finally{lock.current=false;setBusy(false);}
 }
 function move(delta:number){const d=new Date(month+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);setMonth(d.toISOString().slice(0,7));setNotice('');}
 const day=data?.days.find(d=>d.date===selected),target=admin?staffId:session?.staffId;
 function dayLabel(d:CalendarDay){return !d.schedules.length?'無場次':d.schedules.some(s=>s.status!=='CANCELLED')?'✓ 營業':'✕ 店休';}
 return <div className="schedule-management"><header className={admin?'admin-page-heading':'staff-page-heading'}><div><p className="portal-eyebrow">{admin?'館務管理 / 營業規劃':'本人專區 / 出勤回覆'}</p><h1>{admin?'月曆營業規劃':'月曆出勤回覆'}</h1><p>台灣時間 21:00～翌日 00:00。此處為出勤意願，薪資依另外確認的實際出席。</p></div></header>
 <div className="schedule-toolbar"><button disabled={busy||month==='2000-01'} onClick={()=>move(-1)}>上個月</button><label>月份<input type="month" min="2000-01" max="2099-12" value={month} disabled={busy} onChange={e=>{if(/^20\d\d-(0[1-9]|1[0-2])$/.test(e.target.value))setMonth(e.target.value);}}/></label><button disabled={busy||month==='2099-12'} onClick={()=>move(1)}>下個月</button><button disabled={busy} onClick={()=>void load().catch(e=>setProblem(message(e)))}>重新讀取</button></div>
 {problem&&<Feedback kind="error">{problem}</Feedback>}{notice&&<Feedback kind="success">{notice}</Feedback>}{!data&&!problem&&<Feedback kind="loading" title="月曆讀取中…"/>}
 {data&&<><div className="business-calendar-week" aria-hidden="true">{['日','一','二','三','四','五','六'].map(d=><span key={d}>{d}</span>)}</div><div className="business-calendar">{Array.from({length:new Date(month+'-01T00:00:00Z').getUTCDay()},(_,i)=><div key={'blank'+i}/>)}{data.days.map(d=>{
  const own=data.replies.some(r=>d.schedules.some(s=>s.id===r.scheduleId&&s.status!=='CANCELLED')&&r.staffId===session?.staffId&&r.availability==='YES');
  return <button key={d.date} className={d.schedules.some(s=>s.status!=='CANCELLED')?'is-open':'is-closed'} onClick={()=>{setSelected(d.date);setStaffId(data.staff.find(s=>s.employmentStatus==='ACTIVE')?.id??'');}}><strong>{Number(d.date.slice(-2))}</strong><span>{dayLabel(d)}</span><span>願意出勤 {d.willing} 人</span>{!admin&&<span>{own?'本人：願意':'本人：未勾選'}</span>}{d.legacy&&<small>既有場次</small>}</button>;
 })}</div></>}
 {day&&data&&<MenuDialog title={day.date+' 營業／出勤'} busy={busy} hasUnsavedChanges={false} close={()=>setSelected(null)}>
 <p>{dayLabel(day)} · 願意出勤 {day.willing} 人（只計在職、YES，非薪資出席名單）</p>
 {!day.schedules.length&&<p>此日期無既有場次；不以新預設補建歷史或重疊場次。</p>}
 {day.legacy&&<p>以下保留既有場次及回覆，不合併或重設歷史。MAYBE 不計為願意出勤。</p>}
 {admin&&<label>代填店員<select value={staffId} disabled={busy} onChange={e=>setStaffId(e.target.value)}>{data.staff.filter(s=>s.employmentStatus==='ACTIVE').map(s=><option key={s.id} value={s.id}>{s.nickname}</option>)}</select></label>}
 {day.schedules.map(s=>{const own=data.replies.find(r=>r.scheduleId===s.id&&r.staffId===target);return <section className="schedule-card" key={s.id}><h2>{taipeiTime(s.startsAt)} ～ {taipeiTime(s.endsAt)}</h2><p>{statusNames[s.status]}</p>
 {admin&&<button disabled={busy} onClick={()=>void change(s,{open:s.status==='CANCELLED'})}>{s.status==='CANCELLED'?'改為營業':'改為店休'}</button>}
 <label className="checkbox-field"><input type="checkbox" checked={own?.availability==='YES'} disabled={busy||!target||s.status==='CANCELLED'||!admin&&Date.now()>=s.startsAt} onChange={e=>void change(s,{willing:e.target.checked,...(admin?{staffId}:{})})}/>{admin?'代填：願意出勤':'本人願意出勤'}</label>
 {!admin&&Date.now()>=s.startsAt&&<p>場次已開始，僅管理者可調整。</p>}{own?.availability==='MAYBE'&&<p>歷史回覆：不確定（不計人數）</p>}
 <RepliesTable schedule={s} data={data}/>{admin&&s.version>0&&<Events id={s.id} staff={data.staff}/>}</section>;})}
 {problem&&<Feedback kind="error">{problem}</Feedback>}
 </MenuDialog>}
 </div>;
}
