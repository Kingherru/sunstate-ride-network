/** Driver Portal pure rules: earnings count each completed leg's payout once, on its completion date. */
export type DriverLeg = { id: string; trip_id: string; leg_key: string; leg_date: string; start_time: string | null; end_time: string | null; status: 'scheduled' | 'completed' | 'canceled';
  completed_at: string | null; payout_cents: number | null; payout_kind: string | null; from_address: string | null; from_city: string | null; to_address: string | null; to_city: string | null;
  patient: string | null; provider_name: string | null; driver_id: string };
export type DriverProfile = { driver_id: string; provider_name: string | null; availability: any; vacation_start: string | null; vacation_end: string | null; employment_type: string | null; link_id: string };
export type Period = 'daily' | 'weekly' | 'monthly' | 'yearly';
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
export function earningsBuckets(legs: DriverLeg[], p: Period, zone = PAYOUT_ZONE): { key: string; cents: number; legs: number }[] {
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
