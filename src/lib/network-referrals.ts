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
    trip_type: activity.trip_type ?? offer.trip_type,
    transport_type: activity.transport_type ?? offer.transport_type,
    estimated_miles: activity.estimated_miles ?? offer.estimated_miles,
    original_offer_cents: activity.amount_cents,
    receiver_business: activity.receiver_business ?? offer.receiver_business,
    receiver_mfn_id: activity.receiver_mfn_id ?? offer.receiver_mfn_id,
    referral_mode: activity.referral_mode ?? offer.referral_mode,
    referral_legs: activity.referral_legs ?? offer.referral_legs,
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

export type ReferredLegRow = { id: string; trip_id: string; leg_key: string; leg_date?: string | null; start_time?: string | null; referral_distribution_id: string | null; status: string; completed_at: string | null; referral_amount_cents: number | null; workspace_id: string | null; performing_workspace_id: string | null; retired_at?: string | null };
export type CompletedReferral = { distributionId: string; tripId: string; direction: 'sent' | 'received'; legs: number; completedAt: string; amountCents: number | null };
/** A referral is Completed once every active leg it covers is completed; each referral appears once however many legs or repeats arrive. */
export function completedReferrals(rows: ReferredLegRow[], workspaceId: string): CompletedReferral[] {
  const groups = new Map<string, ReferredLegRow[]>(), seen = new Set<string>();
  for (const r of rows) { if (!r.referral_distribution_id || r.retired_at || seen.has(r.id)) continue; seen.add(r.id); groups.set(r.referral_distribution_id, [...(groups.get(r.referral_distribution_id) ?? []), r]); }
  const out: CompletedReferral[] = [];
  for (const [id, legs] of groups) {
    const active = legs.filter(l => l.status !== 'canceled');
    if (!active.length || active.some(l => l.status !== 'completed' || !l.completed_at)) continue;
    const first = active[0]!;
    const amounts = active.map(l => l.referral_amount_cents).filter((c): c is number => c != null);
    out.push({ distributionId: id, tripId: first.trip_id, direction: first.performing_workspace_id === workspaceId ? 'received' : 'sent', legs: active.length,
      completedAt: active.map(l => l.completed_at!).sort().at(-1)!, amountCents: amounts.length ? amounts.reduce((a, b) => a + b, 0) : null });
  }
  return out.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

/** Today's referred legs (sent or received), deduped by leg, earliest first. */
export function todaysReferredLegs(rows: ReferredLegRow[], today: string): ReferredLegRow[] {
  const seen = new Set<string>();
  return rows.filter(r => r.leg_date === today && !r.retired_at && !seen.has(r.id) && seen.add(r.id))
    .sort((a, b) => String(a.start_time ?? '').localeCompare(String(b.start_time ?? '')));
}

/** Presentation grouping only; never grants eligibility or changes an offer's authoritative ID. */
export function directPendingReferral(r: NetworkReferralRow): boolean {
  return r.direction === 'received' && r.offer.referral_mode === 'directed' && !['accepted','completed','declined','expired','canceled','cancelled'].includes(r.offer.status);
}
const CLOSED = ['declined','expired','canceled','cancelled'];
/** Everything still open that is not a direct pending referral, so a broad-wave offer awaiting a reply stays reachable. */
export function inProgressReferral(r: NetworkReferralRow): boolean {
  return !['completed', ...CLOSED].includes(r.status) && (r.direction === 'sent' || ['accepted','countered','revised'].includes(r.offer.status) || !directPendingReferral(r));
}
/** Declined, expired and canceled referrals stay listed in History. */
export function closedReferral(r: NetworkReferralRow): boolean {
  return CLOSED.includes(r.status);
}
/** Sent summaries use the exact representative offer's amount; offered legs belong to the distribution, so its selected legs are kept when the offer row carries none. */
export function bindRepresentativeOffer(r: NetworkReferralRow): NetworkReferralRow {
  const original = r.activity?.offers.find(o => o.id === r.offer.id);
  const legs = original?.referral_legs ?? r.offer.referral_legs;
  return original ? { ...r, offer: { ...r.offer, amount_cents: original.amount_cents, ...(legs ? { referral_legs: legs } : {}) } } : r;
}
