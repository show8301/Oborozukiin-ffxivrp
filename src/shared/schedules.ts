export const AVAILABILITIES = ['YES','MAYBE','NO'] as const;
export type Availability = typeof AVAILABILITIES[number];
export type ScheduleStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';
export type BusinessTime = { id: string; businessDate: string; startsAt: number; endsAt: number };
export type Schedule = BusinessTime & { responseDeadline: number; status: ScheduleStatus; version: number };
export type Reply = { scheduleId: string; staffId: string; availability: Availability; note: string; updatedAt: number };
export type ScheduleList = { schedules: Schedule[]; replies: Reply[]; staff: { id: string; nickname: string; position: string; employmentStatus: string }[]; hasMore: boolean };
export type ScheduleEvent = { id: string; action: string; actor: string; occurredAt: number; detail: Record<string,unknown> };
export const statusNames = { PENDING: '候選', CONFIRMED: '已確認營業', CANCELLED: '已取消' };
export const availabilityNames = { YES: '可以', MAYBE: '不確定', NO: '不行' };
export function businessDay(timestamp: number) { return new Date(timestamp + 8 * 3600000).toISOString().slice(0,10); }
export function taipeiTime(timestamp: number) { return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(timestamp); }
