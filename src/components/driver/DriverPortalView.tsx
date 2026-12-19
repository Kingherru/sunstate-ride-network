import { useEffect, useState } from 'react';
import { formatWait } from '@/lib/requested-wait';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useDriverTab } from './DriverShell';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { WorkspaceMessaging } from '@/components/messaging/WorkspaceMessaging';
import { NotificationsPanel } from '@/components/dashboard/NotificationsPanel';
import { DriverSettingsView, type DriverFleetState } from './DriverSettingsView';
import { DriverLegResponse } from './DriverLegResponse';
import { DsButton, DsInput } from '@/components/ds/controls';
import { driverPayEntries, type ApprovedShift, type PayLeg, type W2Terms } from '@/lib/driver-pay';
import { calendarRange, shiftDay, clockTime, localDay, navigateCalendar, todayLocal, todayInZone, endpointLines, driverEarningsReport, earningsCells, stepEarningsPeriod, type DriverAdjustment, type CalendarView, type DriverConnection, type DriverEarning, type DriverLeg, type DriverProfile, type DriverSettings, type Period } from '@/lib/driver-portal';
import { DriverConnectionsView } from './DriverConnectionsView';
import type { DriverSettingsInput } from '@/lib/driver-portal.functions';

export type DriverPortalData = { invites: { id: string; provider_workspace_id?: string; provider_name: string | null; driver_name: string; invited_at: string; employment_type?: string | null }[]; profiles: DriverProfile[]; legs: DriverLeg[]; settings?: DriverSettings; earnings?: DriverEarning[]; adjustments?: DriverAdjustment[]; connections?: DriverConnection[]; w2?: { terms: W2Terms[]; shifts: ApprovedShift[] }; fleet?: DriverFleetState };
const fullDate = (day: string) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const shortDate = (day: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
const monthName = (day: string) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day.slice(0, 7)}-01T12:00:00Z`));
/** Sunday-first cells of one month, matching the Sunday–Saturday week view. */
export function monthCells(from: string, to: string): (string | null)[] { const lead = new Date(`${from}T12:00:00Z`).getUTCDay(), out: (string | null)[] = Array(lead).fill(null); for (let d = from; d <= to; d = shiftDay(d, 1)) out.push(d); return out; }
const periodLabels: Record<Period, string> = { daily: 'Day', weekly: 'Week', monthly: 'Month', yearly: 'Year' };
const legLabel = (k: string) => k === 'outbound' ? 'Outbound' : k === 'return' ? 'Return' : `Leg ${Number(k.slice(5)) + 2}`;

/** Live and read-only preview use identical calendar, earnings and Settings presentation. */
export function DriverPortalView({ data, readOnly, busy, loading, earningsLoading, onAccept, onLeave, onRangeChange, onSave, onRespond }: {
  data: DriverPortalData; readOnly?: boolean; busy?: boolean; loading?: boolean; earningsLoading?: boolean;
  onRespond?: (offerId: string, accept: boolean) => void;
  onAccept?: (id: string) => void; onLeave?: (id: string) => void; onRangeChange?: (range: { from: string; to: string }) => void; onSave?: (data: DriverSettingsInput) => Promise<void>;
}) {
  const tab = useDriverTab(), navigate = useNavigate();
  const messageTarget = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; return { provider: typeof q.provider === 'string' ? q.provider : undefined, driver: typeof q.driver === 'string' ? q.driver : undefined }; } });
  const [day, setDay] = useState(() => todayInZone()), [view, setView] = useState<CalendarView>('day'), [period, setPeriod] = useState<Period>('weekly'), [payDay, setPayDay] = useState(todayLocal), [pdfBusy, setPdfBusy] = useState(false);
  const range = calendarRange(day, view);
  useEffect(() => { onRangeChange?.(range); }, [range.from, range.to, onRangeChange]);
  const legs = [...data.legs].filter(l => l.leg_date >= range.from && l.leg_date <= range.to && l.status !== 'canceled').sort((a, b) => (a.leg_date + (a.start_time ?? '')).localeCompare(b.leg_date + (b.start_time ?? '')));
  const report = driverEarningsReport(driverPayEntries((data.earnings ?? data.legs) as PayLeg[], data.w2?.terms ?? [], data.w2?.shifts ?? [], l => localDay(l.completed_at!)), data.earnings ?? data.legs, data.adjustments ?? [], period, payDay), cells = earningsCells(report), clock = data.settings?.clock ?? '12';
  return <div className="space-y-4 min-w-0">
    {tab === 'connections' && <DriverConnectionsView profiles={data.profiles} connections={data.connections} invites={data.invites} readOnly={readOnly} busy={busy} onAccept={onAccept} onLeave={onLeave} onMessage={(provider, driver) => void navigate({ to: '/driver', search: { tab: 'messaging', provider, driver } })} />}
    {tab === 'messaging' && <section aria-label="Driver messaging" className="min-w-0"><WorkspaceMessaging mode="portal" driverMode readOnly={readOnly} initialTargetWorkspaceId={messageTarget.provider} initialDriverId={messageTarget.driver} /></section>}
    {tab === 'notifications' && <section aria-label="Driver notifications" className="portal-business-section p-4 sm:p-5">{readOnly ? <div className="space-y-2"><h2 className="ds-subheading">Notifications</h2><div className="rounded-ds-sm border border-ds-border p-3"><p className="ds-label">New connection accepted</p><p className="ds-support">Gulf Coast Transport (Demo)</p><DsButton size="sm" variant="secondary" disabled>Open conversation</DsButton></div></div> : <NotificationsPanel />}</section>}
    {tab === 'schedule' && <section aria-label="My legs" className="portal-business-section p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-ds-border pb-3"><h2 className="ds-subheading uppercase">Assigned legs</h2><div className="flex gap-1" role="group" aria-label="Schedule view">{(['day', 'week', 'month'] as const).map(v => <DsButton size="sm" key={v} variant={v === view ? 'primary' : 'ghost'} aria-pressed={v === view} onClick={() => setView(v)}>{v === 'day' ? 'Day' : v === 'week' ? 'Week' : 'Month'}</DsButton>)}</div></div>
      <div className="driver-pay-controls"><div className="driver-pay-stepper"><DsButton size="sm" variant="ghost" aria-label={`Previous ${view}`} onClick={() => setDay(navigateCalendar(day, view, -1))}><ChevronLeft className="size-4" /></DsButton><p className="ds-label tabular-nums" aria-live="polite" data-testid="schedule-period">{view === 'day' ? fullDate(day) : view === 'week' ? `${shortDate(range.from)} – ${shortDate(range.to)}` : monthName(day)}</p><DsButton size="sm" variant="ghost" aria-label={`Next ${view}`} onClick={() => setDay(navigateCalendar(day, view, 1))}><ChevronRight className="size-4" /></DsButton></div><DsButton size="sm" variant="ghost" onClick={() => setDay(todayInZone())}>Today</DsButton><DsInput type="date" aria-label="Schedule date" className="w-auto max-w-full" value={day} onChange={e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setDay(e.target.value); }} /></div>
      {view === 'month' && <div className="driver-month" role="group" aria-label={`Days of ${monthName(day)}`}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(w => <span key={w} className="driver-month-head" aria-hidden>{w}</span>)}{monthCells(range.from, range.to).map((d, i) => { if (!d) return <span key={`pad-${i}`} aria-hidden />; const n = legs.filter(l => l.leg_date === d).length; return <button key={d} type="button" className="driver-month-day" data-today={d === todayInZone() || undefined} aria-label={`${fullDate(d)}, ${n} assigned ${n === 1 ? 'leg' : 'legs'}. Open day`} onClick={() => { setDay(d); setView('day'); }}><span>{Number(d.slice(8))}</span>{n > 0 && <span className="driver-month-count">{n} {n === 1 ? 'leg' : 'legs'}</span>}</button>; })}</div>}
      {loading ? <p role="status" className="ds-support py-3">Loading assigned legs…</p> : !legs.length ? <p className="ds-support py-3">No assigned legs for this {view}.</p> : <div className="overflow-x-auto"><table className="driver-leg-grid" aria-label={`Assigned legs, ${view}`}><thead><tr><th scope="col">Date / leg</th><th scope="col">Patient</th><th scope="col">Pickup</th><th scope="col">Estimated drop-off</th><th scope="col">Provider</th><th scope="col">Driver payout / status</th></tr></thead><tbody>{legs.map(l => { const gone = l.response_status === 'fulfilled' || l.response_status === 'withdrawn' || l.response_status === 'declined'; const pays = l.response_required || l.payout_kind === 'referral' || data.profiles.some(p => p.driver_id === l.driver_id && p.employment_type === 'independent_contractor'); const nextDay = !!l.start_time && !!l.end_time && l.end_time < l.start_time; return <tr key={l.id} data-leg={l.leg_key}>
        <td data-label="Date / leg">{shortDate(l.leg_date)}<div className="ds-caption">{legLabel(l.leg_key)}</div></td>
        <td data-label="Patient">{gone ? 'No longer assigned' : [l.patient_first_name ?? l.patient, l.patient_last_name].filter(Boolean).join(' ') || 'Not recorded'}</td>
        <td data-label="Pickup"><strong>{clockTime(l.start_time, clock)}</strong><div data-endpoint="pickup">{endpointLines(l.from_address, l.from_city, l.from_parts).map((t, i) => <div key={i}>{t}</div>)}{!l.from_address && !l.from_city && (gone ? '—' : 'Not recorded')}</div></td>
        <td data-label="Estimated drop-off"><strong>{l.end_time ? clockTime(l.end_time, clock) : 'Not recorded'}</strong>{nextDay && <span className="ds-caption"> · {shortDate(shiftDay(l.leg_date, 1))}</span>}<div data-endpoint="dropoff">{endpointLines(l.to_address, l.to_city, l.to_parts).map((t, i) => <div key={i}>{t}</div>)}{!l.to_address && !l.to_city && (gone ? '—' : 'Not recorded')}</div>{l.requested_wait_minutes ? <div data-requested-wait className="ds-caption mt-1 font-semibold">Requested wait at this stop: {formatWait(l.requested_wait_minutes)}</div> : null}</td>
        <td data-label="Provider">{l.provider_name ?? 'Provider'}</td>
        <td data-label="Driver payout / status">{pays ? <DriverLegResponse leg={l} readOnly={readOnly} busy={busy} onRespond={onRespond} /> : null}<div className="ds-caption">{l.response_status === 'fulfilled' ? 'Fulfilled' : l.status === 'completed' ? 'Completed' : pays ? 'Scheduled' : 'Assigned · Scheduled'}</div></td>
      </tr>; })}</tbody></table></div>}
    </section>}
    {tab === 'app' && <section aria-label="Driver App" className="portal-business-section p-4 sm:p-5 space-y-4"><h2 className="ds-subheading uppercase border-b border-ds-border pb-3">Driver App</h2>
      <div className="grid gap-3 sm:grid-cols-2">{(['Apple iPhone', 'Android'] as const).map(store => <div key={store} className="driver-app-slot" aria-label={`${store} app`}><p className="ds-label text-ds-primary">{store}</p><p className="ds-subheading">Coming soon</p><p className="ds-support">No download is available yet. Until then, use this Driver Portal in your phone’s browser.</p></div>)}</div>
      <div className="space-y-2"><h3 className="ds-label uppercase text-ds-primary">Sign-in information</h3><p className="ds-body">Sign in with the email address and password of your driver account{data.settings?.email ? <>: <strong className="break-all">{data.settings.email}</strong></> : '.'}</p><p className="ds-support">Email and password are the only supported sign-in details. Phone-number sign-in is not available.</p>{readOnly ? <DsButton size="sm" variant="secondary" disabled>Reset Password</DsButton> : <Link to="/forgot-password" className="fleet-btn">Reset Password</Link>}</div>
    </section>}
    {tab === 'earnings' && <section aria-label="Earnings" className="portal-business-section p-4 sm:p-5 space-y-3"><h2 className="ds-subheading uppercase border-b border-ds-border pb-3">Driver earnings</h2>
      <div className="driver-pay-controls">
        <div className="flex gap-1" role="group" aria-label="Earnings period">{(['daily', 'weekly', 'monthly', 'yearly'] as Period[]).map(p => <DsButton key={p} size="sm" variant={p === period ? 'primary' : 'ghost'} aria-pressed={p === period} onClick={() => setPeriod(p)}>{periodLabels[p]}</DsButton>)}</div>
        <div className="driver-pay-stepper"><DsButton size="sm" variant="ghost" aria-label={`Previous ${periodLabels[period].toLowerCase()}`} onClick={() => setPayDay(stepEarningsPeriod(payDay, period, -1))}><ChevronLeft className="size-4" /></DsButton><p className="ds-label tabular-nums" aria-live="polite" data-testid="earnings-period">{report.caption}</p><DsButton size="sm" variant="ghost" aria-label={`Next ${periodLabels[period].toLowerCase()}`} onClick={() => setPayDay(stepEarningsPeriod(payDay, period, 1))}><ChevronRight className="size-4" /></DsButton></div>
        <DsButton size="sm" variant="ghost" onClick={() => setPayDay(todayLocal())}>Today</DsButton>
        {period !== 'daily' && <DsButton size="sm" variant="secondary" disabled={earningsLoading || pdfBusy} onClick={() => { setPdfBusy(true); void import('@/lib/driver-period-pdf').then(m => m.buildDriverPeriodPdf(report, [data.settings?.first_name, data.settings?.last_name].filter(Boolean).join(' ')).save(m.driverPeriodPdfName(report))).finally(() => setPdfBusy(false)); }}><Download className="size-4" aria-hidden="true" /> Download PDF</DsButton>}
      </div>
      {earningsLoading ? <p role="status">Loading earnings…</p> : <div className="overflow-x-auto"><table className="finance-grid" aria-label={`Driver earnings, ${report.caption}`}>
        <thead><tr>{cells.head.map((h, i) => <th key={h} scope="col" className={i > 1 ? 'text-right' : 'text-left'}>{h}</th>)}</tr></thead>
        <tbody>{cells.body.length ? cells.body.map((r, n) => <tr key={report.rows[n]?.key ?? n}>{r.map((c, i) => <td key={i} className={i > 1 ? 'text-right tabular-nums' : ''}>{c}</td>)}</tr>) : <tr><td colSpan={6}>No completed assignments, approved hours or adjustments in this {periodLabels[period].toLowerCase()}.</td></tr>}</tbody>
        <tfoot><tr>{cells.foot.map((c, i) => i === 0 ? <th key={i} scope="row" colSpan={2} className="text-left">{c}</th> : i === 1 ? null : <td key={i} className="text-right tabular-nums" {...(i === 5 ? { 'data-testid': 'earnings-total' } : {})}>{c}</td>)}</tr></tfoot>
      </table></div>}
    </section>}
    {tab === 'settings' && data.settings && <DriverSettingsView key={JSON.stringify([data.settings, data.profiles])} settings={data.settings} profiles={data.profiles} fleet={data.fleet} readOnly={readOnly} busy={busy} onSave={onSave} onLeave={onLeave} />}
  </div>;
}
