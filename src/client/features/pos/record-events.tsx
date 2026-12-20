import { describeRecordEvent } from './record-event-details';

export function RecordEvents({events,customer=false}:{events:unknown[];customer?:boolean}) {
  return events.length?<ol className="record-event-list">{events.map((raw,index)=>{
    const event=describeRecordEvent(raw,customer);
    return <li key={index}><header><strong>{event.title}</strong><span>{event.time}</span></header><p>操作者：{event.actor}</p>
      {event.changes.length?<ul aria-label="此筆紀錄的變更或快照">{event.changes.map((change,i)=><li key={i}>{change}</li>)}</ul>:<p>此筆沒有逐欄變更內容，可查看原始資料。</p>}
      <details><summary>原始資料</summary><pre>{JSON.stringify(raw,null,2)}</pre></details>
    </li>;
  })}</ol>:<p>尚無異動紀錄。</p>;
}
