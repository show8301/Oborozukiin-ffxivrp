import {guestEnabled,type Mode} from '../../../shared/cutover';
import {useSession} from '../../layouts/protected';
import {Closing} from './board';
import { Recall } from './board';
import type {Recallable} from '../../../shared/guest-order';
import {GuestCart} from './ordering';
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { useNavigate } from 'react-router';
import { SEAT_FEE, SERVERS, type Server } from '../../../shared/pos';
import { api, jsonRequest, message, RequestError } from '../api';
import './guest.css';
import '../../pages/public/public-fonts.css';
import './guest-night.css';

type Person={characterName:string;server:Server};
type Scene={id:string;businessDate:string;startsAt:number;endsAt:number};
type Registration=Person & {code?:string|null;entry:null|{
 id:string;generation:number;amount:number;paidAt:number;status:string;used:boolean;
}};
type Visitor=Person & {id:string;businessDate:string;returning:boolean;group:string|null;
 delegated:Recallable[];tickets:{id:string;version:number;submittedAt:number;canWithdraw:boolean;lines:{name:string;quantity:number;unitPrice:number;unitLabel?:string;staffName?:string}[];total:number;state:string}[]};
const money=(amount:number)=>amount.toLocaleString('en-US')+' Gil';
const time=(stamp:number)=>new Date(stamp).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false});
const base='/guest/';
function explain(error:unknown){
 if(error instanceof RequestError&&error.status===429)return '嘗試次數過多，請稍候一分鐘再試。';
 return message(error);
}
function Copy({value,label}:{value:string;label:string}){
 const ref=useRef<HTMLInputElement>(null);
 const [info,setInfo]=useState('');
 const group=label==='團號';
 const [copied,setCopied]=useState(0);
 useEffect(()=>{
  if(!copied)return;
  const timer=window.setTimeout(()=>setCopied(0),1800);
  return ()=>window.clearTimeout(timer);
 },[copied]);
 return <div className="arrival-copy"><input ref={ref} readOnly aria-label={label} onFocus={e=>e.target.select()} value={value}/>
 <button type="button" onClick={async()=>{
  try{await navigator.clipboard.writeText(value);setInfo('');if(group)setCopied(n=>n+1);else setInfo('已複製');}
  catch{setCopied(0);ref.current?.select();setInfo('請長按或使用鍵盤複製');}
 }}><span key={copied} aria-live="polite" className={group?(copied?'group-feedback copied':'group-feedback'):undefined}>{copied?'已複製':'複製'+label}</span></button>{info&&<small role="status">{info}</small>}</div>;
}

