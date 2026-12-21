import { useState } from 'react';
import { SortableList } from '../menu/sortable-list';
import type { PersonalService,ExtraService } from '../../../shared/services';
import { EXTRA_SERVICES,serviceNames } from '../../../shared/services';
export function ServiceFields({offerings=[],services=[],onDirty=()=>{}}:{offerings?:ExtraService[];services?:PersonalService[];onDirty?:()=>void}){
 const [items,setItems]=useState(services);
 function update(id:string,change:Partial<PersonalService>){setItems(items.map(s=>s.id===id?{...s,...change}:s));onDirty();}
 return <><fieldset className="staff-common-services"><legend>可提供服務（名稱、價格及單位由菜單管理）</legend>{EXTRA_SERVICES.map(c=><label key={c} className="checkbox-field"><input type="checkbox" name="offerings" value={c} defaultChecked={offerings.includes(c)}/>{serviceNames[c]}</label>)}</fieldset>
 <fieldset className="staff-personal-services"><legend>個人服務</legend><p>單價乘數量計價；不換算工時。刪除不影響已成交紀錄。</p>
 <input type="hidden" name="personalServices" value={JSON.stringify(items)}/>
 {items.length===0&&<p>尚無個人服務。</p>}{items.length>0&&<SortableList rows={items.map(s=>({...s,version:0}))} label="個人服務排序" disabled={false}
 onDirty={()=>onDirty()} onBusy={()=>{}} save={async()=>{}} onReorder={rows=>setItems(rows.map(({id,name,price,unitLabel})=>({id,name,price,unitLabel})))}>
 {s=><div className="personal-service-row" key={s.id}>
 <label>服務 {items.findIndex(item=>item.id===s.id)+1} 名稱<input value={s.name} required maxLength={100} onChange={e=>update(s.id,{name:e.target.value})}/></label>
 <label>服務 {items.findIndex(item=>item.id===s.id)+1} 單價（Gil）<input type="number" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} value={s.price} onChange={e=>update(s.id,{price:Number(e.target.value)})}/></label>
 <label>服務 {items.findIndex(item=>item.id===s.id)+1} 單位<input value={s.unitLabel} required maxLength={40} onChange={e=>update(s.id,{unitLabel:e.target.value})}/></label>
 <button type="button" onClick={()=>{setItems(items.filter(x=>x.id!==s.id));onDirty();}}>刪除服務 {items.findIndex(item=>item.id===s.id)+1}</button></div>}</SortableList>}
 <button type="button" disabled={items.length>=20} onClick={()=>{setItems([...items,{id:crypto.randomUUID(),name:'',price:0,unitLabel:'次'}]);onDirty();}}>新增個人服務</button><small>每位店員最多 20 個可用服務；儲存時一併送出。</small></fieldset></>;
}
export function serviceForm(data:FormData){return {offerings:data.getAll('offerings'),personalServices:JSON.parse(String(data.get('personalServices')??'[]')) as PersonalService[]};}
