import { useSession } from '../../layouts/protected';
import { statusName } from './order-status';
import { Feedback } from '../../components/ui/feedback';
import { useEffect,useRef,useState } from 'react';
import { api,message } from '../api';
import type { Order,OrderList,PosCatalog } from '../../../shared/pos';
import { PosOrderDialog } from './order-dialog';
import { SchedulePicker } from '../../components/ui/schedule-picker';
import './pos.css';
import './pos-design.css';
export const fmt=(n:number)=>n.toLocaleString('zh-TW');
export const when=(n:number)=>new Date(n).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
export { statusName } from './order-status';
export function PosPage(){
 const [catalog,setCatalog]=useState<PosCatalog>(),[schedule,setSchedule]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[other,setOther]=useState(false),[list,setList]=useState<OrderList>({orders:[],hasMore:false}),[selected,setSelected]=useState<Order|'new'>(),[error,setError]=useState(''),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 const draining=useSession()?.orderMode==='DRAIN';
 const admin=useSession()?.roles.includes('ADMIN');
 const [queue,setQueue]=useState<{id:string;businessDate:string;customer:string;total:number;applicant:string;reason:string;requestedAt:number}[]>();
 const [reading,setReading]=useState(false),[opening,setOpening]=useState('');
 const reviewButton=useRef<HTMLButtonElement>(null);
 const reviewOrigin=useRef<HTMLButtonElement | null>(null);
 useEffect(()=>{
   if(!selected&&reviewOrigin.current){
     const opener=reviewOrigin.current;
     reviewOrigin.current=null;
     (opener.isConnected?opener:reviewButton.current)?.focus();
   }
 },[selected]);
 async function readQueue(){
   setReading(true);setError('');
   try{setQueue(await api<NonNullable<typeof queue>>('/admin/orders/void-requests'));}
   catch(e){setQueue(undefined);setError(message(e));}
   finally{setReading(false);}
 }
 const sequence=useRef(0),appendLock=useRef<number|null>(null);
 const [appending,setAppending]=useState(false),[appendNotice,setAppendNotice]=useState('');
 async function loadCatalog(){const c=await api<PosCatalog>('/pos/catalog');setCatalog(c);return c;}
 useEffect(()=>{let active=true;api<PosCatalog>('/pos/catalog').then(c=>{if(active){setCatalog(c);setSchedule(c.currentScheduleId??'');}},e=>{if(active)setError(message(e));});return()=>{active=false;};},[]);
 useEffect(()=>{const current=++sequence.current;appendLock.current=null;setAppending(false);setAppendNotice('');setList({orders:[],hasMore:false});if(!schedule&&!other){setLoading(false);return;}setLoading(true);setError('');api<OrderList>('/pos/order-list?'+new URLSearchParams({scheduleId:schedule,q:query,otherOpen:other?'1':'0'})).then(r=>{if(current===sequence.current)setList(r);},e=>{if(current===sequence.current)setError(message(e));}).finally(()=>{if(current===sequence.current)setLoading(false);});},[schedule,query,other,revision]);
 async function loadMore(){
  if(appendLock.current!==null||loading||!list.hasMore)return;
  const current=sequence.current;appendLock.current=current;setAppending(true);setAppendNotice('正在載入更多訂單…');setError('');
  try{
   const result=await api<OrderList>('/pos/order-list?'+new URLSearchParams({scheduleId:schedule,q:query,otherOpen:other?'1':'0',offset:String(list.orders.length)}));
   if(sequence.current!==current)return;
   const added=result.orders.filter(row=>!list.orders.some(old=>old.id===row.id));
   setList(old=>({orders:[...old.orders,...added],hasMore:result.hasMore}));
   setAppendNotice(`新增 ${added.length} 筆，已載入 ${list.orders.length+added.length} 筆訂單。${result.hasMore?'':'已全部載入。'}`);
  }catch(error){if(sequence.current===current){setError('追加讀取失敗，原有訂單保留。'+message(error));setAppendNotice('可使用「載入更多訂單」重試。');}}
  finally{if(appendLock.current===current){appendLock.current=null;setAppending(false);}}
 }
 async function open(id:string){setError('');try{const [o]=await Promise.all([api<Order>('/pos/orders/'+id),loadCatalog()]);setSelected(o);}catch(e){setError(message(e));}}
 return <section className="pos-page"><header className="pos-heading"><div><p className="portal-eyebrow">館務作業 / 點餐結帳</p><h1>POS 訂單管理</h1><p>逐單點餐與結帳；場次營業日期依 Asia/Taipei 開始日。</p></div> {draining?<strong role="status">已停止開新訂單，請逐筆核對所有場次的未結單。</strong>:<button className="portal-primary" disabled={!catalog?.schedules.length||loading} onClick={()=>{setError('');void loadCatalog().then(()=>setSelected('new'),e=>setError(message(e)));}}>開新訂單</button>}</header>
 {admin&&<section className="portal-card pos-review" aria-labelledby="void-heading">
   <div className="void-heading">
     <div><h2 id="void-heading">待審作廢申請 {queue&&<span className="void-tag">{queue.length} 筆</span>}</h2>
       <p>跨場次 · 依申請時間由早到晚，待審訂單仍為已結帳。</p></div>
     <button ref={reviewButton} disabled={reading||!!opening} onClick={()=>void readQueue()}>
       {reading?'讀取中…':queue?'更新待審清單':'查看待審清單'}
     </button>
   </div>
   {queue?.length===0&&<Feedback kind="empty" title="目前沒有待審作廢申請" compact/>}
   {queue&&queue.length>0&&<ul className="void-queue" aria-label="跨場次待審清單">{queue.map(q=><li key={q.id}>
     <div><strong>{q.customer}</strong><small>場次 {q.businessDate} · {q.id.slice(0,8)}</small></div>
     <div><small>{q.applicant} · {when(q.requestedAt)} 申請</small><p>{q.reason}</p></div>
     <strong>{fmt(q.total)} Gil</strong>
     <button aria-label={'查看與審核 '+q.customer+' '+q.businessDate+' '+q.id.slice(0,8)} disabled={!!opening||reading||!catalog} onClick={async event=>{
       reviewOrigin.current=event.currentTarget;
       setOpening(q.id);
       try{await open(q.id);}finally{setOpening('');}
     }}>{opening===q.id?'開啟中…':'查看與審核'}</button>
   </li>)}</ul>}
 </section>}
 {error&&<Feedback kind="error">{error}</Feedback>}
 {catalog?.schedules.length===0&&<p>尚未設定可用營業場次，請聯絡店長；既有訂單仍可查看。</p>}
 <form className="pos-row pos-list-filters" onSubmit={e=>{e.preventDefault();setQuery(search);setRevision(v=>v+1);}}><SchedulePicker label="查看營業場次" schedules={catalog?.orderSchedules??[]} value={schedule} onChange={id=>{setSchedule(id);setOther(false);setQuery('');setSearch('');}}/><label className="pos-customer-filter">{other?'其他場次未結單客人名稱':'本場次客人名稱'}<input maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/></label><button className="pos-filter-search" disabled={loading||!schedule&&!other}>搜尋訂單</button><button className="pos-filter-other" type="button" aria-pressed={other} onClick={()=>{setOther(v=>!v);setSearch('');setQuery('');}}>{other?'返回本場次訂單':'其他場次未結單'}</button><button className="pos-filter-reload" type="button" disabled={loading} onClick={()=>{void loadCatalog().catch(e=>setError(message(e)));setRevision(v=>v+1);}}>重新讀取</button></form>
 <section className="portal-card"><h2>{other?'其他場次未結單':'本場次全部訂單'}</h2>{loading?<Feedback kind="loading" title="讀取中…" />:!schedule&&!other?<Feedback kind="empty" title="尚未選擇營業場次">目前沒有營業中的場次，請選擇場次查看。</Feedback>:<><div className="pos-table"><table><thead><tr><th>客人／伺服器</th>{other&&<th>原營業場次</th>}<th>金額</th><th>狀態</th><th>操作</th></tr></thead><tbody>{list.orders.map(o=><tr key={o.id}><td>{o.customer.characterName}<small>{o.customer.server} · {o.id.slice(0,8)}</small></td>{other&&<td>{o.schedule.businessDate}<small>{when(o.schedule.startsAt)}～{when(o.schedule.endsAt)}</small></td>}<td>{fmt(o.total)} Gil</td><td>{statusName[o.status]}</td><td><button onClick={()=>void open(o.id)}>{o.status==='OPEN'?'繼續點餐':'查看明細'}</button></td></tr>)}</tbody></table></div>{!list.orders.length&&<Feedback kind="empty" title="沒有符合的訂單">可確認目前場次，或調整客人名稱後再次搜尋。</Feedback>}{(list.hasMore||list.orders.length>0)&&<div className="pos-load-more"><button type="button" aria-disabled={appending||!list.hasMore} onClick={()=>void loadMore()}>{appending?'載入更多訂單中…':list.hasMore?'載入更多訂單':'已載入全部訂單'}</button><p role="status" aria-live="polite" aria-atomic="true">{appendNotice}</p></div>}</>}</section>
 {selected&&catalog&&<PosOrderDialog key={selected==='new'?'new':selected.id} initial={selected==='new'?undefined:selected} catalog={catalog} initialSchedule={catalog.currentScheduleId??(catalog.schedules.some(s=>s.id===schedule)?schedule:'')} close={()=>setSelected(undefined)} changed={o=>{setQueue(undefined);if(!schedule&&!other)setSchedule(o.scheduleId);else setRevision(v=>v+1);}}/>}
 </section>;
}
