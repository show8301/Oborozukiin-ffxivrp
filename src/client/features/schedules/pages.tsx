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
import { publicBusinessTime } from './public-business-time';
const positionNames:Record<string,string> = POSITION_NAMES;
const weekdays=['日','一','二','三','四','五','六'];
function weekday(date:string){return weekdays[new Date(date+'T00:00:00Z').getUTCDay()];}
export function NextBusinessDate() {
  const [data,setData] = useState<BusinessTime|null>(null),[state,setState] = useState('loading');
  useEffect(()=>{const controller=new AbortController();void api<BusinessTime|null>('/public/next-business-date',{signal:controller.signal}).then(value=>{setData(value);setState('ready');}).catch(()=>{if(!controller.signal.aborted)setState('error');});return()=>controller.abort();},[]);
  if(state==='loading')return <Feedback kind="loading" title="營業日期讀取中…" compact />;
  if(state==='error')return <Feedback kind="error" title="暫時無法讀取營業日期" compact>請稍後重整。</Feedback>;
  const [date,hours] = data?publicBusinessTime(data.startsAt,data.endsAt).split(' '):[];
  return <p className="next-business-date">{data?<><span>{date}</span>{' '}<span>{hours}</span></>:'營業日期籌備中'}</p>;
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

function ReplyDetails({schedule,data}:{schedule:Schedule;data:ScheduleList}) {
 const [expanded,setExpanded]=useState(false);
 return <div className="calendar-history"><button type="button" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?'▾':'▸'} 所有回覆與歷史備註</button>{expanded&&<RepliesTable schedule={schedule} data={data}/>}</div>;
}

