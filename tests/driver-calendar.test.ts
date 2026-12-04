import { describe, expect, it } from 'vitest';
import { calendarRange, clockTime, earningsBuckets, navigateCalendar, todayLocal } from '../src/lib/driver-portal';
describe('driver calendar and earnings boundaries', () => {
  it('Today uses the actual local date, not UTC', () => { const date = new Date(2026, 11, 4, 23, 45); expect(todayLocal(date)).toBe('2026-12-04'); });
  it('day selection has no thirty-day horizon', () => { expect(calendarRange('2028-06-15', 'day')).toEqual({ from: '2028-06-15', to: '2028-06-15' }); });
  it('week includes all seven selected days, crossing year', () => { expect(calendarRange('2027-01-01', 'week')).toEqual({ from: '2026-12-28', to: '2027-01-03' }); });
  it('month includes leap day', () => { expect(calendarRange('2028-02-20', 'month')).toEqual({ from: '2028-02-01', to: '2028-02-29' }); });
  it('month navigation cannot skip February from January 31', () => { expect(navigateCalendar('2027-01-31', 'month', 1)).toBe('2027-02-01'); });
  it('12 and 24 hour preferences preserve actual pickup time', () => { expect(clockTime('13:05:00', '12')).toBe('1:05 PM'); expect(clockTime('13:05:00', '24')).toBe('13:05'); });
  it('all-history pay survives a future schedule selection and duplicate completion retries', () => {
    const row = { id: 'outbound', leg_date: '2020-01-02', driver_id: 'd1', provider_name: 'P', status: 'completed' as const, completed_at: '2020-01-02T15:00:00Z', payout_cents: 4500 };
    expect(earningsBuckets([row, row, { ...row, id: 'return', status: 'scheduled', completed_at: null, payout_cents: 3000 }], 'yearly')).toEqual([{ key: '2020', cents: 4500, legs: 1 }]);
  });
});
