import { describe, expect, it } from 'vitest';
import { bookingLegs, defaultPayoutKind, partnerLeg, splitReferralCents, withPartnerLegs, type LegRow, type PartnerLegRow } from '../src/lib/schedule-legs';

const trip = { id: 't1', pickup_address: '1 A St', pickup_city: 'Orlando', dropoff_address: '2 B St', dropoff_city: 'Tampa', pickup_date: '2026-12-08', pickup_time: '09:00', round_trip: true, return_pickup_time: '15:00', driver_id: null };
const row = (o: Partial<LegRow>): LegRow => ({ trip_id: 't1', leg_key: 'outbound', leg_date: '2026-12-08', driver_id: null, vehicle_id: null, start_time: '09:00', end_time: '10:00', ...o });

describe('canonical legs', () => {
  it('round trip splits into two legs, each with its own driver, payout and status', () => {
    const legs = bookingLegs(trip, [row({ id: 'L1', driver_id: 'd1', payout_cents: 4500, payout_kind: 'w2', status: 'completed' }), row({ id: 'L2', leg_key: 'return', driver_id: 'd2', start_time: '15:00', end_time: '16:00', payout_cents: 3000, payout_kind: 'w9' })]);
    expect(legs.map(l => [l.legId, l.driverId, l.payoutCents, l.payoutKind, l.status])).toEqual([['L1', 'd1', 4500, 'w2', 'completed'], ['L2', 'd2', 3000, 'w9', 'scheduled']]);
  });
  it('retired rows never project', () => {
    expect(bookingLegs(trip, [row({ id: 'old', driver_id: 'dX', retired_at: '2026-12-01' })])[0]!.persisted).toBe(false);
  });
  it('a return referred out is marked and keeps its referral share', () => {
    const r = bookingLegs(trip, [row({ id: 'L2', leg_key: 'return', referral_distribution_id: 'D', referral_amount_cents: 2500, payout_kind: 'referral' })]).find(l => l.key === 'return')!;
    expect([r.referral, r.referredOut, r.referralAmountCents]).toEqual([true, true, 2500]);
  });
  it('partner sees only its leg and never duplicates a booking already visible', () => {
    const p: PartnerLegRow = { id: 'L2', trip_id: 't2', leg_key: 'return', seq: 1, leg_count: 1, leg_date: '2026-12-08', start_time: '15:00:00', end_time: '16:00:00', driver_id: null, vehicle_id: null, status: 'scheduled', from_address: '2 B St', from_city: 'Tampa', to_address: '1 A St', to_city: 'Orlando', payout_cents: null, payout_kind: 'referral', referral_amount_cents: 2500, patient: 'Pat S.', booking_ref: 'X' };
    expect(partnerLeg(p).from.city).toBe('Tampa');
    expect(withPartnerLegs(bookingLegs({ ...trip, id: 't2' }), [p], '2026-12-08').filter(l => l.tripId === 't2')).toHaveLength(2);
    expect(withPartnerLegs([], [p], '2026-12-08')).toHaveLength(1);
  });
  it('referral amount splits exactly, remainder on the first leg', () => {
    expect(splitReferralCents(10001, 2)).toEqual([5001, 5000]);
    expect(splitReferralCents(9000, 3).reduce((a, b) => a + b, 0)).toBe(9000);
  });
  it('payout kind defaults from W-2/W-9 classification', () => {
    expect(defaultPayoutKind({ employment_type: 'contractor_1099' })).toBe('w9');
    expect(defaultPayoutKind({ employment_type: 'employee' })).toBe('w2');
    expect(defaultPayoutKind(null, true)).toBe('referral');
  });
});
