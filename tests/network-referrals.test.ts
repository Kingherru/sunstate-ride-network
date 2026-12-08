import { describe, expect, it } from 'vitest';
import type { NetworkActivity, NetworkOffer } from '@/lib/trip-network.functions';
import { byPickupOrder, networkReferralRows, scopeReferralLegs, tripTypeLabel } from '@/lib/network-referrals';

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
