/** Earnings breakdown pure rules: one row per original leg, receivables and driver pay kept apart, payables never counted as income. */
export const NOT_RECORDED = 'Not recorded';
export type Period = 'daily' | 'weekly' | 'monthly';
export type GroupBy = 'driver' | 'vehicle' | 'provider' | 'patient';
export type RawEarningsLeg = {
  id: string; trip_id: string; leg_key: string; sequence: number | null; leg_date: string; status: string | null; completed_at: string | null;
  driver_id: string | null; vehicle_id: string | null; workspace_id: string; performing_workspace_id: string | null;
  referral_distribution_id: string | null; referral_amount_cents: number | null; payout_cents: number | null; payout_kind: string | null;
};
export type EarningsLookups = {
  drivers: { id: string; first_name: string | null; last_name: string | null; employment_type: string | null }[];
  vehicles: { id: string; name: string | null; make: string | null; model: string | null }[];
  trips: { id: string; trip_number: string | null; patient_first_name: string | null; patient_last_name: string | null; cost_total: number | null; status: string | null }[];
  workspaces: { id: string; display_name: string | null; mfn_id: string | null }[];
};
export type EarningsLeg = {
  id: string; tripId: string; reference: string; legNumber: number; legCount: number | null; date: string; status: string; completedAt: string | null;
  side: 'own' | 'receivable' | 'payable'; driverId: string | null; driver: string; driverType: 'W2' | 'W9' | '';
  vehicleId: string | null; vehicle: string; providerId: string | null; provider: string; patient: string;
  receivableCents: number | null; payableCents: number | null; driverPayCents: number | null; tripProgress: string;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Sunday–Saturday weeks and calendar months around the chosen date. */
export function periodRange(anchor: string, mode: Period): { start: string; end: string } {
  const d = new Date(`${anchor}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || mode === 'daily') return { start: anchor, end: anchor };
  if (mode === 'weekly') { const s = new Date(d); s.setUTCDate(d.getUTCDate() - d.getUTCDay()); const e = new Date(s); e.setUTCDate(s.getUTCDate() + 6); return { start: iso(s), end: iso(e) }; }
  return { start: iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 12))), end: iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12))) };
}

const canceled = (s: string | null | undefined) => s === 'canceled' || s === 'cancelled';
/** A finished first leg with a canceled remainder is a partial cancellation; the finished leg keeps its history and pay. */
export function bookingProgress(statuses: (string | null | undefined)[]): string {
  if (!statuses.length) return NOT_RECORDED;
  const done = statuses.filter(s => s === 'completed').length, off = statuses.filter(canceled).length;
  if (off === statuses.length) return 'Canceled';
  if (done === statuses.length) return 'Completed';
  if (done && done + off === statuses.length) return 'Partially canceled';
  if (done) return 'In progress';
  return off ? 'Scheduled · some legs canceled' : 'Scheduled';
}

/** `mine` holds the signed-in user's own workspaces, resolved on the server. */
export function buildEarningsLegs(legs: RawEarningsLeg[], look: EarningsLookups, mine: ReadonlySet<string>): EarningsLeg[] {
  const drivers = new Map(look.drivers.map(d => [d.id, d])), vehicles = new Map(look.vehicles.map(v => [v.id, v])), trips = new Map(look.trips.map(t => [t.id, t])), spaces = new Map(look.workspaces.map(w => [w.id, w]));
  const byTrip = new Map<string, RawEarningsLeg[]>(), seen = new Set<string>();
  for (const l of legs) { if (seen.has(l.id)) continue; seen.add(l.id); const g = byTrip.get(l.trip_id); if (g) g.push(l); else byTrip.set(l.trip_id, [l]); }
  const out: EarningsLeg[] = [];
  for (const group of byTrip.values()) {
    group.sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0) || a.id.localeCompare(b.id));
    const active = group.filter(l => !canceled(l.status)), progress = bookingProgress(group.map(l => l.status));
    group.forEach((l, i) => {
      const ownTrip = mine.has(l.workspace_id), trip = trips.get(l.trip_id);
      const referred = !!l.referral_distribution_id && !!l.performing_workspace_id && l.performing_workspace_id !== l.workspace_id;
      const side: EarningsLeg['side'] = !referred ? 'own' : ownTrip ? 'payable' : 'receivable';
      const d = l.driver_id ? drivers.get(l.driver_id) : undefined, v = l.vehicle_id ? vehicles.get(l.vehicle_id) : undefined;
      const space = spaces.get(referred ? l.performing_workspace_id! : l.workspace_id);
      const tripTotal = ownTrip && trip?.cost_total != null && active.length === 1 && !canceled(l.status) ? Math.round(Number(trip.cost_total) * 100) : null;
      const kind = l.payout_kind === 'w2' ? 'W2' : l.payout_kind === 'w9' ? 'W9' : d?.employment_type ? (/w2/i.test(d.employment_type) ? 'W2' : 'W9') : '';
      out.push({
        id: l.id, tripId: l.trip_id, reference: trip?.trip_number ?? NOT_RECORDED, legNumber: (l.sequence ?? i) + 1, legCount: ownTrip ? group.length : null,
        date: l.leg_date, status: canceled(l.status) ? 'Canceled' : l.status === 'completed' ? 'Completed' : 'Scheduled', completedAt: l.completed_at, side,
        driverId: side === 'payable' ? null : l.driver_id,
        driver: side === 'payable' ? 'Partner provider' : !l.driver_id ? 'Not assigned' : d ? `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim() || NOT_RECORDED : NOT_RECORDED,
        driverType: side === 'payable' ? '' : kind,
        vehicleId: side === 'payable' ? null : l.vehicle_id,
        vehicle: side === 'payable' ? 'Partner provider' : !l.vehicle_id ? 'Not assigned' : v ? v.name || [v.make, v.model].filter(Boolean).join(' ') || NOT_RECORDED : NOT_RECORDED,
        providerId: space?.id ?? null, provider: space?.display_name ?? space?.mfn_id ?? NOT_RECORDED,
        patient: trip ? `${trip.patient_first_name ?? ''} ${trip.patient_last_name ?? ''}`.trim() || NOT_RECORDED : 'Not shared',
        receivableCents: side === 'receivable' ? l.referral_amount_cents : tripTotal,
        payableCents: side === 'payable' ? l.referral_amount_cents : null,
        driverPayCents: side !== 'payable' && (l.payout_kind === 'w2' || l.payout_kind === 'w9') ? l.payout_cents : null,
        tripProgress: progress,
      });
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.reference.localeCompare(b.reference) || a.legNumber - b.legNumber);
}

