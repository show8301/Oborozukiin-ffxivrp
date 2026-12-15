import { ApiError } from '../../http/api';
import type { Actor } from '../../http/api';
import type { Customer } from '../../../shared/pos';
import { commit } from './service';
import { customerColumns,customerDto,guard,orderDto } from './repository';
import type { OrderRow } from './repository';
export type Filters={orderNo:string;characterName:string;server:string;status:string;dateField:'created'|'completed';from:number|null;to:number|null;customerId:string};
export function condition(f:Filters){
 const clauses:string[]=[],params:(string|number)[]=[];
 if(f.orderNo){clauses.push(f.orderNo.length===36?'o.id=?':'instr(o.id,?)>0');params.push(f.orderNo);}
 if(f.characterName){clauses.push("(instr(json_extract(o.customer_json,'$.characterName'),?)>0 OR instr(c.character_name,?)>0)");params.push(f.characterName,f.characterName);}
 if(f.server){clauses.push("json_extract(o.customer_json,'$.server')=?");params.push(f.server);}
 if(f.status){clauses.push('o.status=?');params.push(f.status);}
 if(f.customerId){clauses.push('o.customer_id=?');params.push(f.customerId);}
 const date=f.dateField==='completed'?'o.completed_at':'o.created_at';
 if(f.dateField==='completed')clauses.push('o.completed_at IS NOT NULL');
 if(f.from!==null){clauses.push(date+'>=?');params.push(f.from);}
 if(f.to!==null){clauses.push(date+'<?');params.push(f.to);}
 return {sql:clauses.join(' AND ')||'1=1',params};
}
export async function records(db:D1Database,f:Filters,offset:number){
 const {sql,params}=condition(f);const result=await db.batch([
 db.prepare(`SELECT o.*,u.username AS creator,v.username AS completer FROM orders o JOIN customers c ON c.id=o.customer_id JOIN users u ON u.id=o.created_by LEFT JOIN users v ON v.id=o.completed_by WHERE ${sql} ORDER BY o.created_at DESC,o.id LIMIT 51 OFFSET ?`).bind(...params,offset),
 db.prepare(`SELECT count(*) AS matched,count(CASE WHEN o.status='COMPLETED' THEN 1 END) AS effectiveCount,total(CASE WHEN o.status='COMPLETED' THEN o.total ELSE 0 END) AS effectiveTotal FROM orders o JOIN customers c ON c.id=o.customer_id WHERE ${sql}`).bind(...params),
 ]);
 const summary=result[1]!.results[0] as {matched:number;effectiveCount:number;effectiveTotal:number};if(!Number.isSafeInteger(summary.effectiveTotal))throw new ApiError('CONFLICT','summaryOverflow');
 return {orders:(result[0]!.results as (OrderRow & {creator:string;completer:string|null})[]).slice(0,50).map(r=>({...orderDto(r),creator:r.creator,completer:r.completer})),hasMore:result[0]!.results.length>50,summary};
}
export async function history(db:D1Database,id:string,offset:number){
 const c=await db.prepare(`SELECT ${customerColumns} FROM customers WHERE id=?`).bind(id).first<Customer>();if(!c)throw new ApiError('NOT_FOUND');
 const events=(await db.prepare('SELECT e.detail_json,e.occurred_at,u.username AS actor FROM customer_events e JOIN users u ON u.id=e.actor_id WHERE customer_id=? ORDER BY e.occurred_at DESC LIMIT 50').bind(id).all()).results;
 return {customer:customerDto(c),...await records(db,{orderNo:'',characterName:'',server:'',status:'',dateField:'created',from:null,to:null,customerId:id},offset),events};
}
export async function changeCustomer(db:D1Database,actor:Actor,id:string,key:string,version:number,characterName:string,server:string,hideRanking:boolean,requestId:string){
 const payload=JSON.stringify({changeCustomer:{id,version,characterName,server,hideRanking}});
 await commit(db,actor,key,payload,id,[guard(db,'EXISTS(SELECT 1 FROM customers WHERE id=? AND version=?)',[id,version]),
 db.prepare(`INSERT INTO customer_events VALUES(?,?,?,json_object('before',json((SELECT json_object('characterName',character_name,'server',server,'hideRanking',hide_ranking) FROM customers WHERE id=?)),'after',json(?),'requestId',?),?)`).bind(crypto.randomUUID(),id,actor.id,id,JSON.stringify({characterName,server,hideRanking}),requestId,Date.now()),
 db.prepare('UPDATE customers SET character_name=?,name_key=?,server=?,hide_ranking=?,version=version+1,updated_at=? WHERE id=?').bind(characterName,characterName.normalize('NFKC').toLocaleLowerCase('en-US'),server,Number(hideRanking),Date.now(),id),
 db.prepare('UPDATE ranking_state SET revision=revision+1 WHERE id=1'),
 ],true);
}
export function csvCell(v:unknown){let s=String(v??'');if(/^[\s]*[=+\-@\t\r\n]/u.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
// A bounded single-statement snapshot prevents pagination from mixing concurrent edits.
// 10,000 rows is an export memory guard; larger queries must narrow their filters.
export async function exportCsv(db:D1Database,f:Filters){
 const {sql,params}=condition(f);
 const rows=(await db.prepare(`SELECT o.id,json_extract(o.customer_json,'$.characterName') AS name,json_extract(o.customer_json,'$.server') AS server,o.total,o.status,o.created_at,o.completed_at,u.username AS creator,v.username AS completer FROM orders o JOIN customers c ON c.id=o.customer_id JOIN users u ON u.id=o.created_by LEFT JOIN users v ON v.id=o.completed_by WHERE ${sql} ORDER BY o.created_at DESC,o.id LIMIT 10001`).bind(...params).all<{id:string;name:string;server:string;total:number;status:string;created_at:number;completed_at:number|null;creator:string;completer:string|null}>()).results;
 if(rows.length>10000)throw new ApiError('PAYLOAD_TOO_LARGE','export');
 const header=['訂單編號','角色名稱','伺服器','總金額','狀態','建立時間 UTC','結帳時間 UTC','建單人員','結帳人員'];
 return '\uFEFF'+header.map(csvCell).join(',')+'\r\n'+rows.map(r=>[r.id,r.name,r.server,r.total,r.status,new Date(r.created_at).toISOString(),r.completed_at?new Date(r.completed_at).toISOString():'',r.creator,r.completer].map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export async function rankings(db:D1Database,now=Date.now()){
 const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit'}).format(now);const [y,m]=month.split('-').map(Number);const start=Date.UTC(y!,m!-1,1)-8*3600000,end=Date.UTC(y!,m!,1)-8*3600000;
 for(let attempt=0;attempt<2;attempt++){
 const [cached,state]=await db.batch([db.prepare('SELECT result_json FROM ranking_cache c JOIN ranking_state s ON s.id=1 AND s.revision=c.revision WHERE c.month=? AND c.expires_at>?').bind(month,now),db.prepare('SELECT revision FROM ranking_state WHERE id=1')]);
 if(cached!.results[0])return JSON.parse((cached!.results[0] as {result_json:string}).result_json) as Ranking;
 const revision=(state!.results[0] as {revision:number}).revision;
 const rows=(await db.prepare(`WITH spend AS (SELECT c.id,c.character_name AS characterName,c.server,total(o.total) AS amount FROM orders o JOIN customers c ON c.id=o.customer_id WHERE o.status='COMPLETED' AND o.completed_at>=? AND o.completed_at<? AND c.hide_ranking=0 GROUP BY c.id HAVING total(o.total)>0), ranked AS (SELECT characterName,server,amount,rank() OVER(ORDER BY amount DESC) AS rank FROM spend) SELECT * FROM ranked WHERE rank<=10 ORDER BY rank,characterName,server`).bind(start,end).all<Ranking['entries'][number]>()).results;
 if(rows.some(r=>!Number.isSafeInteger(r.amount)))throw new ApiError('CONFLICT','rankingOverflow');const result={month,entries:rows};
 const written=await db.prepare('INSERT INTO ranking_cache SELECT ?,?,?,? WHERE (SELECT revision FROM ranking_state WHERE id=1)=? ON CONFLICT(month) DO UPDATE SET result_json=excluded.result_json,expires_at=excluded.expires_at,revision=excluded.revision').bind(month,JSON.stringify(result),now+300000,revision,revision).run();
 if(written.meta.changes)return result;
 }
 throw new ApiError('CONFLICT');
}
export type Ranking={month:string;entries:{characterName:string;server:string;amount:number;rank:number}[]};
