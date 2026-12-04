import { describe, expect, it } from 'vitest';
import { earningsBuckets, periodKey, workingDays, type DriverLeg } from '../src/lib/driver-portal';
const leg = (o: Partial<DriverLeg>): DriverLeg => ({ id: 'a', trip_id: 't', leg_key: 'outbound', leg_date: '2026-12-07', start_time: null, end_time: null, status: 'completed', completed_at: '2026-12-07T15:00:00Z', payout_cents: 4500, payout_kind: 'w2', from_address: null, from_city: null, to_address: null, to_city: null, patient: null, provider_name: 'P', driver_id: 'd', ...o });
describe('driver earnings', () => {
  it('split round trip: each completed leg pays once, uncompleted legs pay nothing', () => {
    const legs = [leg({ id: 'out' }), leg({ id: 'ret', leg_key: 'return', payout_cents: 3000, status: 'scheduled', completed_at: null })];
    expect(earningsBuckets(legs, 'daily')).toEqual([{ key: '2026-12-07', cents: 4500, legs: 1 }]);
    const done = [legs[0]!, { ...legs[1]!, status: 'completed' as const, completed_at: '2026-12-08T14:00:00Z' }];
    expect(earningsBuckets(done, 'weekly')).toEqual([{ key: '2026-12-07', cents: 7500, legs: 2 }]);
  });
  it('a repeated row (retry) is counted once', () => {
    expect(earningsBuckets([leg({}), leg({})], 'monthly')).toEqual([{ key: '2026-12', cents: 4500, legs: 1 }]);
  });
  it('completion date uses Florida Eastern time', () => {
    expect(earningsBuckets([leg({ completed_at: '2027-01-01T03:00:00Z' })], 'yearly')[0]!.key).toBe('2026');
  });
  it('weeks start Monday', () => { expect(periodKey('2026-12-13', 'weekly')).toBe('2026-12-07'); });
  it('working days read the weekly shift', () => {
    expect(workingDays({ mode: 'weekly', days: { '1': { start: '08:00', end: '16:00' }, '0': { off: true } } }).slice(0, 2)).toEqual([{ day: 'Sunday', hours: 'Off' }, { day: 'Monday', hours: '08:00–16:00' }]);
  });
});
