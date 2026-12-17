import { describe, expect, it } from 'vitest';
import { driverEarningsReport, earningsCells, earningsPeriod, stepEarningsPeriod, localDay, type DriverAdjustment, type Period } from '../src/lib/driver-portal';
import { driverPayEntries, type PayLeg } from '../src/lib/driver-pay';
import { DRIVER_DEMO_EARNINGS } from '../src/components/driver/driver-demo';
import { buildDriverPeriodPdf, driverPeriodPdfName } from '../src/lib/driver-period-pdf';
import { settlementReconciliation } from '../src/lib/network-settlement-rules';

const entries = (legs = DRIVER_DEMO_EARNINGS, terms: any[] = [], shifts: any[] = []) => driverPayEntries(legs as PayLeg[], terms, shifts, l => localDay(l.completed_at!));
const report = (p: Period, day: string, adjustments: DriverAdjustment[] = []) => driverEarningsReport(entries(), DRIVER_DEMO_EARNINGS, adjustments, p, day);
/** Text drawn into the (uncompressed) PDF, in order. */
const pdfText = (r: ReturnType<typeof report>) => [...buildDriverPeriodPdf(r, 'Jordan Demo').output().matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map(m => m[1]!.replace(/\\([()\\])/g, '$1'));

describe('Pass 5 driver earnings', () => {
  it('approved week Dec 7–13 (Monday–Sunday): 2 Round Trip legs $75 + 1 One Way leg $45 = 3 completed legs and $120 once', () => {
    const r = report('weekly', '2026-12-10');
    expect([r.from, r.to, r.caption]).toEqual(['2026-12-07', '2026-12-13', 'Dec 7 – Dec 13, 2026']);
    expect(earningsCells(r).body).toEqual([['12/08/26', 'Round Trip', '2', '—', '—', '$75.00'], ['12/10/26', 'One Way', '1', '—', '—', '$45.00']]);
    expect(r.totals).toMatchObject({ legs: 3, payCents: 12000 });
    // A repeated row (retry or overlapping page) never counts twice.
    expect(driverEarningsReport([...entries(), ...entries()], [...DRIVER_DEMO_EARNINGS, ...DRIVER_DEMO_EARNINGS], [], 'weekly', '2026-12-07').totals).toMatchObject({ legs: 3, payCents: 12000 });
  });
  it('adjacent boundaries: Sunday Dec 6 and Monday Dec 14 belong to the neighbouring weeks, and every anchor day inside the week gives the same week', () => {
    for (const d of ['2026-12-07', '2026-12-13']) expect(report('weekly', d).totals.payCents).toBe(12000);
    expect(report('weekly', '2026-12-06')).toMatchObject({ from: '2026-11-30', to: '2026-12-06', totals: { legs: 1, payCents: 2500 } });
    expect(report('weekly', '2026-12-14')).toMatchObject({ from: '2026-12-14', to: '2026-12-20', totals: { legs: 1, payCents: 3000 } });
    expect(stepEarningsPeriod('2026-12-10', 'weekly', -1)).toBe('2026-12-03'); expect(stepEarningsPeriod('2026-12-10', 'monthly', 1)).toBe('2027-01-01'); expect(stepEarningsPeriod('2026-12-10', 'yearly', -1)).toBe('2025-01-01');
    // Completion just after midnight UTC still belongs to the previous Eastern day.
    const late = [{ ...DRIVER_DEMO_EARNINGS[0]!, id: 'late', trip_id: 'late', completed_at: '2026-12-14T03:30:00Z' }];
    expect(driverEarningsReport(entries(late), late, [], 'weekly', '2026-12-13').totals.payCents).toBe(4000);
  });
  it('day, month and year use the same rows; older rows stay in their own periods', () => {
    expect(report('daily', '2026-12-08').totals).toMatchObject({ legs: 2, payCents: 7500 });
    expect(report('daily', '2026-12-09').rows).toEqual([]);
    expect(report('monthly', '2026-12-10')).toMatchObject({ from: '2026-12-01', to: '2026-12-31', caption: 'December 2026', totals: { legs: 5, payCents: 17500 } });
    expect(report('monthly', '2026-11-30').totals).toMatchObject({ legs: 1, payCents: 4000 });
    expect(report('yearly', '2026-12-10')).toMatchObject({ from: '2026-01-01', to: '2026-12-31', caption: '2026', totals: { legs: 6, payCents: 21500 } });
    expect(earningsPeriod('2027-01-01', 'yearly').caption).toBe('2027');
  });
  it('approved W-2 hours and recorded adjustments are their own rows and count once', () => {
    const legs = [{ ...DRIVER_DEMO_EARNINGS[4]!, driver_id: 'w2' }];
    const e = entries(legs, [{ driver_id: 'w2', pay_basis: 'hourly', rate_cents: 2000, overtime_weekly_hours: 40, overtime_multiplier: 1.5 }], [{ driver_id: 'w2', work_date: '2026-12-09', start_time: '08:00', end_time: '12:30' }]);
    const adj = [{ id: 'a1', driver_id: 'w2', applied_on: '2026-12-11', amount_cents: -500 }, { id: 'a1', driver_id: 'w2', applied_on: '2026-12-11', amount_cents: -500 }, { id: 'a2', driver_id: 'w2', applied_on: '2026-12-14', amount_cents: 900 }];
    const r = driverEarningsReport(e, legs, adj, 'weekly', '2026-12-09');
    expect(earningsCells(r).body).toEqual([['12/09/26', 'Approved hours', '—', '4.50', '—', '$90.00'], ['12/10/26', 'One Way', '1', '—', '—', '$45.00'], ['12/11/26', 'Approved adjustment', '—', '—', '-$5.00', '-$5.00']]);
    expect(earningsCells(r).foot).toEqual(['Period total', '', '1', '4.50', '-$5.00', '$130.00']);
  });
  it('the Week, Month and Year PDF carries the same period, rows and totals as the screen', () => {
    for (const p of ['weekly', 'monthly', 'yearly'] as Period[]) {
      const r = report(p, '2026-12-10'), cells = earningsCells(r), text = pdfText(r);
      for (const cell of [...cells.head, ...cells.body.flat(), ...cells.foot].filter(c => c && c !== '—')) expect(text).toContain(cell);
      expect(text.filter(t => t === cells.foot[5]).length).toBeGreaterThanOrEqual(1);
      expect(text.join(' ')).toContain(`${r.from} to ${r.to}`); expect(text.join(' ')).toContain('Jordan Demo');
      expect(text.filter(t => /^\d\d\/\d\d\/\d\d$/.test(t)).length).toBe(cells.body.length);
      expect(driverPeriodPdfName(r)).toBe(`driver-earnings-${p}-${r.from}-to-${r.to}.pdf`);
      expect(text.join(' ')).not.toMatch(/Alex|Sample St|Clinic/);
    }
    expect(pdfText(report('weekly', '2026-12-10')).filter(t => t === '$120.00')).toHaveLength(1);
  });
});

describe('Pass 5 settlement reconciliation', () => {
  it('compares the accepted award with the settlement amount in integer cents', () => {
    expect(settlementReconciliation({ side: 'receiver', accepted_amount_cents: 12400, receiver_payout_cents: 12400, agreement_kind: 'posted', awarded_legs: [2], settlement_count: 1 })).toMatchObject({ differenceCents: 0, direction: 'Received', legsLabel: 'Leg 2', agreedLabel: 'Posted total $124.00 accepted', recordCount: 1 });
    expect(settlementReconciliation({ side: 'sender', accepted_amount_cents: 13800, posted_amount_cents: 12400, receiver_payout_cents: 13800, agreement_kind: 'counter', awarded_legs: [2, 4], settlement_count: 1 })).toMatchObject({ differenceCents: 0, direction: 'Sent', legsLabel: 'Legs 2, 4', agreedLabel: 'Counteroffer $138.00 confirmed (posted $124.00)' });
    expect(settlementReconciliation({ side: 'receiver', accepted_amount_cents: 13800, receiver_payout_cents: 13799 }).differenceCents).toBe(1);
  });
  it('legacy records without stored award details say Not recorded instead of inventing values', () => {
    expect(settlementReconciliation({ side: 'receiver', receiver_payout_cents: 5200, accepted_amount_cents: null, awarded_legs: null })).toMatchObject({ acceptedCents: null, differenceCents: null, legsLabel: 'Not recorded', agreedLabel: 'Not recorded', recordCount: null });
  });
});
