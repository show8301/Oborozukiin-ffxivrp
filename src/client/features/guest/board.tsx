import {useEffect,useRef,useState} from 'react';
import type {BoardPage,BoardScene,BoardTicket,Recallable,TicketState} from '../../../shared/guest-order';
import {api,jsonRequest,message,RequestError} from '../api';
import './guest.css';
import './board.css';

const money=(n:number)=>n.toLocaleString('en-US')+' Gil';
const clock=(t:number)=>new Date(t).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
const labels:Record<TicketState,string>={
 PENDING:'待接單',ACCEPTED:'已接單 · 待收款',PAID:'已收款',REJECTED:'已拒單',
 WITHDRAWN:'已撤回',CANCELLED:'已取消',VOIDED:'已作廢'
};
const actions={REQUEST:'申請整單作廢',DENY:'駁回申請',APPROVE:'核准作廢',DIRECT:'直接作廢',ACCEPT:'整單接單',REJECT:'拒絕整單',COLLECT:'確認收款完成'};
const conflict='這張單的狀態或你的權限已變更，請先核對最新資料。';

export function Recall({ticket,reload}:{ticket:Pick<Recallable,'id'|'version'>;reload:()=>void}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function undo(){
  if(lock.current||!window.confirm('撤回第 '+ticket.id.slice(0,8)+' 號整張待接單？同次送出的其他單仍保留。'))return;
  lock.current=true;setBusy(true);setError('');
  try{await api('/guest/withdraw',jsonRequest('POST',{id:ticket.id,version:ticket.version}));reload();}
  catch(e){setError(e instanceof RequestError&&e.status===409?'已被接手或狀態改變，請更新訂單狀態。':message(e));}
  finally{lock.current=false;setBusy(false);}
 }
 return <><button disabled={busy} onClick={()=>void undo()}>撤回待接單</button>{error&&<p role="alert">{error}</p>}</>;
}

export function SupervisorBoard(){
 const [slots,setSlots]=useState<BoardScene[]>(),[id,setId]=useState(''),[error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  api<BoardScene[]>('/guest/board/scenes',{signal:controller.signal}).then(rows=>{
   if(controller.signal.aborted)return;
   setSlots(rows);setId(old=>rows.some(r=>r.id===old)?old:rows[0]?.id??'');
  }).catch(e=>{if(!controller.signal.aborted)setError(message(e));});
  return ()=>controller.abort();
 },[revision]);
 return <section className="arrival duty-panel board-admin">
  <header className="venue-head">
   <h1>場次訂單與作廢審核</h1>
   <button onClick={()=>{setError('');setRevision(n=>n+1);}}>更新場次</button>
  </header>
  {error&&<p role="alert">{error}</p>}
  {!slots?.length?<p>{slots?'尚無場次。':'正在載入…'}</p>:
   <label>選擇營業場次<select value={id} onChange={e=>setId(e.target.value)}>
    {slots.map(slot=><option key={slot.id} value={slot.id}>{slot.businessDate} · {clock(slot.startsAt)} · {slot.stopped?'已停止點餐':'營業中'}</option>)}
   </select></label>}
  <p><a href="/admin/orders">消費紀錄與客人歷史</a></p>
  <Closing onStop={()=>setRevision(n=>n+1)} revision={revision}/>
  {id&&<ShiftBoard key={id} schedule={id} revision={revision} readOnly/>}
 </section>;
}

function Summary({row}:{row:BoardTicket}){
 return <>
  <p className="ticket-person">{row.consumer}</p>
  {row.consumer!==row.operator&&<small>代點人 {row.operator}</small>}
  <ul>{row.lines.map((line,i)=><li key={i}>
   <strong>{line.name}</strong><span>{money(line.unitPrice)} × {line.quantity} {line.unitLabel} ＝ {money(line.unitPrice*line.quantity)}</span>
  </li>)}</ul>
  <p className="ticket-total">整單合計 {money(row.total)}</p>
 </>;
}