export function AdmissionDesk(){
 const paused=useSession()?.orderMode==='RECOVERY';
 const [slots,setSlots]=useState<Scene[]>([]),[schedule,setSchedule]=useState('');
 const [name,setName]=useState(''),[server,setServer]=useState<Server>(SERVERS[0]);
 const [hits,setHits]=useState<Person[]>([]),[result,setResult]=useState<Registration>();
 const [problem,setProblem]=useState(''),[busy,setBusy]=useState(false);
 const [loaded,setLoaded]=useState(false),[revision,setRevision]=useState(0);
 const lock=useRef(false);
 const input=useRef<HTMLInputElement>(null);
 const resultTitle=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(result)resultTitle.current?.focus();
 },[result]);
 function reset(){
  setResult(undefined);setHits([]);setProblem('');
 }
 useEffect(()=>{
  const controller=new AbortController();
  api<Scene[]>(base+'desk/schedules',{signal:controller.signal}).then(rows=>{
   if(controller.signal.aborted)return;
   setSlots(rows);setSchedule(rows[0]?.id??'');setLoaded(true);
  }).catch(error=>{if(!controller.signal.aborted)setProblem(message(error));});
  return ()=>controller.abort();
 },[revision]);
 const entry=result?.entry;
 async function run(action:'search'|'check'|'issue'|'reissue',person?:Person){
  if(lock.current||!schedule)return;
  const who=person??{characterName:name.trim(),server};
  if(!who.characterName){setProblem('請先輸入角色名稱。');return;}
  if(action==='issue'&&!window.confirm('確認已收取 '+who.characterName+'（'+who.server+'）的席料 '+money(SEAT_FEE)+'？'))return;
  if(action==='reissue'&&!window.confirm('已核對角色名稱與伺服器？補發會撤銷原裝置及舊碼，免再收席料。'))return;
  lock.current=true;setBusy(true);setProblem('');setResult(undefined);setHits([]);
  try{
   if(action==='search'){
    const rows=await api<Person[]>(base+'desk/customers?q='+encodeURIComponent(who.characterName));
    setHits(rows);
    if(!rows.length)setProblem('查無舊客，可選擇伺服器後檢查入場紀錄。');
   }else{
    const extra=action==='reissue'?{id:entry?.id,generation:entry?.generation}:action==='issue'?{received:SEAT_FEE}:{};
    const response=await api<Registration>(base+'desk/'+action,jsonRequest('POST',{...who,schedule,...extra}));
    setResult(response);setName(response.characterName);setServer(response.server);
   }
  }catch(error){setProblem(action==='issue'||action==='reissue'?'請先重新查重，核對是否已收款。'+explain(error):explain(error));}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="arrival arrival-desk">
  <header className="venue-head">
   <h1>櫃檯入場</h1>
   <a href="/order" target="_blank" rel="noreferrer">客人點餐 ↗</a>
  </header>
  {problem&&<p className="arrival-error" role="alert">{problem}</p>}
  {paused?<p role="status">暫停入場與送單。既有訂單請由當班看板接續處理。</p>:!loaded||!slots.length?<div><p>{loaded?'目前沒有可入場的營業場次。':'正在核對營業場次…'}</p><button onClick={()=>{reset();setRevision(r=>r+1);}}>重新查詢</button></div>:
   <div className="arrival-columns">
   <form onSubmit={e=>{e.preventDefault();void run('check');}}>
    <h2>查詢客人</h2>
    <p>每人每場席料 {money(SEAT_FEE)}，同場再入免收。</p>
    <fieldset disabled={busy}>
     <label>營業場次<select value={schedule} onChange={e=>{reset();setSchedule(e.target.value);}}>
      {slots.map(s=><option key={s.id} value={s.id}>{s.businessDate} {time(s.startsAt)} 開始</option>)}
     </select></label>
     <label>角色名稱<input ref={input} value={name} required maxLength={100} autoComplete="off" onChange={e=>{reset();setName(e.target.value);}}/></label>
     <label>伺服器<select value={server} onChange={e=>{reset();setServer(e.target.value as Server);}}>{SERVERS.map(s=><option key={s}>{s}</option>)}</select></label>
     <div className="arrival-actions"><button type="button" onClick={()=>void run('search')}>搜尋舊客</button><button className="accent" type="submit">查詢入場紀錄</button></div>
     {hits.map(p=><button type="button" key={p.characterName+':'+p.server} onClick={()=>void run('check',p)}>{p.characterName} ＠ {p.server}</button>)}
    </fieldset>
   </form>
   <section aria-live="polite" className="desk-result">
    <h2 ref={resultTitle} tabIndex={-1}>入場核對</h2>
    {!result?<p>{busy?'正在核對…':'請先查詢入場紀錄。'}</p>:<>
     <p className="desk-person">{result.characterName} ＠ {result.server}</p>
     {!entry?<><p>首次入場 · 尚未收款</p><strong>{money(SEAT_FEE)}</strong>
      <button type="button" className="accent" disabled={busy} onClick={()=>void run('issue')}>確認收款並發碼</button></>:<>
      <p>本場已收款 · {time(entry.paidAt)} · {money(entry.amount)}</p>
      {entry.status!=='COMPLETED'?<p>原交易已作廢，請交由管理者核對。</p>:result.code?
       <div key={result.code}><p>一次性入場碼</p><Copy value={result.code} label="入場碼"/><p>請客人開啟 <a href="/order" target="_blank" rel="noreferrer">/order</a>，僅私下交付本人。</p></div>:
       <><p>{entry.used?'原碼已使用':'原碼尚未使用'}，再入免收。</p><button disabled={busy} onClick={()=>void run('reissue')}>免收席料，補發入場碼</button></>}
     </>}
     <button type="button" disabled={busy} onClick={()=>{reset();setName('');input.current?.focus();}}>下一位客人</button>
    </>}
   </section></div>}
  <Closing revision={revision} onStop={()=>{reset();setRevision(r=>r+1);}}/>
 </section>;
}

