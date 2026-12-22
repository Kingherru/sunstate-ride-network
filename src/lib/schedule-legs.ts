import { localInterval, resolveTripTimezone } from './schedule-timezone';
/** Pure Schedule leg projection. A leg is one pickup through its corresponding drop-off; identity is booking id + leg key, never driver or time. */
export type BookingType = 'one_way' | 'round_trip' | 'multi';
export type LegStatus = 'scheduled' | 'completed' | 'canceled';
export type PayoutKind = 'w2' | 'w9' | 'referral';
/** One persisted leg row. `id` is the stable leg identity kept across booking edits and stop reordering; `leg_key` is only its current position. */
export type LegRow = { id?: string; trip_id: string; leg_key: string; leg_date: string; driver_id: string | null; vehicle_id: string | null; start_time: string | null; end_time: string | null;
  sequence?: number | null; from_address?: string | null; from_city?: string | null; to_address?: string | null; to_city?: string | null;
  status?: LegStatus; completed_at?: string | null; payout_cents?: number | null; payout_kind?: PayoutKind | null; performing_workspace_id?: string | null; referral_distribution_id?: string | null; referral_amount_cents?: number | null; retired_at?: string | null;
  /** The booking's own date and times for this leg; a difference from leg_date/start_time/end_time means the leg was rescheduled on Schedule. */
  booking_date?: string | null; booking_start?: string | null; booking_end?: string | null };
export type Place = { address: string; city: string };
export type ScheduleLeg = { id: string; tripId: string; key: string; index: number; count: number; type: BookingType; date: string; start: string | null; end: string | null; driverId: string | null; vehicleId: string | null; from: Place; to: Place; patient: string; referral: boolean; persisted: boolean; zone?: string | null;
  legId?: string | null; status?: LegStatus; payoutCents?: number | null; payoutKind?: PayoutKind | null; referralAmountCents?: number | null; performingWorkspaceId?: string | null; referredOut?: boolean };

