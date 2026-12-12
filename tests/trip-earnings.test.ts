import { describe, expect, it } from 'vitest';
import { buildTripEarnings, tripEarningTotals, type TripEarningLeg } from '../src/lib/trip-earnings';

const base: TripEarningLeg = { id: 'leg-1', trip_id: 'trip-1', leg_key: 'outbound', leg_date: '2026-12-10', completed_at: '2026-12-10T15:00:00Z', status: 'completed', driver_id: 'driver-1', payout_cents: 5000, payout_kind: 'w2', referral_distribution_id: null, referral_amount_cents: null, performing_workspace_id: null };
const drivers = [{ id: 'driver-1', first_name: 'Dana', last_name: 'Driver', employment_type: 'employee_w2' }, { id: 'driver-2', first_name: 'Sam', last_name: 'Contractor', employment_type: 'independent_contractor' }];

describe('Trip Earnings entitlements', () => {
  it('keeps W2, W9 and referral categories and totals separate', () => {
    const rows = buildTripEarnings([
      base,
      { ...base, id: 'leg-2', driver_id: 'driver-2', payout_kind: 'w9', payout_cents: 7000 },
      { ...base, id: 'leg-3', driver_id: null, payout_kind: 'referral', payout_cents: 9000 },
    ], drivers, [{ id: 'trip-1', mfn_id: 'MFN-T-1' }], []);
    expect(rows.map(r => r.kind)).toEqual(['w2', 'w9', 'referral']);
    expect(tripEarningTotals(rows)).toEqual({ w2: 5000, w9: 7000, referral: 9000 });
    expect(rows.find(r => r.kind === 'referral')?.driverId).toBeNull();
  });

  it('does not duplicate a repeated entitlement or treat a provider settlement as driver wages', () => {
    const referred: TripEarningLeg = { ...base, id: 'leg-r', payout_kind: 'w9', payout_cents: 2500, referral_distribution_id: 'dist-1', referral_amount_cents: 10000, performing_workspace_id: 'business-1' };
    const rows = buildTripEarnings([referred, referred], drivers, [], [{ id: 'business-1', display_name: 'Receiving Provider', mfn_id: 'MFN-A-1' }]);
    expect(rows).toHaveLength(2);
    expect(rows.find(r => r.kind === 'w9')?.amountCents).toBe(2500);
    expect(rows.find(r => r.kind === 'referral')?.amountCents).toBe(10000);
    expect(rows.find(r => r.kind === 'referral')?.payee).toBe('Receiving Provider');
    expect(tripEarningTotals(rows)).toEqual({ w2: 0, w9: 2500, referral: 10000 });
  });

  it('marks incomplete entitlements pending without inventing a paid status', () => {
    const rows = buildTripEarnings([{ ...base, completed_at: null, status: 'scheduled' }], drivers, [], []);
    expect(rows[0]?.paymentStatus).toBe('Pending completion');
    expect(rows[0]?.completedAt).toBeNull();
  });
});
