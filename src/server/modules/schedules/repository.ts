import type { Schedule } from '../../../shared/schedules';
export const columns = `id,business_date AS businessDate,starts_at AS startsAt,ends_at AS endsAt,response_deadline AS responseDeadline,status,version`;
export function readSchedule(db: D1Database,id: string) { return db.prepare(`SELECT ${columns} FROM business_dates WHERE id=?`).bind(id).first<Schedule>(); }
export function scheduleGuard(db: D1Database,id: string,version: number,states: string[]) {
  return db.prepare(`INSERT INTO media_conflict_guard SELECT EXISTS(SELECT 1 FROM business_dates WHERE id=? AND version=? AND version<9007199254740991 AND status IN (SELECT value FROM json_each(?)))`).bind(id,version,JSON.stringify(states));
}