export function ShiftBoard({schedule,revision,onChange,readOnly=false}:{
 schedule:string;revision:number;onChange?:()=>void;readOnly?:boolean
}){
 const [page,setPage]=useState<BoardPage>(),[offset,setOffset]=useState(0);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [stamp,setStamp]=useState(0);
 const [selection,setSelection]=useState<{row:BoardTicket;action:keyof typeof actions}>();
 const [filter,setFilter]=useState<'ALL'|'WORK'|'TEA'|'SERVICE'|'HISTORY'>('ALL');
 const [reason,setReason]=useState('');
 const [reviews,setReviews]=useState(false);
 const [phrase,setPhrase]=useState('');
 const lock=useRef(false);
 const modal=useRef<HTMLDialogElement>(null);
 const cancelButton=useRef<HTMLButtonElement>(null);
 const anchor=useRef<HTMLButtonElement|null>(null);
 const title=useRef<HTMLHeadingElement>(null);
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setPage(undefined);setStamp(0);setError('');
  api<BoardPage>('/guest/board/list?schedule='+encodeURIComponent(schedule)+'&offset='+offset+(reviews?'&pending=1':''),{signal:controller.signal})
   .then(data=>{if(!controller.signal.aborted){setPage(data);setStamp(Date.now());}})
   .catch(e=>{if(!controller.signal.aborted)setError(message(e));});
  return ()=>controller.abort();
 },[schedule,revision,offset,attempt,reviews]);
 useEffect(()=>{
  if(selection&&!modal.current?.open){
   modal.current?.showModal();
   cancelButton.current?.focus();
  }
 },[selection]);
 function reload(){
  setNotice('');if(onChange)onChange();else setAttempt(n=>n+1);
 }
 function close(){
  modal.current?.close();setSelection(undefined);
  if(anchor.current?.isConnected)anchor.current.focus();
  else title.current?.focus();
 }
 async function change(){
  if(lock.current||!selection)return;
  const {row,action}=selection;
  lock.current=true;setBusy(true);setNotice('');setError('');
  try{
   if(action==='REQUEST'||action==='DENY'||action==='APPROVE'||action==='DIRECT'){
    await api('/guest/board/void',jsonRequest('POST',{id:row.id,version:row.version,action,reason}));
    setNotice(row.id.slice(0,8)+' · '+actions[action]+'成功');
    return;
   }
   await api('/guest/board/change',jsonRequest('POST',{id:row.id,version:row.version,action}));
   setNotice(row.id.slice(0,8)+' · '+(action==='ACCEPT'?'已接單，送達或完成服務後再確認實收。':
    action==='COLLECT'?'已確認收款 '+money(row.total)+'。':'已拒單，其他單不受影響。'));
  }catch(e){
   setNotice(e instanceof RequestError&&e.status===409?conflict:'操作結果尚未確認，請先查閱狀態。'+message(e));
  }finally{
   lock.current=false;setBusy(false);close();if(onChange)onChange();else setAttempt(n=>n+1);
  }
 }
 function control(row:BoardTicket,action:keyof typeof actions){
  return <button disabled={busy} className={action==='ACCEPT'||action==='COLLECT'?'accent':action==='DENY'?'secondary':'danger'} onClick={e=>{
   anchor.current=e.currentTarget;setReason("");setSelection({row,action});
  }}>{action==='ACCEPT'?'接單':action==='REJECT'?'拒單':action==='COLLECT'?'確認實收':actions[action]}</button>;
 }
 const rows=page?.tickets??[];
 const list=rows.filter(row=>{
  const work=['PENDING','ACCEPTED'].includes(row.state);
  if(filter==='WORK'&&!work||filter==='HISTORY'&&work||filter==='SERVICE'&&!row.service||filter==='TEA'&&row.service)return false;
  const key=phrase.trim().toLowerCase();
  return [row.id,row.receipt,row.consumer,row.operator,row.group,row.provider,row.acceptedBy].some(v=>v?.toLowerCase().includes(key));
 });
 return <section className="shift-board" aria-label="當班看板">
  <div className="shift-board-head">
   <h2 tabIndex={-1} ref={title}>{readOnly?'訂單明細':'現場訂單'}</h2>
   <button disabled={busy} onClick={reload}>更新看板</button>
  </div>
  <p>{readOnly?'管理者查詢與作廢審核':'全場茶點與指名我的服務'}{stamp?' · 最後更新 '+clock(stamp):''}</p>
  {page&&<div className="board-counts">
   <span>本頁 {rows.length} 單</span>
   <strong>待接 {rows.filter(r=>r.state==='PENDING').length}</strong>
   <strong>待收款 {rows.filter(r=>r.state==='ACCEPTED').length}</strong>
   {readOnly&&<strong>作廢待審 {rows.filter(r=>r.pending).length}</strong>}
  </div>}
  <div className="board-tools">
   {readOnly&&<button aria-pressed={reviews} onClick={()=>{setOffset(0);setPhrase('');setFilter('ALL');setReviews(!reviews);}}>{reviews?'返回全部訂單':'只看作廢待審'}</button>}
   <label>本頁篩選<select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}>
    <option value="ALL">全部訂單</option><option value="WORK">待接與待收款</option>
    <option value="SERVICE">指定服務</option><option value="TEA">茶點</option><option value="HISTORY">已處理</option>
   </select></label>
   <label>尋找本頁訂單<input value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="角色、團號、負責人或單號"/></label>
  </div>
  {notice&&<p className="board-notice" role="status">{notice}</p>}
  {error&&<p className="arrival-error" role="alert">{error}</p>}
  {!page&&!error&&<p>查詢訂單中…</p>}
  {page&&!list.length&&<p>{rows.length?'此頁沒有符合條件的訂單。':'本頁目前沒有訂單。'}</p>}
  <div className="board-list">{list.map(row=><article className={'shift-ticket state-'+row.state+(row.pending?' needs-review':'')} key={row.id}>
   <div className="shift-top"><strong>{row.service?'指定服務 · '+row.provider:'茶點'}</strong>
    <span>{row.pending?labels[row.state]+' · 作廢待審':labels[row.state]}</span></div>
   <small>{clock(row.submittedAt)} · 單號 {row.id.slice(0,8)} · 團號 {row.group}</small>
   <Summary row={row}/>
   {row.acceptedBy&&<p>接單人 {row.acceptedBy} {row.acceptedAt&&clock(row.acceptedAt)}</p>}
   {row.collectedBy&&<p>收款確認人 {row.collectedBy} {row.collectedAt&&clock(row.collectedAt)}</p>}
   {row.reason&&<p>拒單原因 {row.reason}</p>}
   {row.receipt&&<small>成交單 {row.receipt}</small>}
   {row.history.map((item,i)=><p key={i}>{new Date(item.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})} · {item.by} · {({
    VOID_REQUEST:'申請',VOID_APPROVE:'核准',VOID_DENY:'駁回',VOID_DIRECT:'作廢',VOID_REVIEW:'審核'
   } as Record<string,string>)[item.action]} {item.reason}</p>)}
   {(row.state==='ACCEPTED'||row.state==='PAID')&&<>
    {readOnly&&<div className="ticket-actions ticket-review">
     {row.pending?<>{control(row,'APPROVE')}{control(row,'DENY')}</>:control(row,'DIRECT')}
    </div>}
    {!readOnly&&!page?.isAdmin&&row.canOperate&&!row.pending&&
     <div className="ticket-actions ticket-request">{control(row,'REQUEST')}</div>}
   </>}
   {!readOnly&&row.canOperate&&!row.pending&&<>
    {row.state==='PENDING'&&<div className="ticket-actions">{control(row,'ACCEPT')}{control(row,'REJECT')}</div>}
    {row.state==='ACCEPTED'&&<div className="ticket-actions">{control(row,'COLLECT')}</div>}
   </>}
  </article>)}</div>
  {(offset>0||page?.hasMore)&&<div className="ticket-actions">
   <button disabled={!offset||busy} onClick={()=>setOffset(n=>n-50)}>上一頁</button>
   <button disabled={!page?.hasMore||busy} onClick={()=>setOffset(n=>n+50)}>下一頁</button>
  </div>}
  <dialog ref={modal} aria-labelledby={'action-'+schedule} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
   {selection&&<>
    <h2 id={'action-'+schedule}>{actions[selection.action]}</h2>
    <p>{selection.row.service?'指定服務':'茶點'} · {selection.row.id.slice(0,8)} · {clock(selection.row.submittedAt)}</p>
    <Summary row={selection.row}/>
    {['REQUEST','DIRECT','DENY','APPROVE'].includes(selection.action)?<>
      <p>{selection.row.state==='PAID'?'核准或直接作廢會沖銷整筆成交，並調整消費、雙榜與薪資。':'核准或直接作廢將取消整張單並解除占用。'}</p>
      {selection.action==='APPROVE'?<p>申請原因：{selection.row.history.at(-1)?.reason}</p>:
       <label>{selection.action==='DENY'?'駁回':'作廢'}原因（必填）<textarea required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    </>:<p>{selection.action==='COLLECT'?
     (selection.row.service?'請確認服務已全數完成，並已收到以上金額。':'請確認茶點已送達，並已收到以上金額。')+' 即使由他人代付，消費仍歸原客人。':
     selection.action==='REJECT'?'此單將直接結束。其他訂單不受影響。':'接手後客人將不能自行撤回，店員仍維持占用至收款完成。'}</p>}
    <button className={['ACCEPT','COLLECT'].includes(selection.action)?'accent':'danger'} disabled={busy||(["DIRECT","REQUEST","DENY"].includes(selection.action)&&!reason.trim())} onClick={()=>void change()}>{busy?'處理中…':actions[selection.action]}</button>
    <button ref={cancelButton} disabled={busy} onClick={close}>返回看板</button>
   </>}
  </dialog>
 </section>;
}

