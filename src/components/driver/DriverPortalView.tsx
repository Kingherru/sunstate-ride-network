import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useDriverTab } from './DriverShell';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { WorkspaceMessaging } from '@/components/messaging/WorkspaceMessaging';
import { NotificationsPanel } from '@/components/dashboard/NotificationsPanel';
import { DriverSettingsView } from './DriverSettingsView';
import { DriverLegResponse } from './DriverLegResponse';
import { DsButton, DsInput } from '@/components/ds/controls';
import { driverPayEntries, type ApprovedShift, type PayLeg, type W2Terms } from '@/lib/driver-pay';
import { calendarRange, clockTime, localDay, periodKey, money, navigateCalendar, todayLocal, type CalendarView, type DriverConnection, type DriverEarning, type DriverLeg, type DriverProfile, type DriverSettings, type Period } from '@/lib/driver-portal';
import { DriverConnectionsView } from './DriverConnectionsView';
import type { DriverSettingsInput } from '@/lib/driver-portal.functions';

export type DriverPortalData = { invites: { id: string; provider_workspace_id?: string; provider_name: string | null; driver_name: string; invited_at: string; employment_type?: string | null }[]; profiles: DriverProfile[]; legs: DriverLeg[]; settings?: DriverSettings; earnings?: DriverEarning[]; connections?: DriverConnection[]; w2?: { terms: W2Terms[]; shifts: ApprovedShift[] } };
const fullDate = (day: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const shortDate = (day: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const periodLabels: Record<Period, string> = { daily: 'Day', weekly: 'Week', monthly: 'Month', yearly: 'Year' };
const legLabel = (k: string) => k === 'outbound' ? 'Outbound' : k === 'return' ? 'Return' : `Leg ${Number(k.slice(5)) + 2}`;

/** Pay per period: completed-leg payouts plus provider-approved W-2 hours (overtime included), each counted once. */
function payBuckets(entries: ReturnType<typeof driverPayEntries>, p: Period) {
  const m = new Map<string, { cents: number; legs: number; minutes: number; ot: number }>();
  for (const e of entries) { const k = periodKey(e.day, p), b = m.get(k) ?? { cents: 0, legs: 0, minutes: 0, ot: 0 }; b.cents += e.cents; if (e.kind === 'leg') b.legs += 1; else { b.minutes += e.minutes ?? 0; b.ot += e.overtimeMinutes ?? 0; } m.set(k, b); }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, v]) => ({ key, ...v }));
}

