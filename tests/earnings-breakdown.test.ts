import { describe, expect, it } from 'vitest';
import { bookingProgress, buildEarningsLegs, earningsTotals, groupEarnings, periodRange, type EarningsLookups, type RawEarningsLeg } from '../src/lib/earnings-breakdown';
import { selectItineraryLegs, type PatientBooking } from '../src/lib/patient-itinerary';

const A = 'ws-a', B = 'ws-b';
const leg = (over: Partial<RawEarningsLeg>): RawEarningsLeg => ({ id: 'l1', trip_id: 't1', leg_key: 'outbound', sequence: 0, leg_date: '2026-12-15', status: 'scheduled', completed_at: null, driver_id: 'd-a', vehicle_id: 'v-a', workspace_id: A, performing_workspace_id: null, referral_distribution_id: null, referral_amount_cents: null, payout_cents: null, payout_kind: null, ...over });
const look: EarningsLookups = {
  drivers: [{ id: 'd-a', first_name: 'Ada', last_name: 'Driver', employment_type: 'employee_w2' }, { id: 'd-b', first_name: 'Ben', last_name: 'Partner', employment_type: 'independent_contractor' }],
  vehicles: [{ id: 'v-a', name: 'Van 1', make: 'Ford', model: 'Transit' }],
  trips: [{ id: 't1', trip_number: 'MFN-1', patient_first_name: 'Test', patient_last_name: 'Patient', cost_total: 80, status: 'scheduled' }, { id: 't2', trip_number: 'MFN-2', patient_first_name: 'Test', patient_last_name: 'Patient', cost_total: 120, status: 'scheduled' }],
  workspaces: [{ id: A, display_name: 'Provider A', mfn_id: 'MFN-A-1' }, { id: B, display_name: 'Provider B', mfn_id: 'MFN-A-2' }],
};

describe('Earnings breakdown', () => {
  it('uses Sunday–Saturday weeks and calendar months', () => {
    expect(periodRange('2026-12-16', 'weekly')).toEqual({ start: '2026-12-13', end: '2026-12-19' });
    expect(periodRange('2026-02-10', 'monthly')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(periodRange('2026-12-16', 'daily')).toEqual({ start: '2026-12-16', end: '2026-12-16' });
  });

  it('shows a one-leg trip total once and never splits or repeats a multi-leg total', () => {
    const rows = buildEarningsLegs([leg({ payout_cents: 2500, payout_kind: 'w2' }), leg({ id: 'l2', trip_id: 't2', sequence: 0 }), leg({ id: 'l3', trip_id: 't2', leg_key: 'return', sequence: 1 })], look, new Set([A]));
    expect(rows.find(r => r.id === 'l1')).toMatchObject({ receivableCents: 8000, driverPayCents: 2500, driver: 'Ada Driver', driverType: 'W2', vehicle: 'Van 1', legNumber: 1, legCount: 1 });
    expect(rows.filter(r => r.tripId === 't2').map(r => [r.legNumber, r.legCount, r.receivableCents])).toEqual([[1, 2, null], [2, 2, null]]);
    expect(earningsTotals(rows)).toMatchObject({ receivableCents: 8000, driverPayCents: 2500, payableCents: 0, receivableMissing: 2 });
  });

  it('keeps a referred leg payable for sender A and receivable for receiver B, without the partner driver or pay on A', () => {
    const referred = leg({ id: 'l2', trip_id: 't2', leg_key: 'return', sequence: 1, driver_id: 'd-b', vehicle_id: null, performing_workspace_id: B, referral_distribution_id: 'dist', referral_amount_cents: 6000, payout_cents: 3000, payout_kind: 'w9' });
    const forA = buildEarningsLegs([referred], look, new Set([A]))[0]!;
    expect(forA).toMatchObject({ side: 'payable', payableCents: 6000, receivableCents: 12000, driverPayCents: null, driverId: null, driver: 'Partner provider', provider: 'Provider B' });
    expect(earningsTotals([forA])).toMatchObject({ payableCents: 6000, receivableCents: 12000 });
    const forB = buildEarningsLegs([referred], { ...look, trips: [] }, new Set([B]))[0]!;
    expect(forB).toMatchObject({ side: 'receivable', receivableCents: 6000, payableCents: null, driverPayCents: 3000, driver: 'Ben Partner', driverType: 'W9', patient: 'Not shared', legNumber: 2, legCount: null });
  });

  it('treats a completed pickup with a canceled return as a partial cancellation that keeps the first leg pay', () => {
    expect(bookingProgress(['completed', 'canceled'])).toBe('Partially canceled');
    expect(bookingProgress(['canceled', 'canceled'])).toBe('Canceled');
    expect(bookingProgress(['completed', 'scheduled'])).toBe('In progress');
    const rows = buildEarningsLegs([leg({ id: 'l2', trip_id: 't2', status: 'completed', completed_at: '2026-12-15T15:00:00Z', payout_cents: 2000, payout_kind: 'w9' }), leg({ id: 'l3', trip_id: 't2', leg_key: 'return', sequence: 1, status: 'canceled', payout_cents: 2000, payout_kind: 'w9' })], look, new Set([A]));
    expect(rows.map(r => [r.status, r.tripProgress])).toEqual([['Completed', 'Partially canceled'], ['Canceled', 'Partially canceled']]);
    expect(earningsTotals(rows).driverPayCents).toBe(2000);
    expect(rows[0]!.receivableCents).toBe(12000);
  });

  it('groups each leg once and ignores a repeated row', () => {
    const one = leg({ payout_cents: 1000, payout_kind: 'w2' });
    const groups = groupEarnings(buildEarningsLegs([one, one, leg({ id: 'l9', driver_id: null, vehicle_id: null, trip_id: 't2' })], look, new Set([A])), 'driver');
    expect(groups.map(g => [g.label, g.legs.length, g.driverPayCents])).toEqual([['Ada Driver · W2', 1, 1000], ['Not assigned', 1, 0]]);
  });
});

describe('Selected itinerary legs', () => {
  const l = (key: string, number: number, fareCents: number | null) => ({ key, number, fareCents }) as never;
  const booking = (over: Partial<PatientBooking>) => ({ id: 'b1', legs: [l('outbound', 1, 4000), l('return', 2, 3500)], totalCents: 7500, transportCents: 7500, waitChargeCents: 0, billableWaitMinutes: 0, ...over }) as PatientBooking;
  it('keeps only the chosen legs with their own recorded price', () => {
    const [b] = selectItineraryLegs([booking({})], ['b1:return']);
    expect(b!.legs.map(x => x.key)).toEqual(['return']);
    expect([b!.totalCents, b!.transportCents]).toEqual([3500, 3500]);
  });
  it('returns the whole booking unchanged when every leg is chosen, and nothing for an empty selection', () => {
    const whole = booking({});
    expect(selectItineraryLegs([whole], ['b1:outbound', 'b1:return'])[0]).toBe(whole);
    expect(selectItineraryLegs([whole], [])).toEqual([]);
  });
  it('does not invent a price for a leg without a recorded fare or attribute a booking wait charge to one leg', () => {
    expect(selectItineraryLegs([booking({ legs: [l('outbound', 1, null), l('return', 2, 3500)] })], ['b1:outbound'])[0]!.totalCents).toBeNull();
    expect(selectItineraryLegs([booking({ waitChargeCents: 2000, totalCents: 9500 })], ['b1:outbound'])[0]).toMatchObject({ transportCents: 4000, totalCents: null });
  });
});
