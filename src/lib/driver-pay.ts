/** W-2 pay math shared by the provider's pay settings and the driver's Earnings, so both screens agree. */
export type PayBasis = 'hourly' | 'per_leg';
export type W2Terms = { driver_id: string; pay_basis: PayBasis; rate_cents: number; overtime_weekly_hours: number; overtime_multiplier: number };
/** One provider-approved actual shift span per driver per day; gaps between legs count, overlapping legs are inside one span so never double count. */
export type ApprovedShift = { driver_id: string; work_date: string; start_time: string; end_time: string };
export type PayLeg = { id: string; driver_id: string | null; leg_date: string; status: string; completed_at: string | null; payout_cents: number | null };
export type PayEntry = { id: string; day: string; cents: number; kind: 'leg' | 'hours'; minutes?: number; overtimeMinutes?: number };

const mins = (t: string) => { const [h, m] = t.slice(0, 5).split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
export const shiftMinutes = (s: Pick<ApprovedShift, 'start_time' | 'end_time'>) => Math.max(0, mins(s.end_time) - mins(s.start_time));
/** Payroll week starts Sunday. */
export function weekStart(day: string): string { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); }

/** Hourly pay per approved shift; minutes past the weekly threshold (chronological within the week) pay at the overtime multiplier. */
export function hourlyEntries(shifts: ApprovedShift[], terms: W2Terms): PayEntry[] {
  if (terms.pay_basis !== 'hourly') return [];
  const seen = new Set<string>(), used = new Map<string, number>(), limit = Math.round(terms.overtime_weekly_hours * 60);
  return shifts.filter(s => s.driver_id === terms.driver_id).sort((a, b) => a.work_date.localeCompare(b.work_date)).flatMap(s => {
    const k = `${s.driver_id}|${s.work_date}`; if (seen.has(k)) return []; seen.add(k);
    const total = shiftMinutes(s), wk = weekStart(s.work_date), before = used.get(wk) ?? 0;
    const regular = Math.max(0, Math.min(total, limit - before)), ot = total - regular; used.set(wk, before + total);
    const cents = Math.round((regular * terms.rate_cents + ot * terms.rate_cents * terms.overtime_multiplier) / 60);
    return [{ id: `hours:${k}`, day: s.work_date, cents, kind: 'hours' as const, minutes: total, overtimeMinutes: ot }];
  });
}

/** Completed legs once each. W-2 hourly drivers are paid by approved hours, so a leg on an approved-shift day adds nothing (no double pay);
 * without an approved shift a recorded legacy payout still counts. W-2 flat per-leg uses the recorded payout or the flat rate. Others use the recorded payout. */
export function legEntries(legs: PayLeg[], terms: W2Terms[], shifts: ApprovedShift[], dayOf: (l: PayLeg) => string = l => l.leg_date): PayEntry[] {
  const byDriver = new Map(terms.map(t => [t.driver_id, t])), shiftDays = new Set(shifts.map(s => `${s.driver_id}|${s.work_date}`)), seen = new Set<string>();
  const out: PayEntry[] = [];
  for (const l of legs) {
    if (l.status !== 'completed' || !l.completed_at || seen.has(l.id)) continue; seen.add(l.id);
    const t = l.driver_id ? byDriver.get(l.driver_id) : undefined;
    let cents = l.payout_cents;
    if (t?.pay_basis === 'hourly' && shiftDays.has(`${l.driver_id}|${l.leg_date}`)) cents = null;
    else if (t?.pay_basis === 'per_leg' && cents == null) cents = t.rate_cents;
    if (cents != null) out.push({ id: l.id, day: dayOf(l), cents, kind: 'leg' });
  }
  return out;
}

export function driverPayEntries(legs: PayLeg[], terms: W2Terms[], shifts: ApprovedShift[], dayOf?: (l: PayLeg) => string): PayEntry[] {
  return [...legEntries(legs, terms, shifts, dayOf), ...terms.flatMap(t => hourlyEntries(shifts, t))];
}
