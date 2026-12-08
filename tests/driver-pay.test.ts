import { describe, expect, it } from 'vitest';
import { driverPayEntries, hourlyEntries, legEntries, type W2Terms } from '../src/lib/driver-pay';

const hourly: W2Terms = { driver_id: 'w2', pay_basis: 'hourly', rate_cents: 2000, overtime_weekly_hours: 40, overtime_multiplier: 1.5 };
const leg = (id: string, driver: string, day: string, cents: number | null) => ({ id, driver_id: driver, leg_date: day, status: 'completed', completed_at: `${day}T15:00:00Z`, payout_cents: cents });

describe('W-2 hourly pay', () => {
  it('pays the approved shift span including gaps, overlapping legs counted once', () => {
    // 8:00-16:00 approved; two overlapping legs inside it add nothing extra.
    const shifts = [{ driver_id: 'w2', work_date: '2026-12-07', start_time: '08:00', end_time: '16:00' }];
    const e = driverPayEntries([leg('a', 'w2', '2026-12-07', 1500), leg('b', 'w2', '2026-12-07', 1500)], [hourly], shifts);
    expect(e).toHaveLength(1);
    expect(e[0]?.cents).toBe(8 * 2000);
  });
  it('pays minutes past the weekly threshold at the overtime multiplier', () => {
    const shifts = ['06', '07', '08', '09', '10'].map(d => ({ driver_id: 'w2', work_date: `2026-12-${d}`, start_time: '07:00', end_time: '16:00' })); // 5 x 9h = 45h, Sun-Thu
    const e = hourlyEntries(shifts, hourly);
    expect(e.reduce((s, x) => s + (x.overtimeMinutes ?? 0), 0)).toBe(5 * 60);
    expect(e.reduce((s, x) => s + x.cents, 0)).toBe(40 * 2000 + 5 * 3000);
  });
  it('restarts overtime each Sunday week', () => {
    const shifts = [{ driver_id: 'w2', work_date: '2026-12-12', start_time: '00:00', end_time: '23:59' }, { driver_id: 'w2', work_date: '2026-12-13', start_time: '08:00', end_time: '10:00' }];
    expect(hourlyEntries(shifts, { ...hourly, overtime_weekly_hours: 30 }).at(-1)?.overtimeMinutes).toBe(0);
  });
  it('keeps a legacy recorded payout on a day with no approved shift', () => {
    expect(legEntries([leg('old', 'w2', '2026-11-01', 4200)], [hourly], []).map(x => x.cents)).toEqual([4200]);
  });
});

describe('per-leg and contractor payouts', () => {
  it('independent outbound and return contractor payouts each count once', () => {
    const e = legEntries([leg('out', 'w9a', '2026-12-07', 3500), leg('ret', 'w9b', '2026-12-07', 2800), leg('out', 'w9a', '2026-12-07', 3500)], [], []);
    expect(e.map(x => [x.id, x.cents])).toEqual([['out', 3500], ['ret', 2800]]);
  });
  it('W-2 flat per-leg uses the flat rate when no payout was recorded', () => {
    const flat: W2Terms = { ...hourly, pay_basis: 'per_leg', rate_cents: 2500 };
    expect(legEntries([leg('x', 'w2', '2026-12-07', null), leg('y', 'w2', '2026-12-07', 3000)], [flat], []).map(x => x.cents)).toEqual([2500, 3000]);
  });
  it('ignores legs that are not completed', () => {
    expect(legEntries([{ ...leg('p', 'w9a', '2026-12-07', 100), status: 'scheduled' }], [], [])).toEqual([]);
  });
});