/** Live and read-only preview use identical calendar, earnings and Settings presentation. */
export function DriverPortalView({ data, readOnly, busy, loading, earningsLoading, onAccept, onLeave, onRangeChange, onSave, onRespond }: {
  data: DriverPortalData; readOnly?: boolean; busy?: boolean; loading?: boolean; earningsLoading?: boolean;
  onRespond?: (offerId: string, accept: boolean) => void;
  onAccept?: (id: string) => void; onLeave?: (id: string) => void; onRangeChange?: (range: { from: string; to: string }) => void; onSave?: (data: DriverSettingsInput) => Promise<void>;
}) {
  const tab = useDriverTab(), navigate = useNavigate();
  const messageTarget = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; return { provider: typeof q.provider === 'string' ? q.provider : undefined, driver: typeof q.driver === 'string' ? q.driver : undefined }; } });
  const [day, setDay] = useState(todayLocal), [view, setView] = useState<CalendarView>('day'), [period, setPeriod] = useState<Period>('weekly');
  const range = calendarRange(day, view);
  useEffect(() => { onRangeChange?.(range); }, [range.from, range.to, onRangeChange]);
  const legs = [...data.legs].filter(l => l.leg_date >= range.from && l.leg_date <= range.to && l.status !== 'canceled').sort((a, b) => (a.leg_date + (a.start_time ?? '')).localeCompare(b.leg_date + (b.start_time ?? '')));
  const showsPay = legs.some(l => l.response_required || l.payout_kind === 'referral' || data.profiles.some(p => p.driver_id === l.driver_id && p.employment_type === 'independent_contractor'));
  const buckets = payBuckets(driverPayEntries((data.earnings ?? data.legs) as PayLeg[], data.w2?.terms ?? [], data.w2?.shifts ?? [], l => localDay(l.completed_at!)), period), clock = data.settings?.clock ?? '12';
  return <div className="space-y-4 min-w-0">
    {tab === 'connections' && <DriverConnectionsView profiles={data.profiles} connections={data.connections} invites={data.invites} readOnly={readOnly} busy={busy} onAccept={onAccept} onLeave={onLeave} onMessage={(provider, driver) => void navigate({ to: '/driver', search: { tab: 'messaging', provider, driver } })} />}
    {tab === 'messaging' && <section aria-label="Driver messaging" className="min-w-0"><WorkspaceMessaging mode="portal" driverMode readOnly={readOnly} initialTargetWorkspaceId={messageTarget.provider} initialDriverId={messageTarget.driver} /></section>}
    {tab === 'notifications' && <section aria-label="Driver notifications" className="portal-business-section p-4 sm:p-5">{readOnly ? <div className="space-y-2"><h2 className="ds-subheading">Notifications</h2><div className="rounded-ds-sm border border-ds-border p-3"><p className="ds-label">New connection accepted</p><p className="ds-support">Gulf Coast Transport (Demo)</p><DsButton size="sm" variant="secondary" disabled>Open conversation</DsButton></div></div> : <NotificationsPanel />}</section>}
    {tab === 'schedule' && <section aria-label="My legs" className="portal-business-section p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-ds-border pb-3"><h2 className="ds-subheading uppercase">Assigned legs</h2><div className="flex gap-1" role="group" aria-label="Schedule view">{(['day', 'week', 'month'] as const).map(v => <DsButton size="sm" key={v} variant={v === view ? 'primary' : 'ghost'} aria-pressed={v === view} onClick={() => setView(v)}>{v === 'day' ? 'Day' : v === 'week' ? 'Week' : 'Month'}</DsButton>)}</div></div>
      <div className="flex flex-wrap items-center gap-2"><DsButton size="sm" variant="ghost" aria-label="Previous period" onClick={() => setDay(navigateCalendar(day, view, -1))}><ChevronLeft className="size-4" /></DsButton><p className="ds-label flex-1 min-w-0" aria-live="polite">{fullDate(day)}</p><DsButton size="sm" variant="ghost" aria-label="Next period" onClick={() => setDay(navigateCalendar(day, view, 1))}><ChevronRight className="size-4" /></DsButton><DsButton size="sm" variant="ghost" onClick={() => setDay(todayLocal())}>Today</DsButton><DsInput type="date" aria-label="Schedule date" className="w-auto max-w-full" value={day} onChange={e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setDay(e.target.value); }} /></div>
      {view !== 'day' && <p className="ds-caption">{shortDate(range.from)} – {shortDate(range.to)}</p>}
      {loading ? <p role="status" className="ds-support py-3">Loading assigned legs…</p> : !legs.length ? <p className="ds-support py-3">No assigned legs for this {view}.</p> : <div className="overflow-x-auto"><table className="w-full ds-body table-fixed [&_th]:text-left [&_th]:font-semibold [&_th]:p-2 [&_th]:!whitespace-normal [&_td]:!whitespace-normal [&_td]:!overflow-visible [&_td]:p-2 [&_td]:align-top [&_td]:break-words"><thead className="hidden md:table-header-group border-b border-ds-border"><tr><th>Patient first name</th><th>Patient last name</th><th>Pickup address</th><th>Drop-off address</th><th>Pickup date / time</th>{showsPay && <th>Driver payout / response</th>}</tr></thead><tbody className="block md:table-row-group divide-y divide-ds-border">{legs.map(l => <tr key={l.id} className="grid grid-cols-2 md:table-row py-2 md:py-0"><td className="block md:table-cell"><span className="block md:hidden ds-caption">Patient first name</span>{l.response_status === 'fulfilled' || l.response_status === 'withdrawn' || l.response_status === 'declined' ? 'No longer assigned' : l.patient_first_name ?? l.patient ?? ''}</td><td className="block md:table-cell"><span className="block md:hidden ds-caption">Patient last name</span>{l.patient_last_name ?? ''}</td><td className="block md:table-cell"><span className="block md:hidden ds-caption">Pickup address</span>{[l.from_address, l.from_city].filter(Boolean).join(', ')}</td><td className="block md:table-cell"><span className="block md:hidden ds-caption">Drop-off address</span>{[l.to_address, l.to_city].filter(Boolean).join(', ')}</td><td className="block col-span-2 md:table-cell"><span className="block md:hidden ds-caption">Pickup date / time</span>{shortDate(l.leg_date)}<br />{clockTime(l.start_time, clock)}<div className="ds-caption">{legLabel(l.leg_key)} · {l.response_status === 'fulfilled' ? 'Fulfilled' : l.status === 'completed' ? 'Completed' : 'Scheduled'}<br />{l.provider_name ?? 'Provider'}</div></td>{showsPay && <td className="block col-span-2 md:table-cell"><span className="block md:hidden ds-caption">Driver payout / response</span>{l.response_required || l.payout_kind === 'referral' || data.profiles.some(p => p.driver_id === l.driver_id && p.employment_type === 'independent_contractor') ? <DriverLegResponse leg={l} readOnly={readOnly} busy={busy} onRespond={onRespond} /> : <span className="ds-caption">Assigned</span>}</td>}</tr>)}</tbody></table></div>}
    </section>}
    {tab === 'earnings' && <section aria-label="Earnings" className="portal-business-section p-4 sm:p-5 space-y-3"><h2 className="ds-subheading uppercase border-b border-ds-border pb-3">Pay</h2><div className="flex gap-2 flex-wrap" role="group" aria-label="Earnings period">{(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => <DsButton key={p} size="sm" variant={p === period ? 'primary' : 'ghost'} aria-pressed={p === period} onClick={() => setPeriod(p)}>{periodLabels[p]}</DsButton>)}</div>
      {earningsLoading ? <p role="status">Loading earnings…</p> : !buckets.length ? <p className="ds-support">No completed legs with a payout or approved hours yet.</p> : <><p className="ds-label tabular-nums">Total pay: {money(buckets.reduce((total, b) => total + b.cents, 0))}</p><table className="w-full ds-body [&_td]:py-2 [&_th]:py-2"><thead><tr className="border-b border-ds-border"><th className="text-left">{period === 'weekly' ? 'Week of' : 'Period'}</th><th className="text-right">Legs</th><th className="text-right">Approved hours</th><th className="text-right">Pay</th></tr></thead><tbody className="divide-y divide-ds-border">{buckets.map(b => <tr key={b.key}><td>{b.key}</td><td className="text-right">{b.legs}</td><td className="text-right tabular-nums">{b.minutes ? `${(b.minutes / 60).toFixed(2)}${b.ot ? ` (${(b.ot / 60).toFixed(2)} OT)` : ''}` : '—'}</td><td className="text-right font-semibold tabular-nums">{money(b.cents)}</td></tr>)}</tbody></table></>}
    </section>}
    {tab === 'settings' && data.settings && <DriverSettingsView key={JSON.stringify([data.settings, data.profiles])} settings={data.settings} profiles={data.profiles} readOnly={readOnly} busy={busy} onSave={onSave} onLeave={onLeave} />}
  </div>;
}