const states:Record<string,string>={PENDING:'待接單',ACCEPTED:'已接單',REJECTED:'已拒絕',WITHDRAWN:'已撤回',CANCELLED:'已取消',PAID:'已收款',VOIDED:'已作廢'};
export function GuestOrder(){
 const navigate=useNavigate();

 const [mode,setMode]=useState<Mode>();
 const [visitor,setVisitor]=useState<Visitor|null>();
 const [problem,setProblem]=useState(''),[busy,setBusy]=useState(false),[input,setInput]=useState('');
 const [retry,setRetry]=useState(0);
 const lock=useRef(false);
 const entry=useRef<HTMLElement>(null);
 const field=useRef<HTMLInputElement>(null);
 const [fieldError,setFieldError]=useState('');
 const leaving=useRef<Promise<unknown>|null>(null);

 function reportInput(reason:string){
  setFieldError(reason);
  const control=field.current;
  if(!control)return;
  control.focus();
  control.select();
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   const target=control.closest('.code-strip')??control;
   target.getAnimations().filter(a=>a.id==='entry-error').forEach(a=>a.cancel());
   target.animate([0,-6,5,-3,2,0].map(x=>({transform:'translateX('+x+'px)'})),
    {id:'entry-error',duration:320,easing:'ease-in-out'});
  }
 }
 function edit(value:string){
  setInput(value);
  setFieldError('');
  setProblem('');
 }

 useEffect(()=>{
  const controller=new AbortController();
  const load=async()=>{
   try{
    setProblem('');
    const current=await api<Mode>(base+'availability',{signal:controller.signal});
    if(controller.signal.aborted)return;
    setMode(current);
    if(!guestEnabled(current)){setVisitor(null);return;}
    const me=await api<Visitor|null>(base+'me',{signal:controller.signal});
    if(controller.signal.aborted)return;
    // Refresh the session while the previous view leaves. Never delay the request.
    if(leaving.current)await leaving.current;
    if(controller.signal.aborted)return;
    const canonical=me?.group?'/order/'+me.group:'/order';
    if(location.pathname!==canonical)navigate(canonical,{replace:true});
    setVisitor(me);setInput('');setFieldError('');
   }catch(e){
    if(!controller.signal.aborted){
     if(leaving.current)setVisitor(undefined);
     setProblem(explain(e));
    }
   }finally{
    if(!controller.signal.aborted&&leaving.current){
     leaving.current=null;lock.current=false;setBusy(false);setInput('');
    }
   }
  };
  const refresh=(event:PageTransitionEvent)=>{if(event.persisted&&!lock.current){setVisitor(undefined);void load();}};
  void load();
  window.addEventListener('pageshow',refresh);
  return ()=>{controller.abort();window.removeEventListener('pageshow',refresh);};
 },[navigate,retry]);
 async function act(action:'verify'|'confirm'|'leave'){
  if(lock.current)return;
  lock.current=true;setBusy(true);setProblem('');setFieldError('');
  try{
   const payload=action==='verify'?{code:input.trim()}:action==='confirm'?{id:visitor?.id,group:input.trim()}:{};
   await api(base+action,jsonRequest('POST',payload));
   const panel=entry.current;
   if(!panel)return;
   if(action==='leave'){
    setVisitor(undefined);setInput('');
   }else{
    panel.dataset.journey=action;
    // The exit animation ends when the digits have settled or both doors meet.
    const animations=panel.querySelector('.arrival')?.getAnimations?.()??[];
    leaving.current=Promise.allSettled(animations.map(a=>a.finished));
   }
   setRetry(n=>n+1);
  }catch(e){
   if(e instanceof RequestError&&e.status===403){
    setVisitor(null);setInput('');navigate('/order',{replace:true});
    setProblem('入場授權已失效，請洽櫃檯重新核對。');
   }else if(action==='verify'&&e instanceof RequestError&&e.code==='INVALID_CREDENTIALS'){
    reportInput('入場碼無效或已使用，請重新輸入或請櫃檯補發。');
   }else if(action==='confirm'&&input.trim()&&!visitor?.returning&&e instanceof RequestError&&e.status===409){
    reportInput('找不到同場團號，請核對朋友的團號，或留空自行開單。');
   }else setProblem(explain(e));
  }finally{
   if(!leaving.current){lock.current=false;setBusy(false);}
  }
 }
 const due=visitor?.tickets.filter(t=>t.state==='PENDING'||t.state==='ACCEPTED')??[];
 const heading=useRef<HTMLHeadingElement>(null);
 const stage=visitor===undefined?'loading':visitor?.group?'menu':visitor?'identity':'verify';
 const previousStage=useRef(stage);
 useLayoutEffect(()=>{
  const panel=entry.current;
  if(!panel)return;
  if(!busy){
   const journey=panel.dataset.journey;
   delete panel.dataset.journey;
   if(journey==='verify'&&stage==='identity')panel.dataset.enter='identity';
   else if(journey==='confirm'&&stage==='menu')panel.dataset.enter='menu';
   else if(stage!=='menu')delete panel.dataset.enter;
  }
  if(stage==='loading')return;
  if(previousStage.current!=='loading'&&previousStage.current!==stage)heading.current?.focus();
  previousStage.current=stage;
 },[stage,busy]);
 if(mode&&!guestEnabled(mode))return <main className="guest-entry"><section className="arrival">
  <h1>自助點餐尚未開放</h1><p>請向現場店員點餐。</p><a href="/">返回首頁</a>
 </section></main>;
 const errorLine=<span id="entry-feedback" className="entry-feedback" role="alert">{fieldError}</span>;
 const fieldProps={
  ref:field,readOnly:busy,'aria-invalid':!!fieldError,
  'aria-describedby':fieldError?'entry-feedback':undefined,
  onInvalid:(event:SyntheticEvent<HTMLInputElement>)=>{
   event.preventDefault();
   reportInput(visitor?'團號需為六碼英數，至少含一個英文字母。':'請輸入完整的六位數入場碼。');
  }
 };
 return <main ref={entry} className={'guest-entry step-'+stage}>
  <div className="order-doors" aria-hidden="true"><span/><span/></div>
  <header className="guest-heading">
   <span><img src="/brand/ozi-logo.png" width="64" height="64" alt=""/>朧月館</span>
   <div>{visitor?.businessDate&&<time dateTime={visitor.businessDate}>{visitor.businessDate}</time>}<a href="/" target="_blank" rel="noopener noreferrer" aria-label="返回首頁（另開分頁）">返回首頁 ↗</a></div>
  </header>
  <section className={visitor?.group?"arrival ordering-panel":"arrival"}>
  <h1 key={stage} tabIndex={-1} ref={heading}>{visitor?.group?'點餐':visitor?'確認角色身分':visitor===null?'入場驗證':'客人自助點餐'}</h1>
  {problem&&<p className="arrival-error" role="alert">{problem}</p>}
  {mode==='RECOVERY'&&<p role="status">暫停入場與新點餐，已送出的訂單會保留。<button onClick={()=>setRetry(n=>n+1)}>重新確認</button></p>}
  {mode==='RECOVERY'&&!visitor?.group?null:visitor===undefined? <><p role="status">正在確認入場狀態…</p>{problem&&<button onClick={()=>{setProblem('');setRetry(n=>n+1);}}>重試</button>}</>:
  !visitor?<form onSubmit={e=>{e.preventDefault();void act('verify');}}>
   <p>請輸入櫃檯交付的六位數入場碼。</p>
   <label className="passcode">
    <span className="code-label">入場碼</span>
    <span className="code-strip">
     <span className="code-lines" aria-hidden="true">
      {Array.from({length:6},(_,i)=><span key={i} data-digit={busy?input[i]:undefined} className={input.length>i?'filled':''}/>)}
     </span>
     <input {...fieldProps} title="請輸入六位數入場碼" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" enterKeyHint="go" value={input} onChange={e=>edit(e.target.value.replace(/[^0-9]/g,''))}/>
    </span>
    {errorLine}
   </label>
   <button className="accent" disabled={busy}>驗證入場碼</button>
  </form>:<>
   <h2 className="guest-person">{visitor.group&&<small>貴客{' '}</small>}{visitor.characterName} ＠ {visitor.server}</h2>
   {!visitor.group?<form onSubmit={e=>{e.preventDefault();void act('confirm');}}>
    {visitor.returning?<p>核對後將回到原團，保留原本的訂單。</p>:
     <label className="group-line">團號（選填）<input {...fieldProps} value={input} autoCapitalize="characters" spellCheck={false} pattern="(?=.*[A-Z])[A-Z0-9]{6}" title="六碼大寫英數，至少含一個英文字母" autoComplete="off" placeholder="輸入團號" onChange={e=>edit(e.target.value.trim().toUpperCase())}/>{errorLine}<small>自行開單請留空；加入朋友訂單請填寫團號</small></label>}
    <button className="accent" disabled={busy}>{visitor.returning?'確認身分並回原團':input.trim()?'加入朋友訂單':'自行開單'}</button>
    <button disabled={busy} type="button" onClick={()=>void act('leave')}>身分不符，返回驗碼</button>
    <small>若登記資料有誤，請櫃檯核對後補發新碼。</small>
   </form>:<>
    <Copy value={visitor.group} label="團號"/>
    {mode==='LIVE'&&<GuestCart key={visitor.id} entry={visitor.id} refresh={()=>setRetry(n=>n+1)}/>}
    {visitor.delegated.length>0&&<section className="guest-delegated"><h3>我替團員送出的待接單</h3>
     <p>只列出你可撤回的單，不計入本人金額。</p>
     {visitor.delegated.map(row=><article key={row.id}>
      <p>{row.consumer} · {row.service?'服務 · '+row.provider:'茶點'} · {money(row.total)} · {time(row.submittedAt)} · {row.id.slice(0,8)}</p>
      <Recall ticket={row} reload={()=>setRetry(n=>n+1)}/>
     </article>)}
    </section>}
    <h3 id="my-orders">本人訂單</h3>
    <button disabled={busy} onClick={()=>setRetry(n=>n+1)}>更新訂單狀態</button>
    <p>未付款 {money(due.reduce((sum,t)=>sum+t.total,0))}</p>
    {!visitor.tickets.length?<p>目前沒有訂單。</p>:visitor.tickets.map(t=><article key={t.id}>
     <strong>{states[t.state]} · {money(t.total)}</strong><p>單號 {t.id.slice(0,8)} · {time(t.submittedAt)}</p>
     {t.lines.map((line,i)=><p key={i}>{line.name}{line.staffName?' · '+line.staffName:''} × {line.quantity} {line.unitLabel} · {money(line.quantity*line.unitPrice)}</p>)}
     {t.canWithdraw&&t.state==='PENDING'&&<Recall ticket={t} reload={()=>setRetry(n=>n+1)}/>}
    </article>)}
    <button className="order-signout" disabled={busy} onClick={()=>{if(window.confirm('登出後，這台裝置就不能再點餐或查單。已送出的訂單會保留，再次登入需向櫃檯補發入場碼。確定登出嗎？'))void act('leave');}}>登出點餐</button>
   </>}
  </>}
 </section></main>;
}
