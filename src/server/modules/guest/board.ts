import {pendingApplication} from '../pos/service';
import {ApiError,type Actor} from '../../http/api';
import type {BoardPage,BoardTicket,BoardScene} from '../../../shared/guest-order';
import {operator,detail,visible,duty,scene} from './access';

function credentials(actor:Actor){
 return [actor.tokenHash,actor.id,Date.now(),actor.credentialVersion];
}

export async function boardScenes(db:D1Database,actor:Actor){
 const rows=await db.prepare(`${operator} SELECT g.schedule_id AS id,b.business_date AS businessDate,
  b.starts_at AS startsAt,g.stopped_at IS NOT NULL AS stopped
  FROM principal CROSS JOIN ${scene} WHERE admin OR ${duty}
  ORDER BY (g.stopped_at IS NULL) DESC,b.starts_at DESC,g.schedule_id`)
  .bind(...credentials(actor)).all<Omit<BoardScene,'stopped'>&{stopped:number}>();
 return rows.results.map(row=>({...row,stopped:!!row.stopped}));
}

type Row=Omit<BoardTicket,'history'|'lines'|'service'|'canOperate'|'pending'> & {
 history:string;lines:string;service:number;canOperate:number;pending:number;
};

// Filter before pagination. Only project the attendee labels, never credentials, staff
// profile fields, or the full submission (which may contain another provider's work).
export async function board(db:D1Database,actor:Actor,schedule:string,offset:number,reviewOnly=false):Promise<BoardPage>{
 const auth=credentials(actor);
 const [capability,rows]=await db.batch([
  db.prepare(`${operator} SELECT admin FROM principal CROSS JOIN ${scene}
    WHERE g.schedule_id=? AND (admin OR ${duty})`).bind(...auth,schedule),
  db.prepare(`${operator}
    SELECT o.id,o.state,coalesce(p.version,o.version) AS version,o.receipt_id AS receipt,o.total,s.submitted_at AS submittedAt,o.lines,
     o.provider_id IS NOT NULL AS service,(o.pending_reason IS NOT NULL OR EXISTS(SELECT 1 ${pendingApplication('o.receipt_id')})) AS pending,
     (SELECT json_group_array(json_object('action',a,'reason',why,'at',t,'by',coalesce(hp.nickname,'管理人員')))
      FROM (
       SELECT action a,reason why,occurred_at t,actor_id who FROM guest_events
        WHERE order_id=o.id AND action LIKE 'VOID_%'
       UNION ALL
       SELECT CASE WHEN action='VOID_REQUEST' THEN action
              WHEN json_extract(detail_json,'$.detail.decision')='APPROVED' THEN 'VOID_APPROVE'
              ELSE 'VOID_DENY' END,json_extract(detail_json,'$.detail.reason'),occurred_at,actor_id
        FROM order_events WHERE order_id=o.receipt_id AND action IN ('VOID_REQUEST','VOID_REVIEW')
       UNION ALL SELECT 'VOID_DIRECT',p.void_reason,p.voided_at,p.voided_by
        WHERE p.status='VOIDED' AND NOT EXISTS(SELECT 1 FROM order_events WHERE order_id=p.id
          AND action='VOID_REVIEW' AND json_extract(detail_json,'$.detail.decision')='APPROVED')
       ORDER BY t
      ) h LEFT JOIN users hu ON hu.id=h.who LEFT JOIN staff_profiles hp ON hp.id=hu.staff_id) AS history,
     json_extract(o.lines,'$[0].staffName') AS provider,
     ce.group_code AS "group",cc.character_name||' ＠ '||cc.server AS consumer,
     oc.character_name||' ＠ '||oc.server AS operator,
     coalesce(ap.nickname,au.username) AS acceptedBy,coalesce(cp.nickname,cu.username) AS collectedBy,
     (SELECT max(ev.occurred_at) FROM guest_events ev WHERE ev.order_id=o.id AND ev.action='ACCEPT') AS acceptedAt,
     (SELECT max(ev.occurred_at) FROM guest_events ev WHERE ev.order_id=o.id AND ev.action='COLLECT') AS collectedAt,
     (SELECT ev.reason FROM guest_events ev WHERE ev.order_id=o.id AND ev.action='REJECT' LIMIT 1) AS reason,
     ${duty} AND (o.provider_id IS NULL OR o.provider_id=staff) AS canOperate
    FROM principal CROSS JOIN ${detail}
    LEFT JOIN orders p ON p.id=o.receipt_id
    JOIN guest_entries ce ON ce.id=s.consumer_id JOIN customers cc ON cc.id=ce.customer_id
    JOIN guest_entries oe ON oe.id=s.operator_id JOIN customers oc ON oc.id=oe.customer_id
    LEFT JOIN users au ON au.id=o.accepted_by LEFT JOIN staff_profiles ap ON ap.id=au.staff_id
    LEFT JOIN users cu ON cu.id=o.collected_by LEFT JOIN staff_profiles cp ON cp.id=cu.staff_id
    WHERE s.schedule_id=? AND ${visible} ${reviewOnly?' AND admin AND pending':''}
    ORDER BY CASE WHEN o.state IN ('PENDING','ACCEPTED') THEN 0 ELSE 1 END,
      o.provider_id IS NULL, s.submitted_at DESC,o.id LIMIT 51 OFFSET ?`).bind(...auth,schedule,offset)
 ]);
 if(!capability!.results.length)throw new ApiError('FORBIDDEN');
 const tickets=(rows!.results as Row[]).slice(0,50).map(row=>({
  ...row,history:JSON.parse(row.history) as BoardTicket['history'],service:!!row.service,pending:!!row.pending,canOperate:!!row.canOperate,
  lines:(JSON.parse(row.lines) as BoardTicket['lines']).map(({name,quantity,unitPrice,unitLabel})=>
   ({name,quantity,unitPrice,unitLabel}))
 }));
 return {isAdmin:!!(capability!.results[0] as {admin:number}).admin,tickets,hasMore:rows!.results.length>50};
}

export async function recallable(db:D1Database,hash:string,schedule:string){
 const rows=await db.prepare(`SELECT o.id,o.version,o.provider_id IS NOT NULL AS service,json_extract(o.lines,'$[0].staffName') AS provider,
   c.character_name||' ＠ '||c.server AS consumer,o.total,s.submitted_at AS submittedAt
  FROM guest_entries me JOIN guest_submissions s ON s.operator_id=me.id
  JOIN guest_entries e ON e.id=s.consumer_id JOIN customers c ON c.id=e.customer_id
  JOIN guest_orders o ON o.submission_id=s.id JOIN guest_shifts g ON g.schedule_id=s.schedule_id
  WHERE me.session_hash=? AND me.schedule_id=? AND me.confirmed=1 AND me.group_code=e.group_code
    AND s.consumer_id<>me.id AND o.state='PENDING' AND g.stopped_at IS NULL
  ORDER BY s.submitted_at DESC,o.id`).bind(hash,schedule).all<{id:string;version:number;service:number;provider:string|null;consumer:string;total:number;submittedAt:number}>();
 return rows.results.map(t=>({...t,service:!!t.service}));
}
