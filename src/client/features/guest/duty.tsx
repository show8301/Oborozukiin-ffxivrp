import { ClosedBoards,ShiftBoard } from './board';
import { useEffect,useState,useRef } from 'react';
import type { DutySlot } from '../../../shared/guest-order';
import { api,jsonRequest,message } from '../api';
import './guest.css';

export function DutyPage(){
 const [slots,setSlots]=useState<DutySlot[]>(),[loading,setLoading]=useState(false);
 const [error,setError]=useState(''),[revision,setRevision]=useState(0);
 const lock=useRef(false);
 useEffect(()=>{
  const controller=new AbortController();
  api<DutySlot[]>('/guest/duty/scenes',{signal:controller.signal})
   .then(data=>{if(!controller.signal.aborted)setSlots(data);})
   .catch(e=>{if(!controller.signal.aborted)setError(message(e));});
  return ()=>controller.abort();
 },[revision]);
 async function change(slot:DutySlot){
  if(lock.current)return;
  const action=!slot.started?'START':slot.accepting?'PAUSE':'RESUME';
  lock.current=true;setLoading(true);setError('');
  try{
   await api('/guest/duty/change',jsonRequest('POST',{schedule:slot.id,version:slot.version,action}));
  }catch(e){setError(message(e));}
  finally{lock.current=false;setLoading(false);setRevision(n=>n+1);}
 }
 return <section className="arrival duty-panel">
  <header className="venue-head"><h1>當班看板</h1>
  <button disabled={loading} onClick={()=>{setError('');setRevision(n=>n+1);}}>更新當班狀態</button></header>
  <p>當班後即可處理茶點。指定服務需另開接單，出席由管理者確認。</p>
  {error&&<p role="alert" className="arrival-error">{error}</p>}
  {!slots&&!error&&<p>正在讀取場次…</p>}
  {slots?.length===0&&<p>目前無可當班場次。</p>}
  <ClosedBoards revision={revision} onChange={()=>setRevision(n=>n+1)}/>
  {slots?.map(slot=><article key={slot.id}>
    <h2>{slot.businessDate} · {new Date(slot.startsAt).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false})}</h2>
    <p className={slot.started?'duty-state on-duty':'duty-state'} role="status">{!slot.started?'尚未當班':'已當班'} · {slot.busy?'已有服務單占用':'目前未占用'} · {slot.accepting?'已開放接單':slot.version>1?'已暫停接單':'尚未開放接單'}</p>
    {!slot.willing&&<p>這場尚未回覆願意出勤，請洽管理者核對。</p>}
    {!slot.available&&<p>目前資料未公開，可當班協助茶點，無法開放指定服務。</p>}
    {slot.busy&&<p>未收款前不再接新單。手動暫停在本單結束後仍有效。</p>}
    <button className={slot.accepting?'pause':'accent'} disabled={loading||(!slot.accepting&&(!slot.willing||slot.started&&!slot.available))}
     onClick={()=>void change(slot)}>{!slot.started?'開始當班':slot.accepting?'暫停指定接單':slot.version===1?'開放指定接單':'恢復指定接單'}</button>
    {slot.started&&slot.willing&&<ShiftBoard schedule={slot.id} revision={revision} onChange={()=>setRevision(n=>n+1)}/>}
  </article>)}
 </section>;
}
