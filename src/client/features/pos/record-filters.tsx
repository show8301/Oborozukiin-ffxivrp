import { useId, useState } from 'react';
import { SERVERS } from '../../../shared/pos';
import { statusName } from './order-status';

const initial = {orderNo:'',characterName:'',server:'',status:'',dateField:'created',from:'',to:''};
export function RecordsFilters({query,busy,ready,submit}:{query:string;busy:boolean;ready:boolean;submit:(query:string)=>void}) {
  const [draft,setDraft] = useState(initial);
  const summaryId = useId();
  const pending = new URLSearchParams(Object.entries(draft).filter(([key,value]) => value && !(key==='dateField' && value==='created'))).toString();
  const dirty = pending!==query;
  const applied = new URLSearchParams(query);
  const status = applied.get('status') as keyof typeof statusName | null;
  const summary = [applied.get('orderNo') && `訂單編號：${applied.get('orderNo')}`,applied.get('characterName') && `角色名稱包含：${applied.get('characterName')}`,applied.get('server') && `伺服器：${applied.get('server')}`,status && `狀態：${statusName[status]}`, (applied.get('from') || applied.get('to')) && `日期範圍：${applied.get('from')||'不限'} ～ ${applied.get('to')||'不限'}`].filter(Boolean);
  const update = (key:keyof typeof initial,value:string) => setDraft(previous=>({...previous,[key]:value}));
  const advancedCount = [draft.orderNo,draft.server,draft.from,draft.to,draft.dateField!=='created'].filter(Boolean).length;
  return <>
    <form className="admin-record-filters" onSubmit={event=>{event.preventDefault();submit(pending);}}>
      <fieldset disabled={busy} className="record-filter-basic"><legend>查找消費紀錄</legend>
        <label>角色名稱<input name="characterName" maxLength={100} value={draft.characterName} onChange={e=>update('characterName',e.target.value)}/></label>
        <label>狀態<select name="status" value={draft.status} onChange={e=>update('status',e.target.value)}><option value="">全部狀態</option>{Object.entries(statusName).map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
        <button className="portal-primary" type="submit">查詢</button>
      </fieldset>
      <details className="record-filter-more"><summary>更多篩選{advancedCount>0?`（已設定 ${advancedCount} 項）`:''}</summary>
        <fieldset disabled={busy} className="record-filter-advanced"><legend className="record-sr-only">進階查詢條件</legend>
          <label>訂單編號<input name="orderNo" maxLength={100} value={draft.orderNo} onChange={e=>update('orderNo',e.target.value)}/></label>
          <label>伺服器<select name="server" value={draft.server} onChange={e=>update('server',e.target.value)}><option value="">全部</option>{SERVERS.map(server=><option key={server}>{server}</option>)}</select></label>
          <label>日期基準<select name="dateField" value={draft.dateField} onChange={e=>update('dateField',e.target.value)}><option value="created">建立時間</option><option value="completed">結帳時間</option></select></label>
          <label>從<input name="from" type="date" value={draft.from} onChange={e=>update('from',e.target.value)}/></label>
          <label>至（含當日）<input name="to" type="date" value={draft.to} onChange={e=>update('to',e.target.value)}/></label>
        </fieldset>
      </details>
      <p className="record-filter-notice" role="status">{busy?'正在處理，請稍候…':dirty?'篩選條件尚未套用，請按「查詢」。':'條件已套用；修改後請重新查詢。'}</p>
    </form>
    <div className="record-applied" aria-labelledby={summaryId}>
      <h2 id={summaryId}>目前查詢條件</h2><p>{summary.length?summary.join('；'):'全部訂單・不限日期與狀態'}；日期基準：{applied.get('dateField')==='completed'?'結帳時間（僅含有結帳時間的訂單）':'建立時間'}</p>
      {busy||dirty||!ready?<button type="button" disabled>匯出目前查詢結果 CSV</button>:<a className="record-export" href={'/api/admin/orders/export?'+query} download>匯出目前查詢結果 CSV</a>}
      <small>{dirty?'請先套用篩選條件，再匯出。':'匯出依上方已套用條件，包含全部分頁。'}單次最多 10,000 筆。</small>
    </div>
  </>;
}
