import { businessDay, taipeiTime } from '../../../shared/schedules';

/** Show after-midnight hours against the opening date (e.g. next-day 02:00 → 26:00). */
export function publicBusinessTime(startsAt: number, endsAt: number): string {
  const end = new Date(endsAt + 8 * 3_600_000);
  const days = (Date.parse(businessDay(endsAt)) - Date.parse(businessDay(startsAt))) / 86_400_000;
  const hour = String(end.getUTCHours() + days * 24).padStart(2, '0');
  const minute = String(end.getUTCMinutes()).padStart(2, '0');
  return `${taipeiTime(startsAt)}～${hour}:${minute}`;
}
