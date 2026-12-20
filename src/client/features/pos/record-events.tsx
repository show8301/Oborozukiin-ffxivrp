const object = (value:unknown):Record<string,unknown> => value && typeof value==='object' && !Array.isArray(value)?value as Record<string,unknown>:{};
const text = (value:unknown) => typeof value==='string'?value:'';
const gil = (value:unknown) => typeof value==='number'?`${value.toLocaleString('zh-TW')} Gil`:null;
const actions:Record<string,string> = {OPENED:'建立訂單',CART_UPDATED:'更新訂單明細',SYNC:'套用菜單變更',COMPLETE:'完成結帳',CANCEL:'取消未結單',VOID:'整筆作廢'};
const visibility = (value:unknown) => value===true||value===1?'不公開':'公開';

// Historic payloads have several shapes. Unknown fields remain in original details.
export function describeRecordEvent(raw:unknown,customer=false) {
  const event=object(raw);
  let payload:Record<string,unknown>={};
  try {payload=object(typeof event.detail_json==='string'?JSON.parse(event.detail_json):event.detail_json);} catch { /* Preserve malformed legacy data below. */ }
  const detail=object(payload.detail),before=object(payload.before),after=object(payload.after),previous=object(detail.previous);
  const changes:string[]=[];
  if(customer){
    for(const [key,label] of [['characterName','角色名稱'],['server','伺服器'],['hideRanking','消費榜公開狀態']] as const){
      if(before[key]===undefined||after[key]===undefined)continue;
      const oldValue=key==='hideRanking'?visibility(before[key]):text(before[key]),newValue=key==='hideRanking'?visibility(after[key]):text(after[key]);
      if(oldValue!==newValue)changes.push(`${label}：${oldValue} → ${newValue}`);
    }
  }else{
    if(gil(previous.total))changes.push(`異動前總額：${gil(previous.total)}`);
    if(Array.isArray(detail.lines))for(const rawLine of detail.lines){
      const line=object(rawLine);
      changes.push(`${text(line.name)||'未記載品名'}${text(line.staffName)?'／'+text(line.staffName):''} × ${typeof line.quantity==='number'?line.quantity:'—'}${text(line.unitLabel)?' '+text(line.unitLabel):''} · 單價 ${gil(line.unitPrice)||'未記載'}`);
    }
    if(gil(detail.minimumCharge))changes.push(`補低消差額：${gil(detail.minimumCharge)}`);
    if(typeof detail.note==='string')changes.push(`記錄的備註：${detail.note||'無'}`);
    if(text(detail.reason))changes.push(`原因：${text(detail.reason)}`);
  }
  return {title:customer?'更正客人資料':actions[text(event.action)]??'其他訂單異動',actor:text(event.actor)||'未記載操作者',time:typeof event.occurred_at==='number'?new Date(event.occurred_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false}):'未記載時間',changes};
}

export function RecordEvents({events,customer=false}:{events:unknown[];customer?:boolean}) {
  return events.length?<ol className="record-event-list">{events.map((raw,index)=>{
    const event=describeRecordEvent(raw,customer);
    return <li key={index}><header><strong>{event.title}</strong><span>{event.time}</span></header><p>操作者：{event.actor}</p>
      {event.changes.length?<ul aria-label="此筆紀錄的變更或快照">{event.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>:<p>此筆沒有逐欄變更內容，可查看原始資料。</p>}
      <details><summary>原始資料</summary><pre>{JSON.stringify(raw,null,2)}</pre></details>
    </li>;
  })}</ol>:<p>尚無異動紀錄。</p>;
}