export function SchedulesPage({admin=false}:{admin?:boolean}) {
 const session=useSession(),base=admin?'/admin/schedules':'/staff-portal/schedules';
 const [month,setMonth]=useState(()=>businessDay(Date.now()).slice(0,7)),[data,setData]=useState<CalendarMonth|null>(null),[selected,setSelected]=useState<string|null>(null),[staffId,setStaffId]=useState(''),[busy,setBusy]=useState(false),[problem,setProblem]=useState(''),[notice,setNotice]=useState('');
 const calendar=useRef<HTMLDivElement>(null),jumpPending=useRef(false);
 const lock=useRef(false),retry=useRef<{payload:string;id:string}|null>(null);
 useEffect(()=>{const controller=new AbortController();setData(null);setProblem('');setSelected(null);setNotice('');void api<CalendarMonth>(`${base}/calendar?month=${month}`,{signal:controller.signal}).then(setData).catch(e=>{if(!controller.signal.aborted)setProblem(message(e));});return()=>controller.abort();},[base,month]);
 async function load(){setData(await api<CalendarMonth>(`${base}/calendar?month=${month}`));}
 async function change(schedule:Schedule,value:{open:boolean}|{willing:boolean;staffId?:string}) {
  if(lock.current)return;lock.current=true;setBusy(true);setProblem('');setNotice('');
  const body={version:schedule.version,...value},payload=JSON.stringify({id:schedule.id,...body});
  const operationId=retry.current?.payload===payload?retry.current.id:crypto.randomUUID();retry.current={payload,id:operationId};
  try{await api(`${base}/calendar/${schedule.id}`,jsonRequest('PUT',{...body,operationId}));retry.current=null;await load();setNotice('已儲存，月曆與名單已更新。');}
  catch(e){setProblem(message(e)+'；尚未確認儲存，請重新讀取後確認，或以原內容重試。');}
  finally{lock.current=false;setBusy(false);}
 }
 function move(delta:number){const d=new Date(month+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);setMonth(d.toISOString().slice(0,7));setNotice('');}
 const day=data?.days.find(d=>d.date===selected),target=admin?staffId:session?.staffId;
 function dayLabel(d:CalendarDay){return !d.schedules.length?'無場次':d.schedules.some(s=>s.status!=='CANCELLED')?'✓ 營業':'✕ 店休';}
 const today=businessDay(Date.now());
 function focusToday(){const button=calendar.current?.querySelector<HTMLButtonElement>(`[data-calendar-date="${today}"]`);button?.focus({preventScroll:true});button?.scrollIntoView({block:'center',behavior:'auto'});}
 function jumpToday(){if(month===today.slice(0,7))focusToday();else{jumpPending.current=true;setMonth(today.slice(0,7));}}
 useEffect(()=>{if(jumpPending.current&&data?.month===today.slice(0,7)){jumpPending.current=false;focusToday();}},[data,today]);
 return <div className="schedule-management"><header className={admin?'admin-page-heading':'staff-page-heading'}><div><p className="portal-eyebrow">{admin?'館務管理 / 營業規劃':'本人專區 / 出勤回覆'}</p><h1>{admin?'月曆營業規劃':'月曆出勤回覆'}</h1><p>{admin?'安排營業日期，查看店員出勤意願。':'選擇日期，勾選或取消本人願意出勤，即時儲存。'}</p></div></header>
 <section className="calendar-panel" aria-label="月份與日期">
 <div className="schedule-toolbar calendar-toolbar"><div className="calendar-month"><p className="portal-eyebrow">營業月曆 · 台灣時間</p><h2>{month.slice(0,4)} 年 {Number(month.slice(5))} 月</h2></div><div className="calendar-month-controls"><button aria-label="上個月" disabled={busy||month==='2000-01'} onClick={()=>move(-1)}>‹</button><label><span className="calendar-month-label">月份</span><input type="month" min="2000-01" max="2099-12" value={month} disabled={busy} onChange={e=>{if(/^20\d\d-(0[1-9]|1[0-2])$/.test(e.target.value))setMonth(e.target.value);}}/></label><button aria-label="下個月" disabled={busy||month==='2099-12'} onClick={()=>move(1)}>›</button></div><button type="button" className="calendar-jump-today" disabled={busy||!data} onClick={jumpToday}>跳至今天</button><button disabled={busy} onClick={()=>void load().catch(e=>setProblem(message(e)))}>重新讀取</button></div>
 <div className="calendar-guide"><p>21:00～翌日 00:00 <span>· 歸屬開始日</span></p><p><span className="calendar-key">✓ 營業</span><span className="calendar-key is-closed">休 店休</span><span>點日期查看{admin?'名單與管理操作':'名單及本人回覆'}</span></p></div>
 {problem&&<Feedback kind="error">{problem}</Feedback>}{notice&&<Feedback kind="success">{notice}</Feedback>}{!data&&!problem&&<Feedback kind="loading" title="月曆讀取中…"/>}
 {data&&<><div className="business-calendar-week" aria-hidden="true">{weekdays.map(d=><span key={d}>週{d}</span>)}</div><div className="business-calendar" ref={calendar}>{Array.from({length:new Date(month+'-01T00:00:00Z').getUTCDay()},(_,i)=><div className="calendar-blank" key={'blank'+i}/>)}{data.days.map(d=>{
  const hasSchedule=d.schedules.length>0;
  const savedReply=data.replies.some(r=>d.schedules.some(s=>s.id===r.scheduleId)&&r.staffId===session?.staffId);
  const open=d.schedules.some(s=>s.status!=='CANCELLED');
  const own=data.replies.some(r=>d.schedules.some(s=>s.id===r.scheduleId&&s.status!=='CANCELLED')&&r.staffId===session?.staffId&&r.availability==='YES');
  const locked=!d.schedules.some(s=>s.status!=='CANCELLED'&&Date.now()<s.startsAt);
  return <button key={d.date} data-calendar-date={d.date} aria-current={d.date===today?'date':undefined} aria-pressed={selected===d.date} aria-haspopup="dialog" className={'calendar-day '+(open?'is-open':'is-closed')+(d.date===today?' is-today':'')+(selected===d.date?' is-selected':'')} onClick={()=>{setNotice('');setSelected(d.date);setStaffId(data.staff.find(s=>s.employmentStatus==='ACTIVE')?.id??'');}}><span className="calendar-day-number"><strong>{Number(d.date.slice(-2))}</strong><span className="calendar-weekday">週{weekday(d.date)}</span>{d.date===today&&<small>今天</small>}</span><span className="calendar-day-state">{dayLabel(d)}</span><span className="calendar-willing">願意出勤 <b>{d.willing}</b> 人 <span aria-hidden="true">↗</span></span>{!admin&&<span className={'calendar-own '+(own?'is-willing':'')}>{own?'☑ 已勾選':open?'□ 未勾選':!hasSchedule?'— 無場次':savedReply?'— 店休，已保留回覆':'— 店休'}{locked&&<small>{!hasSchedule?'無法回覆':!open?'暫停回覆':'已開始，請聯絡管理者'}</small>}</span>}{d.legacy&&<small className="calendar-legacy">既有場次</small>}</button>;
 })}</div></>}
 <p className="calendar-footnote">{admin?'出勤意願僅供安排人力；薪資使用另外確認的「實際出席」。':'營業開始前可自行修改；開始後請聯絡管理者代填。出勤意願不等於薪資的「實際出席」。'}</p></section>
 {day&&data&&<MenuDialog title={day.date+'（週'+weekday(day.date)+'）'} className="calendar-detail-dialog" initialFocus=".menu-dialog-header button" busy={busy} hasUnsavedChanges={false} close={()=>setSelected(null)}>
 <div className="calendar-detail-summary"><span className="calendar-key" data-closed={!day.schedules.some(s=>s.status!=='CANCELLED')}>{dayLabel(day)}</span><p>願意出勤 <strong>{day.willing}</strong> 人<small>僅計在職店員，非薪資實際出席</small></p></div>
 {!day.schedules.length&&<Feedback kind="info" title="此日期沒有場次">歷史或重疊日期不補建預設場次。</Feedback>}
 {day.legacy&&<Feedback kind="info" title="既有場次資料">逐場保留原時間、回覆與備註；歷史「不確定」不計入願意出勤。</Feedback>}
 {day.schedules.map(s=>{const own=data.replies.find(r=>r.scheduleId===s.id&&r.staffId===target),closed=s.status==='CANCELLED',started=Date.now()>=s.startsAt;
 const willing=data.staff.filter(person=>person.employmentStatus==='ACTIVE'&&data.replies.some(r=>r.scheduleId===s.id&&r.staffId===person.id&&r.availability==='YES'));
 return <section className="schedule-card calendar-session" key={s.id}>
 <header className="calendar-session-heading"><div><h3>{day.legacy?'場次時間':'營業時間'}</h3><p>{taipeiTime(s.startsAt)} ～ {taipeiTime(s.endsAt)}</p></div><span className="calendar-key" data-closed={closed}>{closed?'休 店休':s.status==='PENDING'?'既有候選':'✓ 營業'}</span></header>
 {admin&&<section className="calendar-action-section"><div><h3>營業狀態</h3><p>{closed?'原有回覆已保留，恢復營業後還原。':'有訂單、實際出席或薪資紀錄時，系統會阻擋轉店休。'}</p></div><button className={closed?'':'portal-danger'} disabled={busy} onClick={()=>void change(s,{open:closed})}>{closed?'改為營業':'改為店休'}</button></section>}
 <section className="calendar-reply-section" aria-busy={busy} aria-label={admin?'管理者代填':'本人出勤意願'}><h3>{admin?'管理者代填':'我的出勤意願'}</h3>
 {admin&&<label className="calendar-staff-select">代填店員<select value={staffId} disabled={busy} onChange={e=>setStaffId(e.target.value)}>{data.staff.filter(person=>person.employmentStatus==='ACTIVE').map(person=><option key={person.id} value={person.id}>{person.nickname}</option>)}</select></label>}
 <label className={'checkbox-field calendar-reply-control '+(closed||!admin&&started?'is-locked':'')}><input type="checkbox" checked={own?.availability==='YES'} disabled={busy||!target||closed||!admin&&started} onChange={e=>void change(s,{willing:e.target.checked,...(admin?{staffId}:{})})}/><span>{admin?'代填：願意出勤':'本人願意出勤'}<small>{busy?'儲存中，請稍候…':closed?'店休暫停修改，原回覆保留。':!target?'沒有可回覆的店員綁定。':!admin&&started?'場次已開始，僅管理者可調整。':'勾選／取消即儲存，不需額外送出。'}</small></span></label>
 {own?.availability==='MAYBE'&&<p>歷史回覆：不確定（不計人數）</p>}
 </section>
 <section className="calendar-roster"><h3>願意出勤名單 <span>{closed?0:willing.length} 人</span></h3>{closed?<p>店休不計人數；原有回覆可於下方查看。</p>:willing.length?<ul>{willing.map(person=><li key={person.id}><strong>{person.nickname}</strong><span>{positionNames[person.position]??person.position}</span></li>)}</ul>:<p>尚無在職店員勾選願意出勤。</p>}</section>
 <ReplyDetails schedule={s} data={data}/>
 {admin&&s.version>0&&<div className="calendar-events"><Events id={s.id} staff={data.staff}/></div>}</section>;})}
 {busy&&<Feedback kind="loading" title="正在儲存變更…"/>}{notice&&<Feedback kind="success">{notice}</Feedback>}{problem&&<Feedback kind="error">{problem}</Feedback>}
 </MenuDialog>}
 </div>;
}
