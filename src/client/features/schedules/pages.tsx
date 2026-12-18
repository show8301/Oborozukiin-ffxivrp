import { Feedback } from '../../components/ui/feedback';
import { POSITION_NAMES } from '../../../shared/payroll';
import { useEffect,useState,useId } from 'react';
import type { FormEvent } from 'react';
import { api,jsonRequest,message,RequestError } from '../api';
import { useSession } from '../../layouts/protected';
import { availabilityNames,statusNames,taipeiTime } from '../../../shared/schedules';
import type { Availability,BusinessTime,Schedule,ScheduleEvent,ScheduleList } from '../../../shared/schedules';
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
type Draft = {id:string;startsAt:string;endsAt:string;responseDeadline:string};
function empty(): Draft {return {id:crypto.randomUUID(),startsAt:'',endsAt:'',responseDeadline:''};}
function Creation({onSaved}:{onSaved:()=>Promise<void>}) {
  const [rows,setRows]=useState<Draft[]>([empty()]),[busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  const [retry,setRetry]=useState<{payload:string;id:string}|null>(null);
  async function submit(event:FormEvent) {
    event.preventDefault();if(busy)return;setBusy(true);setProblem('');
    try {
      const entries=rows.map(row=>({id:row.id,startsAt:Date.parse(row.startsAt+':00+08:00'),endsAt:Date.parse(row.endsAt+':00+08:00'),responseDeadline:Date.parse(row.responseDeadline+':00+08:00')}));
      const payload=JSON.stringify(entries);const operationId=retry?.payload===payload?retry.id:crypto.randomUUID();setRetry({payload,id:operationId});
      await api('/admin/schedules',jsonRequest('POST',{operationId,entries}));setRows([empty()]);setRetry(null);await onSaved();
    } catch(error){setProblem(message(error)+'；未確認全部建立成功，請重讀或以原內容重試。時間不可重疊。');}finally{setBusy(false);}
  }
  return <form className="schedule-create" onSubmit={event=>void submit(event)}><h2>批次新增候選日期</h2><p>全部時間以台灣時間輸入，每批最多 10 場，可跨午夜；同日可多場，時間不可重疊。截止只作提醒。</p>
    <fieldset disabled={busy}>{rows.map((row,index)=><div className="schedule-draft" key={row.id}>{(['startsAt','endsAt','responseDeadline'] as const).map((key,i)=><label key={key}>{['開始日期時間','結束日期時間','回覆截止時間'][i]} {index+1}<input type="datetime-local" required min="2000-01-01T00:00" max="2099-12-31T23:59" value={row[key]} onChange={e=>setRows(rows.map(r=>r.id===row.id?{...r,[key]:e.target.value}:r))}/></label>)}<button type="button" disabled={rows.length===1} onClick={()=>setRows(rows.filter(r=>r.id!==row.id))}>移除此列</button></div>)}
    <button type="button" disabled={rows.length>=10} onClick={()=>setRows([...rows,empty()])}>再加一個日期</button> <button>建立候選日期</button></fieldset>{problem&&<Feedback kind="error">{problem}</Feedback>}</form>;
}
function ReplyForm({schedule,data,admin,onSaved,onStart,onBusy=()=>{}}:{schedule:Schedule;data:ScheduleList;admin:boolean;onSaved:()=>Promise<void>;onStart:()=>void;onBusy?:(busy:boolean)=>void}) {
  const groupId=useId();
  const session=useSession();const [staffId,setStaffId]=useState(admin?data.staff[0]?.id??'':session?.staffId??'');
  const current=data.replies.find(r=>r.scheduleId===schedule.id&&r.staffId===staffId);
  const [availability,setAvailability]=useState<Availability>(current?.availability??'MAYBE'),[note,setNote]=useState(current?.note??''),[busy,setBusy]=useState(false),[problem,setProblem]=useState('');
  const [retry,setRetry]=useState<{payload:string;id:string}|null>(null);
  function selectStaff(id:string){setStaffId(id);const reply=data.replies.find(r=>r.scheduleId===schedule.id&&r.staffId===id);setAvailability(reply?.availability??'MAYBE');setNote(reply?.note??'');setProblem('');}
  async function submit(event:FormEvent){event.preventDefault();if(busy)return;onStart();setBusy(true);onBusy(true);setProblem('');try{
    const body={version:schedule.version,availability,note,...(admin?{staffId}:{})};const payload=JSON.stringify(body),operationId=retry?.payload===payload?retry.id:crypto.randomUUID();setRetry({payload,id:operationId});
    await api(`${admin?'/admin':'/staff-portal'}/schedules/${schedule.id}/availability`,jsonRequest('PUT',{...body,operationId}));await onSaved();
  }catch(error){setProblem((error instanceof RequestError&&error.status===409?'版本或場次狀態已變動，請重讀後確認；':'')+message(error)+'；尚未確認儲存。');}finally{setBusy(false);onBusy(false);}}
  return <form className="schedule-reply-form" onSubmit={e=>void submit(e)}><fieldset disabled={busy||!staffId}><legend>{admin?'管理者代填／調整':'本人回覆'}</legend>{admin&&<label>店員<select value={staffId} onChange={e=>selectStaff(e.target.value)}>{data.staff.map(s=><option key={s.id} value={s.id}>{s.nickname} · {positionNames[s.position]??s.position}{s.employmentStatus==='DEPARTED'?'（已離職）':''}</option>)}</select></label>}
    <div className="schedule-reply-controls"><fieldset className="schedule-radio-group"><legend>出勤意願</legend>{Object.entries(availabilityNames).map(([key,label])=><label key={key}><input type="radio" name={groupId} value={key} checked={availability===key} onChange={()=>setAvailability(key as Availability)}/>{label}</label>)}</fieldset>
    <div className="schedule-note-save"><label>備註<input type="text" maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label><button>儲存回覆</button></div></div></fieldset>{problem&&<Feedback kind="error">{problem}</Feedback>}</form>;

}
function eventDescription(event:ScheduleEvent,staff:ScheduleList['staff']) {
  const detail=event.detail;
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
  const names:Record<string,string>={CREATED:'建立候選',CONFIRMED:'確認營業',CANCELLED:'取消營業',REPLY_BY_ADMIN:'管理者代填／調整',REPLY_BY_SELF:'本人回覆'};
  return <><button onClick={()=>{setOpen(true);void load(0);}}>查看異動紀錄</button>{open&&<MenuDialog title="異動紀錄" busy={false} close={()=>setOpen(false)}>{!events&&!problem&&<Feedback kind="loading" title="讀取中…" />}{problem&&<Feedback kind="error">{problem}</Feedback>}{events&&<><ol>{events.map(e=><li key={e.id}>{taipeiTime(e.occurredAt)} · {e.actor} · {names[e.action]??e.action}<p className="schedule-note">{eventDescription(e,staff)}</p></li>)}</ol><button disabled={!offset} onClick={()=>void load(Math.max(0,offset-50))}>較新紀錄</button><button disabled={events.length<50} onClick={()=>void load(offset+50)}>較舊紀錄</button></>}</MenuDialog>}</>;
}
function RepliesTable({schedule,data}:{schedule:Schedule;data:ScheduleList}) {
  const replies=data.replies.filter(r=>r.scheduleId===schedule.id);
  return <div className="schedule-table-wrap"><table><caption>所有店員回覆</caption><thead><tr><th>店員</th><th>職位</th><th>回覆</th><th>備註</th></tr></thead><tbody>{data.staff.map(staff=>{const reply=replies.find(r=>r.staffId===staff.id);return <tr key={staff.id}><th scope="row">{staff.nickname}{staff.employmentStatus==='DEPARTED'?'（已離職）':''}</th><td>{positionNames[staff.position]??staff.position}</td><td>{reply?availabilityNames[reply.availability]:'未回覆'}</td><td className="schedule-note">{reply?.note||'—'}</td></tr>;})}</tbody></table></div>;
}
function ScheduleCard({schedule,data,admin,revision,busy,onSaved,onStart,onDecision}:{schedule:Schedule;data:ScheduleList;admin:boolean;revision:number;busy:boolean;onSaved:()=>Promise<void>;onStart:()=>void;onDecision:(schedule:Schedule,status:'CONFIRMED'|'CANCELLED')=>Promise<void>}) {
  const session=useSession(),[dialog,setDialog]=useState<'reply'|'responses'|null>(null),[saving,setSaving]=useState(false);
  const own=data.replies.find(r=>r.scheduleId===schedule.id&&r.staffId===session?.staffId);
  const writable=schedule.status!=='CANCELLED';
  const responses=new Map(data.replies.filter(r=>r.scheduleId===schedule.id).map(r=>[r.staffId,r.availability]));
  const counts={YES:0,NO:0,MAYBE:0,unanswered:0};
  for(const person of data.staff) counts[responses.get(person.id)??'unanswered']++;
  return <article className="schedule-card">
    <h2>營業日期 {schedule.businessDate}</h2><p>{taipeiTime(schedule.startsAt)} ～ {taipeiTime(schedule.endsAt)}</p><p>{statusNames[schedule.status]} · 回覆截止 {taipeiTime(schedule.responseDeadline)}{schedule.responseDeadline<Date.now()?'（已過提醒時間）':''}</p>
    {admin?<section className="schedule-overview" aria-label="回覆概覽"><div className="schedule-overview-heading"><h3>回覆概覽</h3><button onClick={()=>setDialog('responses')}>檢視回覆狀況</button></div><p>可以{counts.YES}名；無法{counts.NO}名；不確定{counts.MAYBE}名；未回覆{counts.unanswered}名</p></section>:<><div className="schedule-own-status"><p>本人回覆狀態：{own?'已回覆：'+availabilityNames[own.availability]:'未回覆'}</p><button onClick={()=>setDialog('responses')}>檢視回覆狀況</button></div>
      {schedule.status==='PENDING'?<ReplyForm key={`${schedule.version}-${revision}`} schedule={schedule} data={data} admin={false} onSaved={onSaved} onStart={onStart}/>:<p>{schedule.status==='CONFIRMED'?'已確認營業，需由管理者代為調整。':'已取消，無法修改回覆。'}</p>}</>}
    {admin&&<div className="schedule-admin-actions" role="group" aria-label="營業管理操作"><div>{writable&&<button disabled={busy||saving} onClick={()=>setDialog('reply')}>管理者代填</button>}</div><div><Events id={schedule.id} staff={data.staff}/></div><div>{schedule.status==='PENDING'&&<button disabled={busy||saving} onClick={()=>void onDecision(schedule,'CONFIRMED')}>確認營業</button>}</div><div>{writable&&<button className="portal-danger" disabled={busy||saving} onClick={()=>void onDecision(schedule,'CANCELLED')}>取消營業</button>}</div></div>}
    {dialog==='reply'&&<MenuDialog title="管理者代填" busy={saving} close={()=>setDialog(null)}><ReplyForm key={`${schedule.version}-${revision}`} schedule={schedule} data={data} admin onSaved={async()=>{await onSaved();setDialog(null);}} onStart={onStart} onBusy={setSaving}/></MenuDialog>}
    {dialog==='responses'&&<MenuDialog title="所有店員回覆" busy={false} close={()=>setDialog(null)}><RepliesTable schedule={schedule} data={data}/></MenuDialog>}
  </article>;
}
export function SchedulesPage({admin=false}:{admin?:boolean}) {
  const [data,setData]=useState<ScheduleList|null>(null),[history,setHistory]=useState(false),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[problem,setProblem]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const base=admin?'/admin/schedules':'/staff-portal/schedules';
  async function load(){const value=await api<ScheduleList>(`${base}?view=${history?'history':'upcoming'}&offset=${offset}`);setData(value);setRevision(v=>v+1);setProblem('');}
  useEffect(()=>{const controller=new AbortController();setData(null);setNotice('');void api<ScheduleList>(`${base}?view=${history?'history':'upcoming'}&offset=${offset}`,{signal:controller.signal}).then(value=>{setData(value);setProblem('');}).catch(error=>{if(!controller.signal.aborted)setProblem(message(error));});return()=>controller.abort();},[base,history,offset]);
  async function saved(){await load();setNotice('已儲存並重新讀取。');}
  async function decide(schedule:Schedule,status:'CONFIRMED'|'CANCELLED'){
    if(busy||!window.confirm(status==='CONFIRMED'?'確認營業？「可以」者將列為正式出勤名單，店員將無法自行修改。':'取消此場營業？本批不提供重開。'))return;
    setBusy(true);setNotice('');try{await api(`${base}/${schedule.id}/decision`,jsonRequest('POST',{version:schedule.version,operationId:crypto.randomUUID(),status}));await saved();}catch(e){setProblem(message(e)+'；尚未確認變更，請重讀資料。');}finally{setBusy(false);}
  }
  return <div className={'schedule-management '+(admin?'admin-schedules':'staff-schedules')}><header className={admin?'admin-page-heading':'staff-page-heading'}><div><p className="portal-eyebrow">{admin?'館務管理 / 營業規劃':'本人專區 / 出勤回覆'}</p><h1>{admin?'營業日期與出勤管理':'營業日期與出勤回覆'}</h1><p>營業日期依台灣開始日，不在午夜拆場。此處是計畫出勤意願，不是打卡或計薪工時。</p></div></header>
    {admin&&<Creation onSaved={saved}/>}<div className="schedule-toolbar"><button aria-pressed={!history} onClick={()=>{setOffset(0);setHistory(false);}}>目前與未來</button><button aria-pressed={history} onClick={()=>{setOffset(0);setHistory(true);}}>歷史與取消</button><button onClick={()=>{if(window.confirm('重新讀取將捨棄尚未儲存的回覆，是否繼續？'))void load().catch(e=>setProblem(message(e)));}}>重新讀取資料</button></div>
    {notice&&<Feedback kind="success">{notice}</Feedback>}{problem&&<Feedback kind="error">{problem}</Feedback>}{!data&&!problem&&<Feedback kind="loading" title="營業場次讀取中…" />}{data&&<><div className="schedule-list">{data.schedules.map(schedule=><ScheduleCard key={schedule.id} schedule={schedule} data={data} admin={admin} revision={revision} busy={busy} onSaved={saved} onStart={()=>{setNotice('');setProblem('');}} onDecision={decide}/>)}</div>{!data.schedules.length&&<Feedback kind="empty" title="此範圍尚無場次">可切換「目前與未來」或「歷史與取消」查看其他範圍。</Feedback>}<div className="schedule-toolbar"><button disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-50))}>上一頁</button><button disabled={!data.hasMore} onClick={()=>setOffset(offset+50)}>下一頁</button></div></>}
  </div>;
}
