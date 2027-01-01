import {useEffect,useState} from 'react';
import type {Cutover,Mode} from '../../../shared/cutover';
import {api,jsonRequest,message} from '../api';
import './guest.css';

const names:Record<Mode,string>={
 LEGACY:'舊 POS',DRAIN:'舊單核對中',LIVE:'客人自助點餐',RECOVERY:'暫停入場及送單'
};
const path='/admin/cutover';
export function CutoverPage(){
 const [data,setData]=useState<Cutover>(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [revision,reload]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  api<Cutover>(path,{signal:controller.signal}).then(row=>{
   if(!controller.signal.aborted)setData(row);
  }).catch(e=>{if(!controller.signal.aborted)setError(message(e));});
  return ()=>controller.abort();
 },[revision]);
 async function switchTo(mode:Mode){
  if(!data||busy||!window.confirm('切換至「'+names[mode]+'」？請通知操作人員重新整理頁面。'))return;
  setBusy(true);
  try{
   await api(path,jsonRequest('POST',{mode,revision:data.revision}));
   location.reload();
  }catch(e){setError(message(e));setBusy(false);reload(n=>n+1);}
 }
 function button(mode:Mode,label:string,locked=false){
  return <button className="accent" disabled={busy||locked} onClick={()=>void switchTo(mode)}>{label}</button>;
 }
 return <section className="arrival cutover-panel">
  <header><h1>點餐入口切換</h1><p>設定適用所有場次。帳號與歷史成交紀錄會保留。</p></header>
  {error&&<p role="alert">{error}</p>}
  <button disabled={busy} onClick={()=>{setError('');reload(n=>n+1);}}>重新核對</button>
  {data&&<>
   <article><h2>{names[data.mode]}</h2>
    <p>所有場次舊 POS 未結單 {data.open} 張</p>
    {data.mode==='LEGACY'&&<><p>先停止新增舊單，再逐筆處理既有訂單。</p>{button('DRAIN','停止新增舊單')}</>}
    {data.mode==='DRAIN'&&<>
     <p><a href="/pos">逐場查詢與結清舊單</a> · 所有舊單結清或取消後才可切換。</p>
     <p>啟用後，舊 POS 角色將失去操作權限。發生問題時只能暫停新送單並接續處理原單。</p>
     {button('LIVE','啟用自助點餐',data.open>0)} {button('LEGACY','取消核對並恢復舊開單')}
    </>}
    {data.mode==='LIVE'&&<p>舊 POS 已停用。若暫停入場，當班店員仍可依原價接手已送出的訂單。</p>}
    {data.mode==='LIVE'&&button('RECOVERY','暫停新入場與送單')}
    {data.mode==='RECOVERY'&&<><p>保留已成立的訂單。請核對原場次、收款與作廢紀錄後再恢復。</p>{button('LIVE','恢復自助點餐')}</>}
   </article>
   <article><h2>自助點餐 · 全場次</h2>
    <p>待接 {data.waiting} 張 · 待收款 {data.unpaid} 張 · 作廢待審 {data.reviews} 張</p>
    {(data.mode==='LIVE'||data.mode==='RECOVERY')&&<p><a href="/admin/duty">原場次處理及審核</a> · <a href="/desk">櫃檯</a> · <a href="/order" target="_blank" rel="noreferrer">客人點餐</a></p>}
    <a href="/admin/orders">成交紀錄與歷史查詢</a>
   </article>
  </>}
 </section>;
}
