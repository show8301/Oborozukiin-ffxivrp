import {useState,useRef,useEffect} from 'react';
import {api,jsonRequest,message,RequestError} from '../api';
import {lineKey,safeTotal} from '../../../shared/pos';
import type {OrderingMenu,GuestProduct,SubmissionReceipt} from '../../../shared/guest-order';
import {adjust,check,draftKey,fresh,restore,type Draft} from './basket';
import './ordering.css';

const gil=(n:number)=>n.toLocaleString('en-US')+' Gil';

export function GuestCart({entry,refresh}:{entry:string;refresh:()=>void}){
 const [menu,setMenu]=useState<OrderingMenu>();
 const [consumer,setConsumer]=useState(entry);
 const [provider,setProvider]=useState('');
 const [draft,setDraft]=useState<Draft>();
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [notice,setNotice]=useState(''),[error,setError]=useState('');
 const [unavailable,setUnavailable]=useState(false);
 const [round,setRound]=useState(0);
 const [receipt,setReceipt]=useState<SubmissionReceipt>();
 const review=useRef<HTMLDialogElement>(null);
 const lock=useRef(false);
 const bag=useRef<HTMLDivElement>(null);
 const key=menu&&draftKey(menu,consumer);

 useEffect(()=>{
  const ctrl=new AbortController();
  const load=async()=>{
   try{
    const data=await api<OrderingMenu>('/guest/menu',{signal:ctrl.signal});
    if(ctrl.signal.aborted)return;
    if(data.operator!==entry){setUnavailable(true);return;}
    setMenu(data);
   }catch(e){
    if(ctrl.signal.aborted)return;
    if(e instanceof RequestError&&[401,403].includes(e.status))setUnavailable(true);
    setError(message(e));
   }finally{if(!ctrl.signal.aborted)setLoading(false);}
  };
  void load();
  return ()=>ctrl.abort();
 },[round,entry]);

 useEffect(()=>{
  if(!key)return;
  try{setDraft(restore(key));}
  catch{setDraft(fresh());setError('這個瀏覽器無法讀取草稿，請保留頁面並檢查儲存權限。');}
 },[key]);

 function reload(){
  setLoading(true);setError('');setRound(n=>n+1);
 }
 function save(next:Draft){
  if(!key)return;
  setDraft(next);setReceipt(undefined);setNotice('');setError('');
  try{
   const previous=localStorage.getItem(key);
   if(draft&&(previous?JSON.parse(previous).id!==draft.id:draft.lines.length>0)){
    setDraft(restore(key));setError('其他分頁已變更草稿，已讀取最新內容，請重新核對。');return;
   }
   if(next.lines.length)localStorage.setItem(key,JSON.stringify(next));
   else localStorage.removeItem(key);
  }catch{setError('草稿僅暫存在此頁，關閉後無法恢復。');}
 }
 if(unavailable)return <div role="alert"><p>目前無法點餐，請重新確認入場狀態。</p><button onClick={refresh}>檢查身分</button></div>;
 if(!menu||!draft||!key)return <div>{error?<><p role="alert">{error}</p><button onClick={()=>{reload();refresh();}}>重試菜單</button></>:<p>正在準備菜單…</p>}</div>;
 const buyer=menu.members.find(p=>p.id===consumer);
 const providerRow=menu.providers.find(p=>p.id===provider);
 const lines=draft.lines;
 const blocked=busy||loading;
 const problems=lines.map(l=>check(menu,l));
 const ready=!!buyer&&lines.length>0&&lines.length<=100&&!blocked&&!problems.some(Boolean);
 let total:number|null=null;
 try{total=safeTotal(lines);}catch{total=null;}
 function change(item:GuestProduct,n:number){
  if(blocked||!Number.isSafeInteger(n)||n<0)return;
  save(fresh(adjust(lines,item,n)));
 }
 function product(item:GuestProduct){
  const previous=lines.find(l=>lineKey(l)===lineKey(item));
  const disabled=!!previous&&!!check(menu!,previous);
  return <button type="button" key={lineKey(item)} disabled={blocked||disabled} onClick={()=>change(item,(previous?.quantity??0)+1)}>
   <strong>{item.name}</strong><span>{gil(item.unitPrice)} ／ {item.unitLabel}</span>
   <small>{disabled?'請先調整草稿':previous?'已選 '+previous.quantity+' · 再加一份':'＋ 加入'}</small>
  </button>;
 }
 async function send(){
  if(!ready||lock.current||!menu||!draft||!key||!buyer||total===null)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const result=await api<SubmissionReceipt>('/guest/submit',jsonRequest('POST',{
    id:draft.id,schedule:menu.schedule,operator:entry,consumer,lines
   }));
   setReceipt(result);setNotice('已送出，消費歸屬 '+buyer.characterName+' ＠ '+buyer.server);
   try{
    const latest=restore(key);
    if(latest.id===draft.id){localStorage.removeItem(key);setDraft(fresh());}
    else setDraft(latest);
   }catch{setDraft(fresh());setError('已成立，瀏覽器無法清除舊草稿。');}
   refresh();
  }catch(e){
   if(e instanceof RequestError&&[401,403].includes(e.status))setUnavailable(true);
   setNotice(e instanceof RequestError&&[400,409].includes(e.status)?
    '本次全部退回，請核對反灰項目或價格，草稿已保留。':
    '尚未確認送出結果，請保留原草稿重試，避免重複下單。');
  }finally{
   review.current?.close();lock.current=false;setBusy(false);reload();
  }
 }
 const who=buyer?buyer.characterName+' ＠ '+buyer.server:'已無法代點';
 return <section className="guest-cart" aria-label="點餐區">
  <div className="cart-title"><h2>點餐</h2><button disabled={blocked} onClick={()=>{reload();refresh();}}>{loading?'更新中…':'更新菜單'}</button></div>
  <label>消費者
   <select value={consumer} disabled={blocked} onChange={e=>{
    setConsumer(e.target.value);setDraft(undefined);setProvider('');setError('');setReceipt(undefined);setNotice('');
   }}>
    {!buyer&&<option value={consumer}>已無法代點</option>}
    {menu.members.map(m=><option key={m.id} value={m.id}>{m.id===entry?'本人 · ':''}{m.characterName} ＠ {m.server}</option>)}
   </select>
  </label>
  <p>每人分開保留草稿。代點金額歸選定的消費者。</p>
  {error&&<p role="alert" className="arrival-error">{error}</p>}
  {notice&&<div role="status" className="order-notice">{notice}
   {receipt?.tickets.map(t=><p key={t.id}>{t.service?'服務單':'茶點單'} · {t.id.slice(0,8)} · {gil(t.total)}</p>)}
  </div>}
  <a className="jump-cart" href="#cart" onClick={e=>{e.preventDefault();bag.current?.scrollIntoView();bag.current?.focus();}}>查看草稿（{lines.length} 項） · {total===null?'請調整數量':gil(total)}</a>
  <div className="order-grid">
   <div>
    <h3>茶點</h3>
    <div className="order-products">{menu.refreshments.map(product)}</div>
    {!menu.refreshments.length&&<p>目前沒有供應的茶點。</p>}
    <h3>指定服務</h3>
    <label>選擇店員<select value={provider} disabled={blocked} onChange={e=>setProvider(e.target.value)}>
     <option value="">請選擇可接單的店員</option>
     {menu.providers.map(p=><option key={p.id} value={p.id} disabled={p.status!=='READY'}>{p.nickname} · {p.status==='BUSY'?'忙碌中':p.status==='PAUSED'?'暫停接單':'可接單'}</option>)}
    </select></label>
    {!menu.providers.some(p=>p.status==='READY')&&<p>目前沒有可接單的店員，仍可選茶點。</p>}
    {providerRow?.status==='READY'&&<div className="order-products">{providerRow.items.map(product)}</div>}
   </div>
   <div tabIndex={-1} ref={bag} id="cart">
    <h3>購物車 · {who}</h3>
    {!lines.length&&<p>尚未選擇品項。</p>}
    {lines.map((line,i)=>{
     const problem=problems[i];
     return <article key={lineKey(line)}>
      <strong>{line.name} {line.staffName&&'／'+line.staffName}</strong>
      <p>{gil(line.unitPrice)} × {line.quantity} {line.unitLabel} · {gil(line.unitPrice*line.quantity)}</p>
      {problem&&<div role="alert" className="arrival-error">{problem.reason}
       {problem.current&&<button disabled={blocked} onClick={()=>change(problem.current!,line.quantity)}>套用最新內容</button>}
      </div>}
      <div className="cart-step">
       <button aria-label={'減少'+line.name} disabled={blocked||line.quantity<=1} onClick={()=>change(line,line.quantity-1)}>−</button>
       <output>{line.quantity}</output>
       <button aria-label={'增加'+line.name} disabled={blocked||!!problem} onClick={()=>change(line,line.quantity+1)}>＋</button>
       <button disabled={blocked} onClick={()=>change(line,0)}>移除</button>
      </div>
     </article>;
    })}
    <p>合計 {total===null?'金額超過範圍，請減少數量':gil(total)}</p>
    {lines.length>100&&<p role="alert">一次最多 100 項，請移除部分品項再送出。</p>}
    <button className="accent" disabled={!ready||total===null} onClick={()=>review.current?.showModal()}>核對明細</button>
   </div>
  </div>
  <dialog ref={review} aria-labelledby="order-title" onCancel={e=>{if(busy)e.preventDefault();}}>
   <h2 id="order-title">確認消費歸屬</h2>
   <p>本次計入 <strong>{who}</strong> 的消費，送出後不能直接改歸屬。</p>
   {lines.map(l=><article key={lineKey(l)}>{l.name} {l.staffName} · {gil(l.unitPrice)} × {l.quantity} {l.unitLabel} ＝ {gil(l.unitPrice*l.quantity)}</article>)}
   <h3>合計 {total===null?'超出範圍':gil(total)}</h3>
   <p>茶點合成一張單，每位店員的服務各一張。</p>
   <button className="accent" disabled={!ready||busy||total===null} onClick={()=>void send()}>{busy?'送出中…':'確認送出'}</button>
   <button disabled={busy} onClick={()=>review.current?.close()}>返回修改</button>
  </dialog>
 </section>;
}
