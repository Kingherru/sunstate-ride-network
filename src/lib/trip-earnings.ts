export type TripEarningKind = 'w2' | 'w9' | 'referral';
export type TripEarningRow = {
  id: string; tripId: string; reference: string; payee: string; driverId: string | null; kind: TripEarningKind;
  legLabel: string; legDate: string; completedAt: string | null; amountCents: number; paymentStatus: string;
};
export type TripEarningLeg = {
  id: string; trip_id: string; leg_key: string; leg_date: string; completed_at: string | null; status: string | null;
  driver_id: string | null; payout_cents: number | null; payout_kind: 'w2' | 'w9' | 'referral' | null;
  referral_distribution_id: string | null; referral_amount_cents: number | null; performing_workspace_id: string | null;
};
export type TripEarningDriver = { id: string; first_name: string | null; last_name: string | null; employment_type: string | null };

const legName = (key: string) => key === 'outbound' ? 'Outbound' : key === 'return' ? 'Return' : key.replaceAll('_', ' ');
const driverName = (d: TripEarningDriver | undefined) => d ? `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim() || 'Driver' : 'Driver';

/** One row per distinct stored entitlement. A referral amount is never reclassified as driver wages. */
export function buildTripEarnings(legs: TripEarningLeg[], drivers: TripEarningDriver[], trips: { id: string; mfn_id: string | null }[], businesses: { id: string; display_name: string | null; mfn_id: string | null }[]): TripEarningRow[] {
  const driverMap = new Map(drivers.map(d => [d.id, d])), tripMap = new Map(trips.map(t => [t.id, t])), businessMap = new Map(businesses.map(b => [b.id, b]));
  const rows: TripEarningRow[] = [], seen = new Set<string>();
  const add = (leg: TripEarningLeg, kind: TripEarningKind, amountCents: number, payee: string, driverId: string | null) => {
    const key = `${leg.id}:${kind}`;
    if (seen.has(key) || !Number.isFinite(amountCents)) return;
    seen.add(key);
    rows.push({ id: key, tripId: leg.trip_id, reference: tripMap.get(leg.trip_id)?.mfn_id ?? 'Trip', payee, driverId, kind,
      legLabel: legName(leg.leg_key), legDate: leg.leg_date, completedAt: leg.completed_at, amountCents,
      paymentStatus: leg.completed_at ? kind === 'referral' ? 'Settlement status' : 'Driver balance' : 'Pending completion' });
  };
  for (const leg of legs) {
    if (leg.driver_id && (leg.payout_kind === 'w2' || leg.payout_kind === 'w9') && leg.payout_cents != null) add(leg, leg.payout_kind, leg.payout_cents, driverName(driverMap.get(leg.driver_id)), leg.driver_id);
    if (leg.referral_distribution_id && leg.referral_amount_cents != null) {
      const business = leg.performing_workspace_id ? businessMap.get(leg.performing_workspace_id) : undefined;
      add(leg, 'referral', leg.referral_amount_cents, business?.display_name ?? business?.mfn_id ?? 'Referral provider', null);
    } else if (leg.payout_kind === 'referral' && leg.payout_cents != null) add(leg, 'referral', leg.payout_cents, 'Referral provider', null);
  }
  return rows.sort((a, b) => (b.completedAt ?? b.legDate).localeCompare(a.completedAt ?? a.legDate) || a.id.localeCompare(b.id));
}

export function tripEarningTotals(rows: TripEarningRow[]) {
  return {
    w2: rows.filter(r => r.kind === 'w2').reduce((sum, r) => sum + r.amountCents, 0),
    w9: rows.filter(r => r.kind === 'w9').reduce((sum, r) => sum + r.amountCents, 0),
    referral: rows.filter(r => r.kind === 'referral').reduce((sum, r) => sum + r.amountCents, 0),
  };
}
