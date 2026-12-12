import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { DriverEarningsPanel } from '@/components/dashboard/DriverEarningsPanel';
import { listTripEarnings } from '@/lib/trip-earnings.functions';
import { tripEarningTotals, type TripEarningRow } from '@/lib/trip-earnings';
import { RecordTable } from './RecordTable';
import { EarningsLedger } from './EarningsLedger';
import { usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';

const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => today().slice(0, 8) + '01';
const kindLabel = { w2: 'W2 driver', w9: 'W9 contractor', referral: 'Referral' } as const;
const completed = (value: string | null) => value ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium' }).format(new Date(value)) : 'Not completed';

/** Stored per-leg entitlements with separate driver and provider-referral totals. */
export function TripEarnings() {
  const [range, setRange] = useState({ start: monthStart(), end: today() });
  const [drilldown, setDrilldown] = useState<{ id: string; name: string } | null>(null);
  const list = useServerFn(listTripEarnings), openTrip = useRequestDetails();
  const q = usePortalQuery<TripEarningRow[]>({ queryKey: ['trip-earnings', range], queryFn: () => list({ data: range }), enabled: range.end >= range.start });
  const rows = q.data ?? [], totals = tripEarningTotals(rows);
  return <div className="portal-compact-module space-y-4">
    <section className="portal-business-section"><h2 className="portal-business-heading ds-label uppercase">Trip Earnings</h2><div className="portal-business-body space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><DsField label="From">{p => <DsInput {...p} type="date" value={range.start} onChange={e => setRange({ ...range, start: e.target.value })} />}</DsField><DsField label="Through">{p => <DsInput {...p} type="date" value={range.end} onChange={e => setRange({ ...range, end: e.target.value })} />}</DsField><p className="rounded-ds-sm bg-ds-sky p-3"><span className="ds-caption block">W2 driver earnings</span><strong className="portal-money">{usd(totals.w2)}</strong></p><p className="rounded-ds-sm bg-ds-sky p-3"><span className="ds-caption block">W9 contractor earnings</span><strong className="portal-money">{usd(totals.w9)}</strong></p><p className="rounded-ds-sm bg-ds-sand p-3"><span className="ds-caption block">Referral compensation</span><strong className="portal-money">{usd(totals.referral)}</strong></p></div>
      <p className="ds-caption">Driver payouts use recorded leg payouts and remain separate from provider referral compensation. Payment details open the authoritative driver balance or settlement row; nothing is counted twice.</p>
      {range.end < range.start ? <p role="alert" className="ds-support text-ds-error">End date must follow start date.</p> : q.isLoading ? <p role="status" className="ds-support">Loading trip earnings…</p> : q.isError ? <p role="alert" className="ds-support text-ds-error">Trip earnings are unavailable.</p> : <RecordTable<TripEarningRow> tableId="trip-earnings" rows={rows} rowKey={r => r.id} empty="No recorded trip earnings in this date range." columns={[
        { id: 'payee', label: 'Payee', width: 250, minWidth: 210, wrap: true, render: r => <div><span className="block font-semibold">{r.payee}</span><span className="ds-caption">{kindLabel[r.kind]}</span>{r.driverId && <DsButton size="sm" variant="ghost" className="mt-1" onClick={() => setDrilldown({ id: r.driverId!, name: r.payee })}>Driver balance & actions</DsButton>}</div> },
        { id: 'trip', label: 'Trip leg', width: 290, minWidth: 240, wrap: true, render: r => <div><DsButton size="sm" variant="ghost" onClick={() => openTrip({ kind: 'trip', id: r.tripId } as never)}>{r.reference}</DsButton><span className="block">{r.legLabel} · {r.legDate}</span><span className="ds-caption">Completed: {completed(r.completedAt)}</span></div> },
        { id: 'earnings', label: 'Earnings', width: 150, minWidth: 130, render: r => <span className="portal-money font-semibold">{usd(r.amountCents)}</span> },
        { id: 'status', label: 'Payment status', width: 220, minWidth: 190, wrap: true, render: r => r.kind === 'referral' ? <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">{r.paymentStatus}</Link> : <span>{r.paymentStatus}</span> },
      ]} />}
    </div></section>
    {drilldown && <section className="space-y-3" aria-label={`Driver drilldown ${drilldown.name}`}><div className="flex items-center justify-between gap-3"><h2 className="ds-subheading text-ds-primary">{drilldown.name} · authoritative balance and payment actions</h2><DsButton size="sm" variant="ghost" onClick={() => setDrilldown(null)}>Close drilldown</DsButton></div><DriverEarningsPanel key={drilldown.id} initialDriverId={drilldown.id} /></section>}
    <details className="portal-business-section"><summary className="portal-business-heading ds-label cursor-pointer uppercase">Earnings records & exports</summary><div className="portal-business-body"><EarningsLedger /></div></details>
  </div>;
}
