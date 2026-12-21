/** Driver Portal pure rules: earnings count each completed leg's payout once, on its completion date. */
export type LegEndpoint = { street: string | null; city: string | null; state: string | null; zip: string | null; unit: string | null; building: string | null; accessCode: string | null };
export type DriverLeg = { id: string; trip_id: string; leg_key: string; leg_date: string; start_time: string | null; end_time: string | null; status: 'scheduled' | 'completed' | 'canceled';
  completed_at: string | null; payout_cents: number | null; payout_kind: string | null; from_address: string | null; from_city: string | null; to_address: string | null; to_city: string | null;
  patient: string | null; patient_first_name?: string | null; patient_last_name?: string | null; provider_name: string | null; driver_id: string;
  /** Stored endpoint parts for this driver's live assignment only (never for a former assignment). */
  from_parts?: LegEndpoint | null; to_parts?: LegEndpoint | null;
  offer_id?: string | null; response_required?: boolean; response_status?: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'fulfilled' | null;
  /** Patient's requested wait at this leg's drop-off stop; present only on a leg currently assigned to this driver. */
  requested_wait_minutes?: number | null };
export type DriverProfile = { driver_id: string; provider_name: string | null; availability: any; vacation_start: string | null; vacation_end: string | null; employment_type: string | null; link_id: string };
export type DriverConnection = { driver_id: string; provider_workspace_id: string; provider_name: string | null; employment_type: string | null; link_id: string; status: 'active' | 'connection_required'; basis: string; contractor_workspace_id: string | null };
export type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type CalendarView = 'day' | 'week' | 'month';
export type DriverEarning = Pick<DriverLeg, 'id' | 'leg_date' | 'status' | 'completed_at' | 'payout_cents' | 'provider_name' | 'driver_id'> & { trip_id?: string | null; leg_key?: string | null; assignment?: string | null };
export type DriverAdjustment = { id: string; driver_id: string; applied_on: string; amount_cents: number; provider_name?: string | null };
export type DriverSettings = { first_name: string; last_name: string; phone: string; email: string | null; pending_email: string | null; clock: '12' | '24'; home_address: string; home_city: string; home_state: string; home_zip: string };
/** Calendar navigation uses date-only arithmetic, not UTC conversion of the driver's local day. */
/** Today's date in the established operating zone (Florida launch region), so Today never jumps a day ahead or behind the device or server clock. */
export function todayInZone(now = new Date(), zone = 'America/New_York'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function todayLocal(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function shiftDay(day: string, amount: number): string {
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + amount); return d.toISOString().slice(0, 10);
}
export function calendarRange(day: string, view: CalendarView): { from: string; to: string } {
  if (view === 'day') return { from: day, to: day };
  // Schedule weeks run Sunday through Saturday; earnings and payroll weeks keep their own Monday start (periodKey).
  if (view === 'week') { const from = shiftDay(day, -new Date(`${day}T12:00:00Z`).getUTCDay()); return { from, to: shiftDay(from, 6) }; }
  const from = `${day.slice(0, 7)}-01`, d = new Date(`${from}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0);
  return { from, to: d.toISOString().slice(0, 10) };
}
export function navigateCalendar(day: string, view: CalendarView, direction: number): string {
  if (view !== 'month') return shiftDay(day, direction * (view === 'week' ? 7 : 1));
  const d = new Date(`${day.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + direction); return d.toISOString().slice(0, 10);
}
export function clockTime(time: string | null, clock: '12' | '24'): string {
  if (!time) return 'Time review';
  const [h, m] = time.split(':'); const hour = Number(h);
  return clock === '24' ? `${h}:${m}` : `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
}
export const PAYOUT_ZONE = 'America/New_York';

export function localDay(iso: string, zone = PAYOUT_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}
export function periodKey(day: string, p: Period): string {
  if (p === 'daily') return day;
  if (p === 'monthly') return day.slice(0, 7);
  if (p === 'yearly') return day.slice(0, 4);
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10);
}
/** Only completed legs with a recorded payout count, each exactly once even if a list repeats it. */
export function earningsBuckets(legs: DriverEarning[], p: Period, zone = PAYOUT_ZONE): { key: string; cents: number; legs: number }[] {
  const seen = new Set<string>(), m = new Map<string, { cents: number; legs: number }>();
  for (const l of legs) {
    if (l.status !== 'completed' || l.payout_cents == null || !l.completed_at || seen.has(l.id)) continue;
    seen.add(l.id);
    const k = periodKey(localDay(l.completed_at, zone), p), b = m.get(k) ?? { cents: 0, legs: 0 };
    b.cents += l.payout_cents; b.legs += 1; m.set(k, b);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, v]) => ({ key, ...v }));
}
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function workingDays(availability: any): { day: string; hours: string }[] {
  if (availability?.mode !== 'weekly') return [{ day: 'Flexible', hours: 'Set by your provider for each leg' }];
  return DAY_NAMES.map((day, i) => { const s = availability?.days?.[String(i)]; return { day, hours: !s || s.off ? 'Off' : `${s.start ?? '09:00'}–${s.end ?? '17:00'}` }; });
}
export const money = (c: number) => `$${(c / 100).toFixed(2)}`;

/* ---------- Earnings for one selected period (screen and PDF share this) ---------- */
export type EarningsEntry = { id: string; day: string; cents: number; kind: 'leg' | 'hours'; minutes?: number; overtimeMinutes?: number };
export type EarningsRow = { key: string; day: string; assignment: string; legs: number; minutes: number; overtimeMinutes: number; adjustmentCents: number; payCents: number };
export type EarningsReport = { period: Period; from: string; to: string; caption: string; rows: EarningsRow[]; totals: { legs: number; minutes: number; overtimeMinutes: number; adjustmentCents: number; payCents: number } };
const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(new Date(`${day}T12:00:00Z`));
/** Same boundaries as periodKey: weeks run Monday–Sunday, months and years are calendar. */
export function earningsPeriod(day: string, p: Period): { from: string; to: string; caption: string } {
  if (p === 'daily') return { from: day, to: day, caption: fmt(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) };
  if (p === 'weekly') { const from = periodKey(day, 'weekly'), to = shiftDay(from, 6); return { from, to, caption: `${fmt(from, { month: 'short', day: 'numeric' })} – ${fmt(to, { month: 'short', day: 'numeric', year: 'numeric' })}` }; }
  if (p === 'monthly') { const r = calendarRange(day, 'month'); return { ...r, caption: fmt(r.from, { month: 'long', year: 'numeric' }) }; }
  const y = day.slice(0, 4); return { from: `${y}-01-01`, to: `${y}-12-31`, caption: y };
}
export function stepEarningsPeriod(day: string, p: Period, direction: number): string {
  if (p === 'yearly') return `${Number(day.slice(0, 4)) + direction}-01-01`;
  return navigateCalendar(day, p === 'daily' ? 'day' : p === 'weekly' ? 'week' : 'month', direction);
}
/** One row per service date and assignment; approved hours and adjustments are their own rows. Every entry counts once. */
export function driverEarningsReport(entries: EarningsEntry[], legs: DriverEarning[], adjustments: DriverAdjustment[], p: Period, day: string): EarningsReport {
  const { from, to, caption } = earningsPeriod(day, p), inside = (d: string) => d >= from && d <= to;
  const byId = new Map(legs.map(l => [l.id, l])), rows = new Map<string, EarningsRow>(), seen = new Set<string>();
  const row = (key: string, d: string, assignment: string) => { let r = rows.get(key); if (!r) { r = { key, day: d, assignment, legs: 0, minutes: 0, overtimeMinutes: 0, adjustmentCents: 0, payCents: 0 }; rows.set(key, r); } return r; };
  for (const e of entries) {
    if (!inside(e.day) || seen.has(e.id)) continue; seen.add(e.id);
    if (e.kind === 'hours') { const r = row(`${e.day}|2|${e.id}`, e.day, 'Approved hours'); r.minutes += e.minutes ?? 0; r.overtimeMinutes += e.overtimeMinutes ?? 0; r.payCents += e.cents; continue; }
    const l = byId.get(e.id), r = row(`${e.day}|1|${l?.trip_id ?? e.id}`, e.day, l?.assignment ?? 'Not recorded'); r.legs += 1; r.payCents += e.cents;
  }
  for (const a of adjustments) {
    if (!inside(a.applied_on) || seen.has(`adj:${a.id}`)) continue; seen.add(`adj:${a.id}`);
    const r = row(`${a.applied_on}|3|${a.id}`, a.applied_on, 'Approved adjustment'); r.adjustmentCents += a.amount_cents; r.payCents += a.amount_cents;
  }
  const list = [...rows.values()].sort((a, b) => a.key.localeCompare(b.key));
  return { period: p, from, to, caption, rows: list, totals: list.reduce((t, r) => ({ legs: t.legs + r.legs, minutes: t.minutes + r.minutes, overtimeMinutes: t.overtimeMinutes + r.overtimeMinutes, adjustmentCents: t.adjustmentCents + r.adjustmentCents, payCents: t.payCents + r.payCents }), { legs: 0, minutes: 0, overtimeMinutes: 0, adjustmentCents: 0, payCents: 0 }) };
}
export const signedMoney = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;
export const hoursText = (minutes: number, overtime = 0) => minutes ? `${(minutes / 60).toFixed(2)}${overtime ? ` (${(overtime / 60).toFixed(2)} OT)` : ''}` : '—';
export const serviceDate = (day: string) => `${day.slice(5, 7)}/${day.slice(8, 10)}/${day.slice(2, 4)}`;
/** The exact cells the screen and the PDF both print. */
export function earningsCells(report: EarningsReport): { head: string[]; body: string[][]; foot: string[] } {
  return {
    head: ['Service date', 'Assignment', 'Completed legs', 'Approved hours', 'Adjustment', 'Driver pay'],
    body: report.rows.map(r => [serviceDate(r.day), r.assignment, r.legs ? String(r.legs) : '—', hoursText(r.minutes, r.overtimeMinutes), r.adjustmentCents ? signedMoney(r.adjustmentCents) : '—', signedMoney(r.payCents)]),
    foot: ['Period total', '', String(report.totals.legs), hoursText(report.totals.minutes, report.totals.overtimeMinutes), report.totals.adjustmentCents ? signedMoney(report.totals.adjustmentCents) : '—', signedMoney(report.totals.payCents)],
  };
}
/** Attach a requested wait only to this driver's live assignment of that leg, never to a former recipient's history row. */
export function withLegWaits(legs: DriverLeg[], waits: { leg_id: string; requested_wait_minutes: number }[]): DriverLeg[] {
  const byLeg = new Map(waits.map(w => [w.leg_id, w.requested_wait_minutes]));
  return legs.map(l => byLeg.has(l.id) && l.to_address != null && !['fulfilled', 'withdrawn', 'declined'].includes(String(l.response_status)) ? { ...l, requested_wait_minutes: byLeg.get(l.id)! } : l);
}

export type DriverFleetVehicle = { id: string; unit: string | null; make: string | null; model: string | null; year: number | null; plate: string | null; type: string | null; primary: boolean };
/** The signed-in driver's own licence summary and assigned active vehicles for one connected provider, as the provider's Fleet records hold them. */
export type DriverFleet = { driver_id: string; provider_name: string | null; license_on_file: boolean; license_last4: string | null; license_expiry: string | null; license_file_at: string | null; vehicles: DriverFleetVehicle[]; license_state?: string | null; license_file_id?: string | null; license_file_name?: string | null };
/** Not recorded (no date saved), Good through the expiry date, Expired afterwards. */
export function licenseStatus(expiry: string | null, today: string): 'Not recorded' | 'Good' | 'Expired' { return !expiry ? 'Not recorded' : expiry < today ? 'Expired' : 'Good'; }
/** Only the last four characters are ever shown. */
export function maskedLicense(f: Pick<DriverFleet, 'license_on_file' | 'license_last4'>): string { return !f.license_on_file ? 'Not recorded' : f.license_last4 ? `•••• ${f.license_last4}` : 'On file (hidden)'; }
export function vehicleLine(v: DriverFleetVehicle): string { return [v.year, v.make, v.model].filter(Boolean).join(' ') || 'Make / model not recorded'; }

/** Attach stored state, ZIP, unit, building and entry code only to this driver's live assignment of that leg, never to a former recipient's history row. */
export function withLegEndpoints(legs: DriverLeg[], rows: { leg_id: string; pickup: LegEndpoint | null; dropoff: LegEndpoint | null }[]): DriverLeg[] {
  const byLeg = new Map(rows.map(r => [r.leg_id, r]));
  return legs.map(l => { const e = byLeg.get(l.id); return e && l.to_address != null && !['fulfilled', 'withdrawn', 'declined'].includes(String(l.response_status)) ? { ...l, from_parts: e.pickup, to_parts: e.dropoff } : l; });
}
/** Address lines for one endpoint: street with unit, then city/state/ZIP, then building and entry code when recorded. */
export function endpointLines(street: string | null, city: string | null, parts: LegEndpoint | null | undefined): string[] {
  const line1 = [street, parts?.unit && `Unit ${parts.unit}`].filter(Boolean).join(', ');
  const line2 = [[city, parts?.state].filter(Boolean).join(', '), parts?.zip].filter(Boolean).join(' ');
  const line3 = [parts?.building && `Building ${parts.building}`, parts?.accessCode && `Access code ${parts.accessCode}`].filter(Boolean).join(' · ');
  return [line1, line2, line3].filter(Boolean);
}

export const driverLegLabel = (k: string) => k === 'outbound' ? 'Outbound' : k === 'return' ? 'Return' : `Leg ${Number(k.slice(5)) + 2}`;
/** One assigned leg in the shared leg presentation: only this leg's own stored endpoints; a former assignment keeps no address detail. */
export function driverLegView(l: DriverLeg): import('./leg-columns').LegView {
  const gone = ['fulfilled', 'withdrawn', 'declined'].includes(String(l.response_status));
  const place = (street: string | null, city: string | null, parts: LegEndpoint | null | undefined) => ({ street, city, state: parts?.state ?? null, zip: parts?.zip ?? null, unit: parts?.unit ?? null, building: parts?.building ?? null, accessCode: parts?.accessCode ?? null });
  return { label: driverLegLabel(l.leg_key), pickupDate: l.leg_date, pickupTime: l.start_time, dropoffTime: l.end_time, pickup: place(l.from_address, l.from_city, l.from_parts), dropoff: place(l.to_address, l.to_city, l.to_parts), withheld: gone, withheldLabel: 'No longer assigned' };
}
