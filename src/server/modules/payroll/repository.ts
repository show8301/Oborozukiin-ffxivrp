import type { PayRow, PayrollPreview } from '../../../shared/payroll';
export type Settlement={id:string;schedule_id:string;business_date:string;starts_at:number;snapshot_json:string;created_at:number};
export type Frozen=PayrollPreview&{formula:'ATTENDANCE_V1';revision:number};
export type Debt={id:string;staff_id:string;nickname:string;order_id:string;amount:number;remaining:number;starts_at:number};
export async function epoch(db:D1Database){return (await db.prepare('SELECT revision FROM payroll_state WHERE id=1').first<number>('revision'))!;}
export async function debts(db:D1Database,staffId:string|null=null){return (await db.prepare(`SELECT d.id,d.staff_id,p.nickname,d.order_id,d.amount,d.amount-COALESCE((SELECT SUM(amount) FROM payroll_offsets x WHERE x.debt_id=d.id),0) AS remaining,s.starts_at FROM payroll_debts d JOIN payroll_settlements s ON s.id=d.settlement_id JOIN staff_profiles p ON p.id=d.staff_id WHERE (? IS NULL OR d.staff_id=?) ORDER BY d.created_at,d.id`).bind(staffId,staffId).all<Debt>()).results;}
export async function settlement(db:D1Database,scheduleId:string){return db.prepare('SELECT * FROM payroll_settlements WHERE schedule_id=?').bind(scheduleId).first<Settlement>();}
export function parseFrozen(s:Settlement){return JSON.parse(s.snapshot_json) as Frozen;}
export type EntryRow={settlement_id:string;staff_id:string;nickname:string;gross:number;deduction:number;net:number;snapshot_json:string;business_date:string;schedule_id:string;amount:number|null;paid_at:number|null};
export function entryDto(r:EntryRow){return {settlementId:r.settlement_id,scheduleId:r.schedule_id,businessDate:r.business_date,staffId:r.staff_id,nickname:r.nickname,gross:r.gross,deduction:r.deduction,net:r.net,paid:r.amount??0,paidAt:r.paid_at,snapshot:JSON.parse(r.snapshot_json) as PayRow};}
