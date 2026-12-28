import { statusName as statuses } from './order-status';
import { Feedback } from '../../components/ui/feedback';
import { canProvide } from '../../../shared/services';
import { useEffect,useId,useRef,useState } from 'react';
import { api,jsonRequest,message,RequestError } from '../api';
import type { CheckoutCheck,Order,OrderLine,PosCatalog,Server } from '../../../shared/pos';
import { SEAT_FEE,canCheckout,chargeLabel,checkoutText,lineKey,safeTotal,SERVERS } from '../../../shared/pos';
import { MenuDialog } from '../menu/menu-dialog';
import { useSession } from '../../layouts/protected';
const fmt=(n:number)=>n.toLocaleString('zh-TW');
const when=(n:number)=>new Date(n).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
export function PosOrderDialog({initial,catalog,initialSchedule,close,changed}:{initial?:Order;catalog:PosCatalog;initialSchedule:string;close:()=>void;changed:(order:Order)=>void}){
 const copyId=useId();
 const session=useSession(),id=useRef(initial?.id??crypto.randomUUID()).current;
 const [order,setOrder]=useState(initial),[name,setName]=useState(initial?.customer.characterName??''),[server,setServer]=useState<Server>(initial?.customer.server??SERVERS[0]),[schedule,setSchedule]=useState(initial?.scheduleId??initialSchedule),[lines,setLines]=useState<OrderLine[]>(initial?.lines??[]),[minimumCharge,setMinimumCharge]=useState(initial?.minimumCharge??0),[note,setNote]=useState(initial?.note??''),[category,setCategory]=useState(catalog.categories[0]?.id??''),[staff,setStaff]=useState(''),[check,setCheck]=useState<CheckoutCheck>(),[error,setError]=useState(''),[status,setStatus]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false);
 const [conversion,setConversion]=useState<boolean>();
 const legacyOpen=order?.chargeKind==='MINIMUM'&&order.status==='OPEN';
 const needsChoice=legacyOpen&&conversion===undefined;
 const chargeKind=legacyOpen&&!needsChoice?'SEAT':order?.chargeKind??'SEAT';
 const feeInput=chargeKind==='SEAT'?{seatFee:minimumCharge>0}:{};
 const admin=session?.roles.includes('ADMIN');
 const application=order?.voidRequests?.find(r=>!r.decision);
 const latestRequest=application??order?.voidRequests?.[0];
 const feedback=useRef<HTMLDivElement>(null);
 const canAct=order?.status==='COMPLETED'&&(!application||admin);
 const actionLabel=application?'駁回申請':admin?'直接整單作廢':latestRequest?'重新申請作廢':'申請作廢';
 useEffect(()=>{
   if(order && order.status!=='OPEN' && (error||status)) {
     feedback.current?.focus();
     feedback.current?.scrollIntoView({block:'nearest'});
   }
 },[error,status,order]);
 const signature=JSON.stringify({name,server,schedule,lines,note,minimumCharge,conversion}),[baseline,setBaseline]=useState(signature),pending=useRef<{signature:string;key:string}|undefined>(undefined),lock=useRef(false);
 const dirty=signature!==baseline,editable=!order||order.status==='OPEN';
 const serviceCategory=catalog.serviceCategoryId??catalog.categories.find(c=>catalog.items.some(i=>i.categoryId===c.id&&i.isAppointment&&i.serviceCode?.startsWith('RP_')))?.id??catalog.categories.find(c=>catalog.items.some(i=>i.categoryId===c.id&&i.isAppointment))?.id;
 const showStaff=category===serviceCategory;
 const selectedStaff=catalog.staff.find(s=>s.id===staff);
 const categoryItems=showStaff?catalog.items.filter(i=>i.isActive&&i.isAppointment&&selectedStaff&&canProvide(i.serviceCode,selectedStaff.rpLevels??[],selectedStaff.offerings??[])):catalog.items.filter(i=>i.categoryId===category&&i.isActive&&!i.isAppointment);
 const personalItems=showStaff?(selectedStaff?.personalServices??[]):[];
 let total=0;try{total=safeTotal(lines)+minimumCharge;}catch{/* Render validation below; server also checks. */}
 function adopt(o:Order){setConversion(undefined);setOrder(o);setName(o.customer.characterName);setServer(o.customer.server);setSchedule(o.scheduleId);setLines(o.lines);setNote(o.note);setMinimumCharge(o.minimumCharge??0);setBaseline(JSON.stringify({name:o.customer.characterName,server:o.customer.server,schedule:o.scheduleId,lines:o.lines,note:o.note,minimumCharge:o.minimumCharge??0}));pending.current=undefined;}
 async function run(task:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setStatus('');try{await task();}catch(e){if(order?.status==='COMPLETED')setError(message(e)+'。請關閉後重新開啟訂單，核對最新狀態。');else setError(message(e)+'。草稿保留，尚未確認儲存；請核對後重試，版本衝突不會覆蓋他人的變更。');}finally{lock.current=false;setBusy(false);}}
 async function save():Promise<Order>{
  if(needsChoice)throw new Error('請確認是否改收席料');
  if(order&&!dirty)return order;
  if(!Number.isSafeInteger(safeTotal(lines)+minimumCharge)||minimumCharge<0)throw new Error('金額超過安全整數範圍');
  if(!pending.current||pending.current.signature!==signature)pending.current={signature,key:crypto.randomUUID()};
  const operationId=pending.current.key,inputs=lines.map(({menuItemId,personalServiceId,staffId,quantity})=>({menuItemId,...(personalServiceId?{personalServiceId}:{}),staffId,quantity}));
  if(order)await api('/pos/orders/'+id+'/cart',jsonRequest('PUT',{operationId,version:order.version,lines:inputs,note,...feeInput}));
  else await api('/pos/drafts',jsonRequest('POST',{operationId,id,characterName:name,server,scheduleId:schedule,lines:inputs,note,...feeInput}));
  const saved=await api<Order>('/pos/orders/'+id);adopt(saved);changed(saved);setStatus('訂單已儲存');return saved;
 }
 function add(item:Pick<PosCatalog['items'][number],'id'|'name'|'price'|'unitLabel'|'isAppointment'>,personal=false){
  setError('');const q=1;if(item.isAppointment&&!staff){setError('請選擇被指名店員。');return;}
  const input={menuItemId:personal?null:item.id,...(personal?{personalServiceId:item.id}:{}),staffId:item.isAppointment?staff:null,quantity:q},previous=lines.find(l=>lineKey(l)===lineKey(input));
  const next=previous?lines.map(l=>l===previous?{...l,quantity:l.quantity+q}:l):[...lines,{...input,name:item.name,unitPrice:item.price,isAppointment:item.isAppointment,unitLabel:item.unitLabel,unitMinutes:null,staffName:item.isAppointment?catalog.staff.find(s=>s.id===staff)!.nickname:null}];
  if(next.length>100){setError('每張訂單最多 100 筆明細。');return;}try{safeTotal(next);if(next.some(l=>!Number.isSafeInteger(l.quantity)))throw Error();setLines(next);}catch{setError('數量或金額超過安全整數範圍。');}
 }
 async function submitCheckout(action:'sync'|'complete'){
  if(!check)return;
  const payload=JSON.stringify({action,version:check.order.version,token:check.token});if(pending.current?.signature!==payload)pending.current={signature:payload,key:crypto.randomUUID()};
  try{await api('/pos/orders/'+id+'/'+action,jsonRequest('POST',{operationId:pending.current.key,version:check.order.version,token:check.token,...(action==='complete'?{expectedTotal:check.order.total}:{})}));const o=await api<Order>('/pos/orders/'+id);adopt(o);changed(o);if(action==='sync')setCheck(await api<CheckoutCheck>('/pos/orders/'+id+'/check'));else{setCheck(undefined);setStatus('結帳完成');}}
  catch(e){if(e instanceof RequestError&&e.status===409){const latest=await api<CheckoutCheck>('/pos/orders/'+id+'/check');adopt(latest.order);changed(latest.order);setCheck(latest.order.status==='OPEN'?latest:undefined);setError('訂單或菜單再次變動，已重新讀取；請重新核對明細與總額。');return;}throw e;}
 }
 const display:Order=order?{...order,lines,note,total,minimumCharge,chargeKind}:{id,customerId:'',customer:{characterName:name,server},scheduleId:schedule,schedule:catalog.schedules.find(s=>s.id===schedule)??{businessDate:'',startsAt:0,endsAt:0},status:'OPEN',lines,note,total,minimumCharge,chargeKind,version:0,createdAt:0,completedAt:null,createdBy:'',completedBy:null,voidReason:null};
 function submitVoid(current:Order,approve:boolean){
   const label=approve?'核准並整單作廢':actionLabel;
   const consequence=application&&!approve?'訂單仍為已結帳。':admin?'整張訂單將作廢，原成交明細會保留。':'送出後仍為已結帳，須等管理員核准。';
   if(!window.confirm('確定'+label+'？\n'+current.schedule.businessDate+' · '+current.customer.characterName+' · '+fmt(current.total)+' Gil\n'+consequence))return;
   void run(async()=>{
     const path=application?'/admin/orders/void-requests/'+application.id+'/review':admin?'/admin/orders/'+id+'/void':'/pos/orders/'+id+'/void-requests';
     await api(path,jsonRequest('POST',{operationId:crypto.randomUUID(),version:current.version,reason,...(application?{decision:approve?'APPROVED':'REJECTED'}:{})}));
     const latest=await api<Order>('/pos/orders/'+id);
     adopt(latest);changed(latest);setReason('');setStatus(application&&!approve?'已駁回申請，訂單仍為已結帳。':admin?'訂單已作廢。':'作廢申請已送出，等待審核。');
   });
 }
 return <MenuDialog initialFocus={editable?undefined:'.pos-order-meta'} title={check?(check.changes.length?'菜單變更確認':'確認結帳'):order&&order.status!=='OPEN'?'訂單明細':order?'訂單操作':'開新訂單'} busy={busy} close={close} hasUnsavedChanges={dirty||!!reason.trim()} className="pos-order-dialog">
 <div ref={feedback} tabIndex={-1} hidden={!error&&!status}>{error&&<Feedback kind="error">{error}</Feedback>}{status&&<Feedback kind="success">{status}</Feedback>}</div>
 {check?<section className="pos-check"><button disabled={busy} onClick={()=>setCheck(undefined)}>返回訂單</button>{check.changes.length?<><p>以下變更尚未套用，確認後更新訂單，再核對新明細及總額。</p><ul>{check.changes.map((c,i)=><li key={i}>{c.name}：{fmt(c.oldPrice)} → {c.newPrice===null?'移除':fmt(c.newPrice)+' Gil'}（{c.reason}）</li>)}</ul><button className="portal-primary" disabled={busy} onClick={()=>void run(()=>submitCheckout('sync'))}>確認變更並更新明細</button></>:<><ul>{check.order.lines.map(l=><li key={lineKey(l)}>{l.name}{l.staffName?'／'+l.staffName:''} ×{l.quantity} · {fmt(l.unitPrice*l.quantity)} Gil</li>)}</ul>{(check.order.minimumCharge??0)>0&&<p>{chargeLabel(check.order.chargeKind)} {fmt(check.order.minimumCharge!)} Gil</p>}<p>結帳總額 {fmt(check.order.total)} Gil</p>{!canCheckout(check.order)?<p>空單不能結帳；請返回訂單繼續加購。</p>:<button className="portal-primary" disabled={busy} onClick={()=>void run(()=>submitCheckout('complete'))}>確認完成結帳</button>}</>}</section>:<>
 <fieldset disabled={busy} className="pos-customer-row"><label>客人角色名稱<input value={name} readOnly={!!order} maxLength={100} onChange={e=>setName(e.target.value)} required/></label><label>伺服器<select disabled={!!order} value={server} onChange={e=>setServer(e.target.value as Server)}>{SERVERS.map(s=><option key={s}>{s}</option>)}</select></label>{!order&&<label>新單歸屬場次<select aria-label="新單歸屬場次" disabled={!!catalog.currentScheduleId} value={schedule} onChange={e=>setSchedule(e.target.value)}><option value="">請選擇已確認場次</option>{catalog.schedules.map(s=><option key={s.id} value={s.id}>{s.businessDate}｜{when(s.startsAt)}～{when(s.endsAt)}</option>)}</select></label>}</fieldset>
 {order&&<p className="pos-order-meta" tabIndex={-1}>{statuses[order.status]} · {order.schedule.businessDate}｜{when(order.schedule.startsAt)}～{when(order.schedule.endsAt)}<small>訂單 {order.id} · 客人更正由 ADMIN 在消費管理處理。</small>{order.voidReason&&latestRequest?.decision!=='APPROVED'&&<span>作廢原因：{order.voidReason}</span>}{order.status==='CANCELLED'&&<span>此單已取消，保留原明細。</span>}</p>}
 {order&&latestRequest&&<section className="void-summary" aria-label="最新作廢申請">
   <div className="void-heading"><h3>作廢申請 <span className="void-tag">{latestRequest.decision==='APPROVED'?'已核准':latestRequest.decision==='REJECTED'?'已駁回':'待審'}</span></h3>
     <strong>{statuses[order.status]} · {fmt(order.total)} Gil</strong></div>
   <small>申請時間 {when(latestRequest.requestedAt)}</small>
   <p>申請原因：{latestRequest.reason}</p>
   {latestRequest.reviewedAt&&<small>審核時間 {when(latestRequest.reviewedAt)}</small>}
   {latestRequest.reviewReason&&<p className="void-decline">駁回原因：{latestRequest.reviewReason}</p>}
   {order.status==='COMPLETED'&&<p>{application?'審核期間仍計入成交。':'原成交仍有效，可重新申請。'}</p>}
   {canAct&&<button onClick={e=>e.currentTarget.closest('dialog')?.querySelector<HTMLElement>('.void-action h3')?.focus()}>{application?'前往審核':admin?'前往直接作廢區':'前往重新申請區'}</button>}
 </section>}
 {editable&&<button type="button" className="pos-mobile-summary" onClick={e=>e.currentTarget.closest('dialog')?.querySelector('.pos-cart-pane')?.scrollIntoView({block:'start'})}>已選 {lines.length} 項 · 總計 {fmt(total)} Gil · 查看明細</button>}
 <div className={'pos-draft-columns'+(!editable?' pos-readonly':'')}>
 {editable&&<fieldset disabled={busy} className="pos-menu-pane"><div role="tablist" aria-label="菜單分類" className="pos-tabs">{catalog.categories.map((c,i)=><button type="button" role="tab" aria-selected={category===c.id} aria-controls={'category-'+c.id} id={'tab-'+c.id} tabIndex={category===c.id?0:-1} key={c.id} onClick={()=>setCategory(c.id)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const index=e.key==='Home'?0:e.key==='End'?catalog.categories.length-1:(i+(e.key==='ArrowRight'?1:-1)+catalog.categories.length)%catalog.categories.length;const next=catalog.categories[index]!;setCategory(next.id);const tab=document.getElementById('tab-'+next.id);tab?.focus();tab?.scrollIntoView({block:'nearest',inline:'nearest'});}}}>{c.name}</button>)}</div>
 {showStaff&&<div className="pos-row"><label>被指名店員（指名必選）<select value={staff} onChange={e=>setStaff(e.target.value)}><option value="">請選擇店員</option>{catalog.staff.map(s=><option value={s.id} key={s.id}>{s.nickname}</option>)}</select></label></div>}
 <div className="pos-item-grid" role="tabpanel" id={'category-'+category} aria-labelledby={'tab-'+category}>{categoryItems.map(i=><button type="button" key={i.id} onClick={()=>add(i)} aria-label={'加入 '+i.name}><strong>{i.name}</strong><span>{fmt(i.price)} Gil／{i.unitLabel}</span>{i.isAppointment&&<small>指名 · 須選店員</small>}</button>)}{personalItems.map(i=><button type="button" key={'personal-'+i.id} onClick={()=>add({...i,isAppointment:true},true)} aria-label={'加入 '+i.name}><strong>{i.name}</strong><span>{fmt(i.price)} Gil／{i.unitLabel}</span></button>)}{showStaff&&!staff?<p>請先選擇店員，再選擇可提供服務。</p>:!categoryItems.length&&!personalItems.length&&<p>目前沒有可點品項。</p>}</div></fieldset>}
 <section className="pos-cart-pane"><h3>{editable?'已選項目':'原訂單明細'}</h3>{!lines.length&&<p>尚未加入品項。</p>}<ul className="pos-cart-lines">{lines.map((l,index)=><li key={lineKey(l)}><strong>{l.name}</strong>{l.isAppointment&&<small>{l.staffName} · {l.quantity} {l.unitLabel??'單位（舊快照）'}</small>}<div>{fmt(l.unitPrice)} × {l.quantity} = {fmt(l.unitPrice*l.quantity)} Gil</div>{editable&&<div><button disabled={busy||l.quantity<=1} aria-label={'減少 '+l.name} onClick={()=>setLines(lines.map((x,i)=>i===index?{...x,quantity:x.quantity-1}:x))}>－</button><button disabled={busy} aria-label={'增加 '+l.name} onClick={()=>{try{const next=lines.map((x,i)=>i===index?{...x,quantity:x.quantity+1}:x);safeTotal(next);if(next.some(x=>!Number.isSafeInteger(x.quantity)))throw Error();setLines(next);}catch{setError('數量或金額超過安全整數範圍。');}}}>＋</button><button disabled={busy} onClick={()=>setLines(lines.filter((_,i)=>i!==index))}>移除</button></div>}</li>)}</ul><label>整單備註<textarea disabled={busy} readOnly={!editable} value={note} maxLength={2000} rows={3} onChange={e=>setNote(e.target.value)}/></label>
 {legacyOpen?<fieldset disabled={busy}>
   <legend>舊單補低消差額：{fmt(order.minimumCharge??0)} Gil</legend>
   <p>儲存後將取代原差額，請確認本場是否已收席料。</p>
   {[true,false].map(selected=><label className="pos-seat-fee" key={String(selected)}>
     <input type="radio" name="convertFee" checked={conversion===selected} onChange={()=>{setConversion(selected);setMinimumCharge(selected?SEAT_FEE:0);}} />
     {selected?'改收席料 '+fmt(SEAT_FEE)+' Gil':'免收席料（移除原差額）'}
   </label>)}
 </fieldset>:chargeKind==='SEAT'?<>
   <label className="pos-seat-fee"><input type="checkbox" disabled={busy||!editable} checked={minimumCharge>0} onChange={e=>setMinimumCharge(e.target.checked?SEAT_FEE:0)} />本單收取席料（＋{fmt(SEAT_FEE)} Gil）</label>
 </>:<p>補低消差額：{fmt(minimumCharge)} Gil（舊單）</p>}
 <div className="pos-total">總計 <strong>{fmt(total)} Gil</strong>{editable&&<small>{dirty?'尚未儲存的草稿':order?'已儲存':'尚未建立訂單'}</small>}</div>
 {editable&&<div className="pos-save-actions"><button disabled={busy||needsChoice||!name.trim()||!schedule} onClick={()=>void run(async()=>{await save();})}>儲存訂單</button><button className="portal-primary" disabled={busy||needsChoice||!name.trim()||!schedule} onClick={()=>void run(async()=>{const saved=await save();const latest=await api<CheckoutCheck>('/pos/orders/'+saved.id+'/check');adopt(latest.order);if(latest.order.status==='OPEN')setCheck(latest);else setError('訂單狀態已變更，請查看最新明細。');})}>前往結帳</button></div>}
 </section></div>
 <footer className="pos-order-actions"><button disabled={busy} onClick={()=>void run(async()=>{await navigator.clipboard.writeText(checkoutText(display));setStatus('已複製明細'+(dirty?'（未儲存草稿）':''));})}>複製遊戲用明細</button>{order?.status==='OPEN'&&<button disabled={busy} onClick={()=>{if(window.confirm('確定取消這張未結單？未儲存草稿將放棄，保留已儲存紀錄。'))void run(async()=>{await api('/pos/orders/'+id+'/cancel',jsonRequest('POST',{operationId:crypto.randomUUID(),version:order.version}));const latest=await api<Order>('/pos/orders/'+id);adopt(latest);changed(latest);setStatus('訂單已取消');});}}>取消未結單</button>}
 </footer>
 {order&&canAct&&<section className="void-action">
   <h3 tabIndex={-1}>{application?'審核作廢申請':admin?'直接作廢':'申請作廢'} · {fmt(order.total)} Gil</h3>
   <p>{application?'駁回後仍為已結帳。核准會作廢整張訂單。':admin?'管理員可直接作廢整張訂單，無須送審。':'送出後仍為已結帳，管理員核准後才會作廢。'}</p>
   <form onSubmit={e=>{e.preventDefault();if(reason.trim()&&!busy)submitVoid(order,false);}}>
     <label>{application?'駁回原因':'作廢原因'}（必填）<textarea disabled={busy} value={reason} onChange={e=>setReason(e.target.value)} required maxLength={2000} rows={2}/></label>
     <button type="submit" disabled={busy||!reason.trim()}>{actionLabel}</button>
   </form>
   {application&&<div className="void-danger"><span>核准採用原申請原因，無須填寫駁回原因。</span>
     <button type="button" disabled={busy} onClick={()=>submitVoid(order,true)}>核准並整單作廢</button></div>}
   {busy&&<p role="status">處理中，請稍候…</p>}
 </section>}
 {order?.voidRequests&&order.voidRequests.length>1&&<details className="void-history"><summary>過往作廢申請（{order.voidRequests.length-1}）</summary>
   {order.voidRequests.filter(r=>r!==latestRequest).map(r=><div key={r.id}><small>{when(r.requestedAt)} 申請 · {r.decision==='APPROVED'?'已核准':'已駁回'} {r.reviewedAt&&when(r.reviewedAt)}</small>
     <p>申請原因：{r.reason}</p>{r.reviewReason&&<p>駁回原因：{r.reviewReason}</p>}</div>)}
 </details>}
 <details><summary>檢視可複製文字</summary><label htmlFor={copyId}>遊戲用結帳明細（可選取複製）</label><textarea id={copyId} readOnly value={checkoutText(display)} rows={6}/></details>
 </>}
 </MenuDialog>;
}