const hm = (v: unknown) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v ?? '')); return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null; };
export const toMin = (v: unknown) => { const t = hm(v); return t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null; };
export const fromMin = (m: number) => { const c = Math.max(0, Math.min(m, 23 * 60 + 59)); return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`; };
const plus = (start: string | null, minutes: number) => { const s = toMin(start); return s === null ? null : fromMin(s + minutes); };

export function bookingType(t: any): BookingType {
  if (Array.isArray(t.additional_stops) && t.additional_stops.length) return 'multi';
  return t.round_trip ? 'round_trip' : 'one_way';
}

export function bookingLegs(t: any, rows: LegRow[] = []): ScheduleLeg[] {
  const type = bookingType(t), stops: any[] = Array.isArray(t.additional_stops) ? t.additional_stops : [];
  const pickup = { address: t.pickup_address ?? '', city: t.pickup_city ?? '' }, drop = { address: t.dropoff_address ?? '', city: t.dropoff_city ?? '' };
  const base = String(t.pickup_date ?? '').slice(0, 10);
  const dur = Number(t.estimated_duration_seconds) > 0 ? Math.round(Number(t.estimated_duration_seconds) / 60) : 60;
  const out: Omit<ScheduleLeg, 'index' | 'count' | 'driverId' | 'vehicleId' | 'persisted'>[] = [];
  const s0 = hm(t.scheduled_start_time ?? t.pickup_time), e0 = hm(t.assignment_end_time);
  out.push({ id: `${t.id}:outbound`, tripId: t.id, key: 'outbound', type, date: base, start: s0, end: e0 && toMin(e0)! > toMin(s0)! ? e0 : plus(s0, dur), from: pickup, to: drop, patient: `${t.patient_first_name ?? ''} ${t.patient_last_name ?? ''}`.trim(), referral: !!t.network_distribution_id, zone: resolveTripTimezone(t).zone });
  let prev = drop;
  stops.forEach((s, i) => { const to = { address: s.address ?? '', city: s.city ?? '' }; const st = hm(s.pickupTime ?? s.pickup_time); out.push({ ...out[0]!, id: `${t.id}:stop-${i}`, key: `stop-${i}`, date: String(s.date ?? base).slice(0, 10), start: st, end: plus(st, 60), from: prev, to }); prev = to; });
  if (type === 'round_trip') { const st = hm(t.return_pickup_time), en = hm(t.return_dropoff_time); out.push({ ...out[0]!, id: `${t.id}:return`, key: 'return', date: String(t.return_date ?? base).slice(0, 10), start: st, end: en && st && toMin(en)! > toMin(st)! ? en : plus(st, dur), from: drop, to: pickup }); }
  return out.map((l, index) => {
    const row = rows.find(r => r.trip_id === t.id && r.leg_key === l.key && !r.retired_at);
    // Older bookings without leg rows keep the booking-level driver on every leg until a leg is moved.
    return row ? { ...l, index, count: out.length, date: String(row.leg_date).slice(0, 10), start: hm(row.start_time) ?? l.start, end: hm(row.end_time) ?? l.end, driverId: row.driver_id, vehicleId: row.vehicle_id, persisted: true,
        legId: row.id ?? null, status: row.status ?? 'scheduled', payoutCents: row.payout_cents ?? null, payoutKind: row.payout_kind ?? null, referralAmountCents: row.referral_amount_cents ?? null,
        performingWorkspaceId: row.performing_workspace_id ?? null, referral: l.referral || !!row.referral_distribution_id, referredOut: !!row.referral_distribution_id }
      : { ...l, index, count: out.length, driverId: t.driver_id ?? t.assigned_driver_id ?? null, vehicleId: t.vehicle_id ?? null, persisted: false };
  });
}

/** Legs for one day, each booking once (referral copies with the same id collapse). */
export function dayLegs(trips: any[], rows: LegRow[], date: string): ScheduleLeg[] {
  const seen = new Set<string>(), out: ScheduleLeg[] = [];
  for (const t of trips) { if (seen.has(t.id)) continue; seen.add(t.id); out.push(...bookingLegs(t, rows).filter(l => l.date === date)); }
  return out.sort((a, b) => (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999));
}

/** Absolute interval when the leg's zone is known; otherwise a same-date local interval so checks never silently skip. Ends at/before start cross midnight. */
export function legInterval(l: Pick<ScheduleLeg, 'date' | 'start' | 'end' | 'zone'>): { start: number; end: number } | null {
  if (!l.start || !l.date) return null;
  if (l.zone) { const i = localInterval(l.date, l.start, l.end, l.zone); if (i) return i; }
  const s = toMin(l.start)!, e0 = toMin(l.end); if (e0 === null) return null;
  const day = Date.parse(`${l.date}T00:00:00Z`) / 60000, e = e0 <= s ? e0 + 1440 : e0;
  return { start: (day + s) * 60000, end: (day + e) * 60000 };
}
const clash = (a: ScheduleLeg, b: ScheduleLeg) => { const x = legInterval(a), y = legInterval(b); return !!x && !!y && x.start < y.end && y.start < x.end; };

/** Same-driver overlaps are allowed; this only names them for the nonblocking warning. Covers sibling legs, other bookings, cross-date and mixed zones. */
export function legOverlaps(legs: ScheduleLeg[]): Map<string, ScheduleLeg[]> {
  const m = new Map<string, ScheduleLeg[]>();
  for (const a of legs) {
    if (!a.driverId) continue;
    const hits = legs.filter(b => b.id !== a.id && b.driverId === a.driverId && clash(a, b));
    if (hits.length) m.set(a.id, hits);
  }
  return m;
}
/** Vehicle double-booking blocks (unlike driver overlaps). Returns the legs already using the vehicle at that time. */
export function vehicleClashes(candidate: ScheduleLeg, vehicleId: string | null, legs: ScheduleLeg[]): ScheduleLeg[] {
  if (!vehicleId) return [];
  return legs.filter(b => b.id !== candidate.id && b.vehicleId === vehicleId && clash(candidate, b));
}

/** Moving a leg keeps its duration. */
export function movedLeg(l: ScheduleLeg, start: string) {
  const s = toMin(l.start), e = toMin(l.end), n = toMin(start)!;
  return { start: fromMin(n), end: fromMin(n + (s !== null && e !== null && e > s ? e - s : 60)) };
}

export type DriverKind = 'provider' | 'contractor' | 'referral';
export function driverKind(d: { employment_type?: string | null; referral?: boolean }): DriverKind {
  if (d.referral) return 'referral';
  return /contractor|1099|w9/i.test(String(d.employment_type ?? '')) ? 'contractor' : 'provider';
}
export const DRIVER_KIND_LABEL: Record<DriverKind, string> = { provider: 'Provider driver (W2)', contractor: 'Contractor (W9)', referral: 'Shared referral driver' };
export const BOOKING_LABEL: Record<BookingType, string> = { one_way: 'One way', round_trip: 'Round trip', multi: 'Multi trip' };

/** A leg referred to this provider on its own: only that leg's fields arrive, never its sibling legs or the rest of the booking. */
export type PartnerLegRow = { id: string; trip_id: string; leg_key: string; seq: number | null; leg_count: number; leg_date: string; start_time: string | null; end_time: string | null; driver_id: string | null; vehicle_id: string | null; status: LegStatus;
  from_address: string | null; from_city: string | null; to_address: string | null; to_city: string | null; payout_cents: number | null; payout_kind: PayoutKind | null; referral_amount_cents: number | null; patient: string | null; booking_ref: string | null };
export function partnerLeg(r: PartnerLegRow): ScheduleLeg {
  return { id: `${r.trip_id}:${r.leg_key}`, tripId: r.trip_id, key: r.leg_key, index: r.seq ?? 0, count: Math.max(1, r.leg_count), type: r.leg_count > 1 ? 'multi' : 'one_way', date: String(r.leg_date).slice(0, 10),
    start: hm(r.start_time), end: hm(r.end_time), driverId: r.driver_id, vehicleId: r.vehicle_id, from: { address: r.from_address ?? '', city: r.from_city ?? '' }, to: { address: r.to_address ?? '', city: r.to_city ?? '' },
    patient: r.patient ?? '', referral: true, persisted: true, legId: r.id, status: r.status, payoutCents: r.payout_cents, payoutKind: r.payout_kind, referralAmountCents: r.referral_amount_cents, referredOut: false };
}
/** Merge partner-held legs into a day, never duplicating a booking the provider already sees in full. */
export function withPartnerLegs(legs: ScheduleLeg[], partner: PartnerLegRow[], date: string): ScheduleLeg[] {
  const seen = new Set(legs.map(l => l.tripId));
  return [...legs, ...partner.filter(r => !seen.has(r.trip_id) && String(r.leg_date).slice(0, 10) === date).map(partnerLeg)].sort((a, b) => (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999));
}
/** Split an accepted referral amount across its legs exactly like the database (remainder on the first leg). */
export function splitReferralCents(total: number, legs: number): number[] {
  if (legs <= 0) return []; const share = Math.floor(total / legs), rem = total - share * legs;
  return Array.from({ length: legs }, (_, i) => share + (i === 0 ? rem : 0));
}
/** Default payout kind from the driver's classification; the person assigning may still choose. */
export function defaultPayoutKind(d: { employment_type?: string | null } | null | undefined, referral = false): PayoutKind {
  return referral ? 'referral' : driverKind({ employment_type: d?.employment_type }) === 'contractor' ? 'w9' : 'w2';
}
/** Legs whose own date falls in [start,end], each booking expanded once (legacy rows fall back once per booking); partner legs only for bookings not already visible. */
export function rangeLegs(trips: any[], rows: LegRow[], partner: PartnerLegRow[], start: string, end: string): ScheduleLeg[] {
  const seen = new Set<string>(), out: ScheduleLeg[] = [];
  for (const t of trips) { if (seen.has(t.id)) continue; seen.add(t.id); out.push(...bookingLegs(t, rows).filter(l => l.date >= start && l.date <= end)); }
  for (const r of partner) { const d = String(r.leg_date).slice(0, 10); if (!seen.has(r.trip_id) && d >= start && d <= end && !out.some(l => l.id === `${r.trip_id}:${r.leg_key}`)) out.push(partnerLeg(r)); }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (toMin(a.start) ?? 9999) - (toMin(b.start) ?? 9999));
}
