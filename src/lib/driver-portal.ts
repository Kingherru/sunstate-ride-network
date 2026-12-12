/** Driver Portal pure rules: earnings count each completed leg's payout once, on its completion date. */
export type DriverLeg = { id: string; trip_id: string; leg_key: string; leg_date: string; start_time: string | null; end_time: string | null; status: 'scheduled' | 'completed' | 'canceled';
  completed_at: string | null; payout_cents: number | null; payout_kind: string | null; from_address: string | null; from_city: string | null; to_address: string | null; to_city: string | null;
  patient: string | null; patient_first_name?: string | null; patient_last_name?: string | null; provider_name: string | null; driver_id: string;
  offer_id?: string | null; response_required?: boolean; response_status?: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'fulfilled' | null };
export type DriverProfile = { driver_id: string; provider_name: string | null; availability: any; vacation_start: string | null; vacation_end: string | null; employment_type: string | null; link_id: string };
export type DriverConnection = { driver_id: string; provider_workspace_id: string; provider_name: string | null; employment_type: string | null; link_id: string; status: 'active' | 'connection_required'; basis: string; contractor_workspace_id: string | null };
export type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type CalendarView = 'day' | 'week' | 'month';
export type DriverEarning = Pick<DriverLeg, 'id' | 'leg_date' | 'status' | 'completed_at' | 'payout_cents' | 'provider_name' | 'driver_id'>;
export type DriverSettings = { first_name: string; last_name: string; phone: string; email: string | null; pending_email: string | null; clock: '12' | '24'; home_address: string; home_city: string; home_state: string; home_zip: string };
/** Calendar navigation uses date-only arithmetic, not UTC conversion of the driver's local day. */
export function todayLocal(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function shiftDay(day: string, amount: number): string {
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + amount); return d.toISOString().slice(0, 10);
}
export function calendarRange(day: string, view: CalendarView): { from: string; to: string } {
  if (view === 'day') return { from: day, to: day };
  if (view === 'week') { const from = periodKey(day, 'weekly'); return { from, to: shiftDay(from, 6) }; }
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
