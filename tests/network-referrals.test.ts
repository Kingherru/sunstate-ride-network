import { describe, expect, it } from 'vitest';
import type { NetworkActivity, NetworkOffer } from '@/lib/trip-network.functions';
import { byPickupOrder, completedReferrals, networkReferralRows, scopeReferralLegs, tripTypeLabel } from '@/lib/network-referrals';

const offer: NetworkOffer = {
  id: 'offer-1', mfn_id: 'MFN-O-1', distribution_id: 'dist-1', source_mfn_id: 'MFN-A-1',
  service_type: 'passenger_transportation', pickup_area: 'Orlando', destination_area: 'Tampa',
  pickup_date: '2026-12-09', pickup_time: '09:00', trip_type: 'round_trip', estimated_miles: 80,
  amount_cents: 12500, capability: 'Wheelchair', expires_at: '2026-12-09T12:00:00Z', status: 'pending', provider_workspace_id: 'ws-a',
};

function activity(offers: NetworkOffer[]): NetworkActivity {
  return {
    id: 'dist-2', mfn_id: 'MFN-D-2', source_mfn_id: 'MFN-A-2', source_business: 'Sender', pickup_area: 'Ocala', destination_area: 'Gainesville',
    pickup_date: '2026-12-10', pickup_time: '14:00', capability: 'Ambulatory', amount_cents: 8000, expires_at: '2026-12-10T12:00:00Z',
    status: 'provider_selected', current_radius: 20, can_manage: true, offers, waves: [], negotiations: [], events: [],
  };
}

describe('Network referral presentation', () => {
  it('uses the accepted offer quote and route for a sent referral', () => {
    const pending = { ...offer, id: 'pending', status: 'pending', amount_cents: 8000 };
    const accepted = { ...offer, id: 'accepted', status: 'accepted', amount_cents: 9200 };
    const rows = networkReferralRows([], [activity([pending, accepted])]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.offer.id).toBe('accepted');
    expect(rows[0]?.offer.amount_cents).toBe(9200);
    expect(rows[0]?.offer.pickup_area).toBe('Ocala');
  });

  it('keeps received and sent referrals as separate rows', () => {
    const rows = networkReferralRows([offer], [activity([{ ...offer, id: 'sent', status: 'accepted' }])]);
    expect(rows.map(row => row.direction).sort()).toEqual(['received', 'sent']);
  });

  it('puts today\'s legs in pickup order with unscheduled legs last', () => {
    expect(byPickupOrder([
      { id: 'late', date: '2026-12-08', time: '14:00' },
      { id: 'none', date: '2026-12-08', time: null },
      { id: 'early', date: '2026-12-08', time: '08:30' },
    ]).map(row => row.id)).toEqual(['early', 'late', 'none']);
  });

  it('keeps only selected legs, while null means the whole booking', () => {
    const legs = [{ id: 'outbound' }, { id: 'return' }];
    expect(scopeReferralLegs(legs, ['return'])).toEqual([{ id: 'return' }]);
    expect(scopeReferralLegs(legs, null)).toEqual(legs);
  });

  it('preserves the requested trip-type labels', () => {
    expect(tripTypeLabel('one_way')).toBe('One way');
    expect(tripTypeLabel('round_trip')).toBe('Round trip');
    expect(tripTypeLabel('multi')).toBe('Multi Trip');
    expect(tripTypeLabel('child_care')).toBe('Child Care');
  });
});

describe('completed referrals', () => {
  const row = (id: string, dist: string, status: string, at: string | null, perf = 'partner') => ({ id, trip_id: 't1', leg_key: id, referral_distribution_id: dist, status, completed_at: at, referral_amount_cents: 2000, workspace_id: 'me', performing_workspace_id: perf });
  it('lists a referral once only after all its referred legs are completed', () => {
    expect(completedReferrals([row('a', 'd1', 'completed', '2026-12-07T10:00:00Z'), row('b', 'd1', 'scheduled', null)], 'me')).toEqual([]);
    const done = completedReferrals([row('a', 'd1', 'completed', '2026-12-07T10:00:00Z'), row('b', 'd1', 'completed', '2026-12-07T12:00:00Z'), row('b', 'd1', 'completed', '2026-12-07T12:00:00Z')], 'me');
    expect(done).toEqual([{ distributionId: 'd1', tripId: 't1', direction: 'sent', legs: 2, completedAt: '2026-12-07T12:00:00Z', amountCents: 4000 }]);
  });
  it('marks referrals this provider performed as received', () => {
    expect(completedReferrals([row('a', 'd2', 'completed', '2026-12-07T10:00:00Z', 'me')], 'me')[0]?.direction).toBe('received');
  });
});

import { todaysReferredLegs } from '../src/lib/network-referrals';
describe('todaysReferredLegs', () => {
  it('keeps only today, drops retired and repeated legs, earliest first', () => {
    const base = { trip_id: 't', leg_key: 'outbound', referral_distribution_id: 'd', status: 'scheduled', completed_at: null, referral_amount_cents: null, workspace_id: 'a', performing_workspace_id: 'b' };
    const rows = [{ ...base, id: '1', leg_date: '2026-12-08', start_time: '14:00' }, { ...base, id: '2', leg_date: '2026-12-08', start_time: '08:00' }, { ...base, id: '1', leg_date: '2026-12-08', start_time: '14:00' }, { ...base, id: '3', leg_date: '2026-12-09' }, { ...base, id: '4', leg_date: '2026-12-08', retired_at: 'x' }];
    expect(todaysReferredLegs(rows, '2026-12-08').map(r => r.id)).toEqual(['2', '1']);
  });
});

import { bindRepresentativeOffer, closedReferral, directPendingReferral, inProgressReferral, networkReferralRows as rowsOf } from '../src/lib/network-referrals';
describe('Network tabs keep every referral reachable', () => {
  const offer = (o: Record<string, unknown>) => ({ id: 'o1', distribution_id: 'd1', pickup_date: '2027-01-02', pickup_time: '09:00', amount_cents: 5000, provider_workspace_id: 'w', ...o }) as never;
  const leg = { id: 'l2', number: 2, legCount: 2 } as never;
  it('keeps the offered legs on a sent referral whose offer row carries none', () => {
    const activity = { id: 'd1', status: 'active', amount_cents: 4000, referral_legs: [leg], offers: [offer({ status: 'countered', amount_cents: 6000 })] } as never;
    const [row] = rowsOf([], [activity]).map(bindRepresentativeOffer);
    expect(row!.offer.referral_legs).toEqual([leg]);
    expect(row!.offer.amount_cents).toBe(6000);
    expect(inProgressReferral(row!)).toBe(true);
  });
  it('lists a pending broad-wave offer in progress and a direct one under Received', () => {
    const [broad] = rowsOf([offer({ status: 'pending', referral_mode: 'broad' })], []);
    const [direct] = rowsOf([offer({ status: 'pending', referral_mode: 'directed' })], []);
    expect(directPendingReferral(broad!)).toBe(false);
    expect(inProgressReferral(broad!)).toBe(true);
    expect(directPendingReferral(direct!)).toBe(true);
    expect(inProgressReferral(direct!)).toBe(false);
  });
  it('moves declined and expired referrals to History only', () => {
    for (const status of ['declined', 'expired']) {
      const [r] = rowsOf([offer({ status, referral_mode: 'directed' })], []);
      expect(closedReferral(r!)).toBe(true);
      expect(inProgressReferral(r!) || directPendingReferral(r!)).toBe(false);
    }
  });
});
