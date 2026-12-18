import type { StaffRanking } from '../../../shared/rankings';
import { ApiError } from '../../http/api';

// Same five-minute, revision-guarded D1 cache as the guest board. No process/CDN cache.
export async function staffRankings(db: D1Database, now = Date.now()): Promise<StaffRanking> {
  const month = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Taipei',year:'numeric',month:'2-digit'}).format(now);
  const [year,m] = month.split('-').map(Number);
  const start = Date.UTC(year!,m!-1,1)-8*3600000, end = Date.UTC(year!,m!,1)-8*3600000;
  for (let attempt=0;attempt<2;attempt++) {
    // One statement observes the revision and matching cache in the same DB snapshot.
    const cached = await db.prepare(`SELECT s.revision,c.result_json FROM ranking_state s
      LEFT JOIN staff_ranking_cache c ON c.revision=s.revision AND c.month=? AND c.expires_at>? WHERE s.id=1`)
      .bind(month,now).first<{revision:number;result_json:string|null}>();
    if (!cached) throw new ApiError('CONFLICT');
    if (cached.result_json) return JSON.parse(cached.result_json) as StaffRanking;
    // appointment_sources is the frozen monetary attribution of MENU/PERSONAL services.
    // The order's checkout time, not its original schedule, determines the month.
    const rows = (await db.prepare(`WITH revenue AS (
      SELECT a.staff_id,total(a.amount) AS amount FROM orders o
      JOIN appointment_sources a ON a.order_id=o.id
      JOIN staff_profiles p ON p.id=a.staff_id AND p.is_public=1 AND p.employment_status='ACTIVE'
      WHERE o.status='COMPLETED' AND o.completed_at>=? AND o.completed_at<?
      GROUP BY a.staff_id HAVING total(a.amount)>0
    ), ranked AS (SELECT staff_id,amount,rank() OVER(ORDER BY amount DESC) AS rank FROM revenue)
    SELECT r.staff_id AS staffId,p.nickname,s.media_id AS imageId,r.rank,r.amount
      FROM ranked r JOIN staff_profiles p ON p.id=r.staff_id
      LEFT JOIN staff_image_slots s ON s.staff_id=p.id AND s.slot=0
      WHERE r.rank<=10 ORDER BY r.rank,r.staff_id`).bind(start,end)
      .all<StaffRanking['entries'][number] & {amount:number}>()).results;
    if (rows.some(row=>!Number.isSafeInteger(row.amount))) throw new ApiError('CONFLICT','rankingOverflow');
    // Never serialize monetary amounts, even into the public cache.
    const result:StaffRanking = {month,entries:rows.map(row=>({staffId:row.staffId,nickname:row.nickname,imageId:row.imageId,rank:row.rank}))};
    const written = await db.prepare(`INSERT INTO staff_ranking_cache
      SELECT ?,?,?,? WHERE (SELECT revision FROM ranking_state WHERE id=1)=?
      ON CONFLICT(month) DO UPDATE SET result_json=excluded.result_json,expires_at=excluded.expires_at,revision=excluded.revision`)
      .bind(month,JSON.stringify(result),now+300000,cached.revision,cached.revision).run();
    if (written.meta.changes) return result;
  }
  throw new ApiError('CONFLICT');
}
