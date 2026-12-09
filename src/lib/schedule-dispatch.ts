import { toMin, type ScheduleLeg } from "./schedule-legs";

const usd = (c: unknown) => (Number.isFinite(Number(c)) && c !== null ? `$${(Number(c) / 100).toFixed(2)}` : null);
const words = (v: unknown) => (v ? String(v).replace(/_/g, " ") : null);
/** Dispatch fields for one leg, read only from the provider's own booking row; missing values stay missing. */
export function dispatchInfo(leg: ScheduleLeg, trip: any) {
  const ret = leg.key === "return", out = leg.key === "outbound", stop = leg.key.startsWith("stop-");
  const p = { state: trip?.pickup_state ?? null, zip: trip?.pickup_zip ?? null }, d = { state: trip?.dropoff_state ?? null, zip: trip?.dropoff_zip ?? null };
  // Multi Trip stops keep their own stored state/ZIP in additional_stops; nothing is filled in when absent.
  const stops: any[] = Array.isArray(trip?.additional_stops) ? trip.additional_stops : [], si = stop ? Number(leg.key.slice(5)) : -1;
  const sx = (x: any) => (x ? { state: x.state ?? null, zip: x.zip ?? null } : null);
  const fromX = stop ? (si === 0 ? d : sx(stops[si - 1])) : ret ? d : p, toX = stop ? sx(stops[si]) : ret ? p : d;
  const addr = (pl: { address: string; city: string }, x: { state: string | null; zip: string | null } | null) => [pl.address, pl.city, [x?.state, x?.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null;
  const s = toMin(leg.start), e = toMin(leg.end);
  const actualDrop = ret && !!trip?.return_dropoff_time;
  return {
    pickupAddr: addr(leg.from, fromX), dropAddr: addr(leg.to, toX), dropEstimate: !actualDrop,
    appointment: out ? trip?.appointment_time ?? null : null,
    miles: trip?.estimated_miles != null && !stop ? `${Number(trip.estimated_miles).toFixed(1)} mi${leg.type === "round_trip" ? " (booking estimate, one way)" : ""}` : null,
    duration: s !== null && e !== null && e > s ? `${e - s} min` : null,
    phone: trip?.patient_phone ?? null,
    mobility: trip ? (trip.needs_wheelchair ? "Wheelchair" : words(trip.transport_type) ?? words(trip.service_level)) : null,
    payment: trip ? [words(trip.payment_source), usd(trip.estimated_cost_cents) ? `${usd(trip.estimated_cost_cents)} booking total` : null].filter(Boolean).join(" · ") || null : null,
    status: words(leg.status ?? trip?.status),
  };
}
/** Side-by-side lanes for legs that overlap under one driver, so each stays separately clickable and draggable. */
export function lanes(list: ScheduleLeg[]) {
  const iv = list.map(l => ({ l, s: toMin(l.start)!, e: Math.max(toMin(l.end) ?? toMin(l.start)! + 60, toMin(l.start)! + 20) })).sort((a, b) => a.s - b.s || a.e - b.e);
  const res = new Map<string, { lane: number; of: number }>(); let group: typeof iv = [], gEnd = -1, ends: number[] = [];
  const flush = () => { group.forEach(g => res.set(g.l.id, { lane: res.get(g.l.id)!.lane, of: ends.length })); group = []; ends = []; };
  for (const x of iv) { if (x.s >= gEnd) { flush(); gEnd = -1; } let i = ends.findIndex(en => en <= x.s); if (i < 0) { i = ends.length; ends.push(x.e); } else ends[i] = x.e; res.set(x.l.id, { lane: i, of: 0 }); group.push(x); gEnd = Math.max(gEnd, x.e); }
  flush(); return { iv, res };
}
