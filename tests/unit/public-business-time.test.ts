import { describe, expect, it } from 'vitest';
import { publicBusinessTime } from '../../src/client/features/schedules/public-business-time';

const time = (value: string) => Date.parse(value);
describe('public business hours relative to the opening date', () => {
  it.each([
    ['2026-12-19T21:00:00+08:00', '2026-12-19T23:30:00+08:00', '2026/12/19 21:00～23:30'],
    ['2026-12-19T21:00:00+08:00', '2026-12-20T00:00:00+08:00', '2026/12/19 21:00～24:00'],
    ['2026-12-19T21:00:00+08:00', '2026-12-20T02:00:00+08:00', '2026/12/19 21:00～26:00'],
    ['2026-12-31T21:00:00+08:00', '2027-01-01T02:15:00+08:00', '2026/12/31 21:00～26:15'],
    ['2026-12-19T13:00:00Z', '2026-12-19T18:00:00Z', '2026/12/19 21:00～26:00'],
  ])('formats %s to %s', (start, end, expected) => {
    expect(publicBusinessTime(time(start), time(end))).toBe(expected);
  });
});