export function Closing({revision,onStop}:{revision:number;onStop:()=>void}){
 const [rows,setRows]=useState<import('../../../shared/guest-order').ClosingScene[]>();
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  const c=new AbortController();
  api<import('../../../shared/guest-order').ClosingScene[]>('/guest/desk/closing',{signal:c.signal})
   .then(data=>{if(!c.signal.aborted)setRows(data);})
   .catch(e=>{if(!c.signal.aborted)setError(message(e));});
  return ()=>c.abort();
 },[revision]);
 async function stop(r:BoardScene){
  if(busy||!window.confirm(r.businessDate+' '+clock(r.startsAt)+' 停止點餐？入場與新送單將關閉，既有訂單仍可接單與收款。此操作無法撤銷。'))return;
  setBusy(true);setError('');
  try{await api('/guest/desk/stop',jsonRequest('POST',{schedule:r.id}));onStop();}
  catch(e){setError(message(e));}
  finally{setBusy(false);}
 }
 return <details className="shift-close"><summary>收場核對與停止點餐</summary>
  <button disabled={busy} onClick={onStop}>更新收場清單</button>
  {error&&<p role="alert">{error}</p>}
  {rows?.length===0&&<p>尚無入場或當班紀錄。</p>}
  {rows?.map(r=><article key={r.id}>
   <strong>{r.businessDate} · {clock(r.startsAt)} · {r.stopped?'已停點':'營業中'}</strong>
   <p>入場 {r.seats} 人 · 待接 {r.waiting} 單 · 待收款 {r.unpaid} 單</p>
   {!r.stopped&&<button className="danger" disabled={busy} onClick={()=>void stop(r)}>停止點餐</button>}
  </article>)}
 </details>;
}

export function ClosedBoards({revision,onChange}:{revision:number;onChange:()=>void}){
 const [rows,setRows]=useState<BoardScene[]>([]),[id,setId]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  const c=new AbortController();
  api<BoardScene[]>('/guest/board/scenes',{signal:c.signal}).then(data=>{
   if(!c.signal.aborted)setRows(data.filter(r=>r.stopped));
  }).catch(e=>{if(!c.signal.aborted)setError(message(e));});
  return ()=>c.abort();
 },[revision]);
 return <>{error&&<p role="alert">{error}</p>}{rows.length>0&&<>
  <label>已停止點餐場次<select value={id} onChange={e=>setId(e.target.value)}>
   <option value="">查詢原場次及追款</option>
   {rows.map(r=><option key={r.id} value={r.id}>{r.businessDate} · {clock(r.startsAt)}</option>)}
  </select></label>
  {id&&<ShiftBoard key={id} schedule={id} revision={revision} onChange={onChange}/>}
 </>}</>;
}
