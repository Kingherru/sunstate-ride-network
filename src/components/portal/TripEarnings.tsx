import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { DsButton } from '@/components/ds/controls';
import { downloadCsv } from './SplitView';
import { DriverEarningsPanel } from '@/components/dashboard/DriverEarningsPanel';
import { listTripEarnings } from '@/lib/trip-earnings.functions';
import { tripEarningTotals, type TripEarningRow } from '@/lib/trip-earnings';
import { RecordTable } from './RecordTable';
import { EarningsLedger } from './EarningsLedger';
import { usePortalQuery, usePortalPreview } from './preview-data';
import { useRequestDetails } from './request-detail-context';

const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';
const kindLabel = { w2: 'W2 driver', w9: 'W9 contractor', referral: 'Referral' } as const;
const completed = (value: string | null) => value ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium' }).format(new Date(value)) : 'Not completed';

/** Stored per-leg entitlements with separate driver and provider-referral totals. */
export function TripEarnings({ onBack }: { onBack?: () => void }) {
  const preview = usePortalPreview();
  const [range, setRange] = useState({ start: monthStart(), end: today() });
  const [drilldown, setDrilldown] = useState<{ id: string; name: string } | null>(null);
  const list = useServerFn(listTripEarnings), openTrip = useRequestDetails();
  const q = usePortalQuery<TripEarningRow[]>({ queryKey: ['trip-earnings', range], queryFn: () => list({ data: range }), enabled: range.end >= range.start });
  const rows = q.data ?? [], totals = tripEarningTotals(rows);
  const exportCsv = () => preview.active ? void toast('Preview only — no file was created or downloaded.') : downloadCsv(`trip-earnings-${range.start}-${range.end}`, [['Payee', 'Type', 'Trip', 'Leg', 'Leg date', 'Completed', 'Earnings (USD)', 'Payment status'], ...rows.map(r => [r.payee, kindLabel[r.kind], r.reference, r.legLabel, r.legDate, completed(r.completedAt), (r.amountCents / 100).toFixed(2), r.paymentStatus])]);
  return <div className="portal-compact-module" data-testid="trip-earnings">
    <div className="psv-tools"><label>From <input type="date" value={range.start} onChange={e => setRange({ ...range, start: e.target.value })} /></label><label>To <input type="date" value={range.end} onChange={e => setRange({ ...range, end: e.target.value })} /></label><button type="button" className="psv-btn psv-small" onClick={() => setRange({ start: monthStart(), end: today() })}>Clear filters</button><span className="psv-grow" /><button type="button" className="psv-btn psv-small" onClick={() => onBack?.()}>‹ Back to overview</button><button type="button" className="psv-btn psv-small" disabled={!rows.length} onClick={exportCsv}>Download CSV</button></div>
    <div className="psv-earn-body space-y-3"><div>
      <div className="psv-strip" role="status"><div>{rows.length} records · {range.start} to {range.end}<small>Driver payouts use recorded leg payouts and stay separate from referral compensation. Clear filters returns to this month.</small></div><div>W2 drivers <strong className="portal-money">{usd(totals.w2)}</strong></div><div>W9 contractors <strong className="portal-money">{usd(totals.w9)}</strong></div><div>Referral <strong className="portal-money">{usd(totals.referral)}</strong></div></div>
      {range.end < range.start ? <p role="alert" className="ds-support text-ds-error">End date must follow start date.</p> : q.isLoading ? <p role="status" className="ds-support">Loading trip earnings…</p> : q.isError ? <p role="alert" className="ds-support text-ds-error">Trip earnings are unavailable.</p> : <RecordTable<TripEarningRow> tableId="trip-earnings" rows={rows} rowKey={r => r.id} empty="No recorded trip earnings in this date range." columns={[
        { id: 'payee', label: 'Payee', width: 250, minWidth: 210, wrap: true, render: r => <div><span className="block font-semibold">{r.payee}</span><span className="ds-caption">{kindLabel[r.kind]}</span>{r.driverId && <DsButton size="sm" variant="ghost" className="mt-1" onClick={() => setDrilldown({ id: r.driverId!, name: r.payee })}>Driver balance & actions</DsButton>}</div> },
        { id: 'trip', label: 'Trip leg', width: 290, minWidth: 240, wrap: true, render: r => <div><DsButton size="sm" variant="ghost" onClick={() => openTrip({ kind: 'trip', id: r.tripId } as never)}>{r.reference}</DsButton><span className="block">{r.legLabel} · {r.legDate}</span><span className="ds-caption">Completed: {completed(r.completedAt)}</span></div> },
        { id: 'earnings', label: 'Earnings', width: 150, minWidth: 130, render: r => <span className="portal-money font-semibold">{usd(r.amountCents)}</span> },
        { id: 'status', label: 'Payment status', width: 220, minWidth: 190, wrap: true, render: r => r.kind === 'referral' ? <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">{r.paymentStatus}</Link> : <span>{r.paymentStatus}</span> },
      ]} />}
    </div>
    {drilldown && <section className="space-y-3" aria-label={`Driver drilldown ${drilldown.name}`}><div className="flex items-center justify-between gap-3"><h2 className="ds-subheading text-ds-primary">{drilldown.name} · authoritative balance and payment actions</h2><DsButton size="sm" variant="ghost" onClick={() => setDrilldown(null)}>Close drilldown</DsButton></div><DriverEarningsPanel key={drilldown.id} initialDriverId={drilldown.id} /></section>}
    <details className="psv-more"><summary>Earnings records &amp; exports</summary><EarningsLedger /></details>
  </div></div>;
}