/** Canceled legs stay listed but carry no money; payables are reported apart and never enter income. */
export function earningsTotals(legs: EarningsLeg[]) {
  const live = legs.filter(l => l.status !== 'Canceled');
  const sum = (pick: (l: EarningsLeg) => number | null) => live.reduce((s, l) => s + (pick(l) ?? 0), 0);
  return { count: legs.length, receivableCents: sum(l => l.receivableCents), payableCents: sum(l => l.payableCents), driverPayCents: sum(l => l.driverPayCents), receivableMissing: live.filter(l => l.receivableCents == null).length };
}
export type EarningsGroup = { key: string; label: string; legs: EarningsLeg[] } & ReturnType<typeof earningsTotals>;
export function groupEarnings(legs: EarningsLeg[], by: GroupBy): EarningsGroup[] {
  const pick = (l: EarningsLeg): [string, string] => by === 'driver' ? [l.driverId ?? l.driver, l.driverType ? `${l.driver} · ${l.driverType}` : l.driver] : by === 'vehicle' ? [l.vehicleId ?? l.vehicle, l.vehicle] : by === 'provider' ? [l.providerId ?? l.provider, l.provider] : [l.patient, l.patient];
  const map = new Map<string, { label: string; legs: EarningsLeg[] }>();
  for (const l of legs) { const [key, label] = pick(l); const g = map.get(key); if (g) g.legs.push(l); else map.set(key, { label, legs: [l] }); }
  return [...map].map(([key, g]) => ({ key, label: g.label, legs: g.legs, ...earningsTotals(g.legs) })).sort((a, b) => a.label.localeCompare(b.label));
}
export const legLabel = (l: EarningsLeg) => `Leg ${l.legNumber}${l.legCount ? ` of ${l.legCount}` : ''}`;
