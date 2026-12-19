/** Pass 6: a patient's requested driver wait. Information only: it never feeds billable wait minutes or any price. */
export const WAIT_MIN = 1, WAIT_MAX = 1440, WAIT_COMMON_MIN = 30, WAIT_COMMON_MAX = 480;

export function formatWait(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} hr` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}
/** "9h15", "9:15", "9 hr 15 min", "45m" or plain minutes ("555"). Null when unreadable or out of range. */
export function parseWaitDuration(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/\s+/g, '');
  let total: number | null = null, m: RegExpExecArray | null;
  if ((m = /^(\d{1,2})(?:h|hr|hrs|hours?|:)(\d{1,2})?(?:m|min|mins|minutes?)?$/.exec(s))) total = Number(m[1]) * 60 + Number(m[2] ?? 0);
  else if ((m = /^(\d{1,4})(?:m|min|mins|minutes?)?$/.exec(s))) total = Number(m[1]);
  if (total === null || (m && m[2] && Number(m[2]) > 59)) return null;
  return total >= WAIT_MIN && total <= WAIT_MAX ? total : null;
}
const whole = (v: unknown) => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d{1,4}$/.test(v) ? Number(v) : NaN; return Number.isInteger(n) && n >= WAIT_MIN && n <= WAIT_MAX ? n : null; };

export type RequestedWait = { minutes: number; legKey: string; stopIndex: number | null; address: string; city: string };
/** Reads the stored request from a trip or request row. The wait belongs to the stop record itself, so stop order never moves it. */
export function requestedWait(row: Record<string, unknown> | null | undefined): RequestedWait | null {
  if (!row || row['trip_kind'] === 'medical_delivery') return null;
  const stops = Array.isArray(row['additional_stops']) ? row['additional_stops'] as Record<string, unknown>[] : [];
  const i = stops.findIndex(s => whole(s?.['waitMinutes']) !== null);
  if (i >= 0) return { minutes: whole(stops[i]!['waitMinutes'])!, legKey: `stop-${i}`, stopIndex: i, address: String(stops[i]!['address'] ?? ''), city: String(stops[i]!['city'] ?? '') };
  const primary = whole(row['requested_wait_minutes']);
  return primary === null ? null : { minutes: primary, legKey: 'outbound', stopIndex: null, address: String(row['dropoff_address'] ?? ''), city: String(row['dropoff_city'] ?? '') };
}
export const waitStopLabel = (w: Pick<RequestedWait, 'address' | 'city'>) => [w.address, w.city].filter(Boolean).join(', ') || 'the appointment stop';

/* Booking form state: the first drop-off keeps the wait on the request; a Multi Trip stop keeps it on the stop. */
type FormStop = { waitMinutes?: number | null | undefined };
export type WaitTarget = 'dropoff' | number;
export function formWait<S extends FormStop>(form: { requestedWaitMinutes?: number | null | undefined; additionalStops?: S[] }): { minutes: number; target: WaitTarget } | null {
  const i = (form.additionalStops ?? []).findIndex(s => s.waitMinutes != null);
  if (i >= 0) return { minutes: form.additionalStops![i]!.waitMinutes!, target: i };
  return form.requestedWaitMinutes != null ? { minutes: form.requestedWaitMinutes, target: 'dropoff' } : null;
}
export function withFormWait<S extends FormStop>(stops: S[], minutes: number | null, target: WaitTarget): { requestedWaitMinutes: number | null; additionalStops: S[] } {
  return { requestedWaitMinutes: target === 'dropoff' ? minutes : null, additionalStops: stops.map((s, i) => { const { waitMinutes: _drop, ...rest } = s; void _drop; return (target === i && minutes != null ? { ...rest, waitMinutes: minutes } : rest) as S; }) };
}

/** Review facts for Trip Details and later reports: requested and billable stay separate; the charge comes only from billable minutes. */
export type WaitReview = { requestedMinutes: number | null; requestedStop: string | null; requestedLegKey: string | null; billableMinutes: number | null; rateCents: number; rateUnit: 'minute' | 'half_hour' | 'hour'; waitChargeCents: number; transportCents: number; totalCents: number; providerTerms?: import('./trip-wait-terms').SubmittedWait | null };
