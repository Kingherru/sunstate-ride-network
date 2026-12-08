import type { NetworkActivity, NetworkOffer } from './trip-network.functions';

export type ReferralDirection = 'received' | 'sent';
export type NetworkReferralRow = {
  key: string;
  direction: ReferralDirection;
  offer: NetworkOffer;
  activity?: NetworkActivity;
  status: string;
  providerWorkspaceId: string | null;
};

/** A sent distribution opens its accepted/current offer, or its first offer. */
export function representativeOffer(activity: NetworkActivity): NetworkOffer | null {
  const offer = activity.offers.find(o => o.status === 'accepted')
    ?? activity.offers.find(o => ['countered', 'revised'].includes(o.status))
    ?? activity.offers[0];
  if (!offer) return null;
  return {
    ...offer,
    distribution_id: activity.id,
    source_mfn_id: activity.source_mfn_id,
    pickup_area: activity.pickup_area,
    destination_area: activity.destination_area,
    pickup_date: activity.pickup_date,
    pickup_time: activity.pickup_time,
    capability: activity.capability,
  };
}

export function networkReferralRows(offers: NetworkOffer[], activities: NetworkActivity[]): NetworkReferralRow[] {
  const received = offers.map(offer => ({
    key: `received:${offer.id}`, direction: 'received' as const, offer,
    status: offer.status, providerWorkspaceId: offer.provider_workspace_id,
  }));
  const sent = activities.flatMap(activity => {
    const offer = representativeOffer(activity);
    return offer ? [{ key: `sent:${activity.id}`, direction: 'sent' as const, offer, activity,
      status: activity.status, providerWorkspaceId: offer.provider_workspace_id ?? null }] : [];
  });
  return [...received, ...sent].sort((a, b) => {
    const left = `${a.offer.pickup_date}T${a.offer.pickup_time}`;
    const right = `${b.offer.pickup_date}T${b.offer.pickup_time}`;
    return right.localeCompare(left) || a.key.localeCompare(b.key);
  });
}

export function tripTypeLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    one_way: 'One way', round_trip: 'Round trip', multi: 'Multi Trip', multi_trip: 'Multi Trip',
    child_care: 'Child Care', medical_delivery: 'Medical Delivery', passenger_transportation: 'Passenger transportation',
  };
  return labels[value ?? ''] ?? String(value || 'Not provided').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function localDateKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function byPickupOrder<T extends { date: string; time: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => `${a.date}T${a.time ?? '23:59'}`.localeCompare(`${b.date}T${b.time ?? '23:59'}`));
}

export type ReferralLegSummary = {
  id: string; key: string; from: string; to: string; date: string; start: string | null; status: string;
};

/** NULL distribution leg_ids means the whole booking; otherwise only selected IDs survive. */
export function scopeReferralLegs<T extends { id: string }>(legs: T[], selectedIds: string[] | null): T[] {
  if (selectedIds === null) return legs;
  const selected = new Set(selectedIds);
  return legs.filter(leg => selected.has(leg.id));
}

export function legName(key: string, index = 0): string {
  if (key === 'outbound') return 'Outbound';
  if (key === 'return') return 'Return';
  return `Leg ${index + 1}`;
}
