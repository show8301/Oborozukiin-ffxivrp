import { useEffect,useRef,useState } from 'react';
import { api,message } from '../api';
import type { Order,OrderList,PosCatalog } from '../../../shared/pos';
import { PosOrderDialog } from './order-dialog';
import { SchedulePicker } from '../../components/ui/schedule-picker';
import './pos.css';
import './pos-design.css';
export const fmt=(n:number)=>n.toLocaleString('zh-TW');
export const when=(n:number)=>new Date(n).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false});
export const statusName={OPEN:'未結帳',COMPLETED:'已結帳',CANCELLED:'已取消',VOIDED:'已作廢'};
export function PosPage(){
 const [catalog,setCatalog]=useState<PosCatalog>(),[schedule,setSchedule]=useState(''),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[other,setOther]=useState(false),[list,setList]=useState<OrderList>({orders:[],hasMore:false}),[selected,setSelected]=useState<Order|'new'>(),[error,setError]=useState(''),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 const sequence=useRef(0);
 async function loadCatalog(){const c=await api<PosCatalog>('/pos/catalog');setCatalog(c);return c;}
 useEffect(()=>{let active=true;api<PosCatalog>('/pos/catalog').then(c=>{if(active){setCatalog(c);setSchedule(c.currentScheduleId??'');}},e=>{if(active)setError(message(e));});return()=>{active=false;};},[]);
 useEffect(()=>{const current=++sequence.current;setList({orders:[],hasMore:false});if(!schedule&&!other){setLoading(false);return;}setLoading(true);setError('');api<OrderList>('/pos/order-list?'+new URLSearchParams({scheduleId:schedule,q:query,otherOpen:other?'1':'0'})).then(r=>{if(current===sequence.current)setList(r);},e=>{if(current===sequence.current)setError(message(e));}).finally(()=>{if(current===sequence.current)setLoading(false);});},[schedule,query,other,revision]);
 async function open(id:string){setError('');try{const [o]=await Promise.all([api<Order>('/pos/orders/'+id),loadCatalog()]);setSelected(o);}catch(e){setError(message(e));}}
 return <section className="pos-page"><header className="pos-heading"><div><p className="portal-eyebrow">館務作業 / 點餐結帳</p><h1>POS 訂單管理</h1><p>逐單點餐與結帳；場次營業日期依 Asia/Taipei 開始日。</p></div><button className="portal-primary" disabled={!catalog?.schedules.length||loading} onClick={()=>{setError('');void loadCatalog().then(()=>setSelected('new'),e=>setError(message(e)));}}>開新訂單</button></header>
 {error&&<p role="alert">{error}</p>}
 {catalog?.schedules.length===0&&<p>尚未設定可用營業場次，請聯絡店長；既有訂單仍可查看。</p>}
 <form className="pos-row pos-list-filters" onSubmit={e=>{e.preventDefault();setQuery(search);setRevision(v=>v+1);}}><SchedulePicker label="查看營業場次" schedules={catalog?.orderSchedules??[]} value={schedule} onChange={id=>{setSchedule(id);setOther(false);setQuery('');setSearch('');}}/><label>{other?'其他場次未結單客人名稱':'本場次客人名稱'}<input maxLength={100} value={search} onChange={e=>setSearch(e.target.value)}/></label><button disabled={loading||!schedule&&!other}>搜尋訂單</button><button type="button" aria-pressed={other} onClick={()=>{setOther(v=>!v);setSearch('');setQuery('');}}>{other?'返回本場次訂單':'其他場次未結單'}</button><button type="button" disabled={loading} onClick={()=>{void loadCatalog().catch(e=>setError(message(e)));setRevision(v=>v+1);}}>重新讀取</button></form>
 <section className="portal-card"><h2>{other?'其他場次未結單':'本場次全部訂單'}</h2>{loading?<p role="status">讀取中…</p>:!schedule&&!other?<p>目前沒有營業中的場次，請選擇場次查看。</p>:<><div className="pos-table"><table><thead><tr><th>客人／伺服器</th>{other&&<th>原營業場次</th>}<th>金額</th><th>狀態</th><th>操作</th></tr></thead><tbody>{list.orders.map(o=><tr key={o.id}><td>{o.customer.characterName}<small>{o.customer.server} · {o.id.slice(0,8)}</small></td>{other&&<td>{o.schedule.businessDate}<small>{when(o.schedule.startsAt)}～{when(o.schedule.endsAt)}</small></td>}<td>{fmt(o.total)} Gil</td><td>{statusName[o.status]}</td><td><button onClick={()=>void open(o.id)}>{o.status==='OPEN'?'繼續點餐':'查看明細'}</button></td></tr>)}</tbody></table></div>{!list.orders.length&&<p>沒有符合的訂單。</p>}{list.hasMore&&<button onClick={()=>{const current=sequence.current;setLoading(true);void api<OrderList>('/pos/order-list?'+new URLSearchParams({scheduleId:schedule,q:query,otherOpen:other?'1':'0',offset:String(list.orders.length)})).then(r=>{if(sequence.current===current)setList(old=>({orders:[...old.orders,...r.orders.filter(n=>!old.orders.some(o=>o.id===n.id))],hasMore:r.hasMore}));},e=>{if(sequence.current===current)setError(message(e));}).finally(()=>{if(sequence.current===current)setLoading(false);});}}>載入更多訂單</button>}</>}</section>
 {selected&&catalog&&<PosOrderDialog key={selected==='new'?'new':selected.id} initial={selected==='new'?undefined:selected} catalog={catalog} initialSchedule={catalog.currentScheduleId??(catalog.schedules.some(s=>s.id===schedule)?schedule:'')} close={()=>setSelected(undefined)} changed={o=>{if(!schedule&&!other)setSchedule(o.scheduleId);else setRevision(v=>v+1);}}/>}
 </section>;
}
