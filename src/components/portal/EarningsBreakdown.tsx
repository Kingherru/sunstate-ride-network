import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { listEarningsLegs } from '@/lib/earnings-breakdown.functions';
import { earningsTotals, groupEarnings, legLabel, periodRange, NOT_RECORDED, type EarningsLeg, type GroupBy, type Period } from '@/lib/earnings-breakdown';
import { settlementDate } from '@/lib/network-settlement-rules';
import { SplitView, SplitHead, SplitFacts, SplitGroup, downloadCsv, BOARD_PAGE_SIZE } from './SplitView';
import { usePortalQuery, usePortalPreview } from './preview-data';
import { useRequestDetails } from './request-detail-context';

export const earningsUsd = (c: number | null) => c == null ? NOT_RECORDED : `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;
const etToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const shortDay = (d: string) => settlementDate(`${d}T12:00:00Z`, 'UTC');

/** Leg records for one trip or period; shared by the breakdown and the settlement detail. */
export function EarningsLegTable({ legs, onTrip }: { legs: EarningsLeg[]; onTrip?: (leg: EarningsLeg) => void }) {
  return <div className="overflow-x-auto"><table className="psv-trips" data-testid="earnings-legs"><thead><tr>{['Trip', 'Date', 'Leg', 'Driver', 'Vehicle', 'Provider', 'Patient', 'Receivable', 'Driver pay', 'Status'].map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{legs.map(l => <tr key={l.id}><td>{onTrip && l.side !== 'receivable' ? <button type="button" className="psv-link" onClick={() => onTrip(l)}>{l.reference}</button> : l.reference}</td><td>{shortDay(l.date)}</td><td>{legLabel(l)}</td><td>{l.driver}{l.driverType ? ` · ${l.driverType}` : ''}</td><td>{l.vehicle}</td><td>{l.provider}</td><td>{l.patient}</td>
      <td className="portal-money">{l.side === 'payable' && l.receivableCents == null ? `${NOT_RECORDED} · payable ${earningsUsd(l.payableCents)}` : earningsUsd(l.receivableCents)}</td><td className="portal-money">{earningsUsd(l.driverPayCents)}</td><td>{l.status}{l.tripProgress === 'Partially canceled' ? ' · trip partially canceled' : ''}</td></tr>)}</tbody></table></div>;
}

/** Daily, weekly or monthly leg records grouped by driver, vehicle, provider or patient. Payables are listed apart and never added to income. */
export function EarningsBreakdown({ onBack }: { onBack?: () => void }) {
  const [period, setPeriod] = useState<Period>('weekly'), [by, setBy] = useState<GroupBy>('driver'), [anchor, setAnchor] = useState(''), [page, setPage] = useState(0);
  useEffect(() => { setAnchor(etToday()); }, []);
  const preview = usePortalPreview(), list = useServerFn(listEarningsLegs), openTrip = useRequestDetails();
  const range = anchor ? periodRange(anchor, period) : null;
  const q = usePortalQuery<EarningsLeg[]>({ queryKey: ['earnings-legs', range?.start, range?.end], queryFn: () => list({ data: range! }), enabled: !!range });
  const legs = q.data ?? [], groups = groupEarnings(legs, by), all = earningsTotals(legs);
  const pages = Math.max(1, Math.ceil(groups.length / BOARD_PAGE_SIZE)), at = Math.min(page, pages - 1), shown = groups.slice(at * BOARD_PAGE_SIZE, (at + 1) * BOARD_PAGE_SIZE);
  const csv = () => { if (preview.active) { toast('Preview only — no file was created or downloaded.'); return; } downloadCsv(`earnings-breakdown-${range?.start}-${range?.end}`, [['Group', 'Trip', 'Date', 'Leg', 'Driver', 'Driver type', 'Vehicle', 'Provider', 'Patient', 'Receivable (USD)', 'Payable (USD, not income)', 'Driver pay (USD)', 'Leg status', 'Trip progress'], ...groups.flatMap(g => g.legs.map(l => [g.label, l.reference, l.date, legLabel(l), l.driver, l.driverType, l.vehicle, l.provider, l.patient, l.receivableCents == null ? '' : (l.receivableCents / 100).toFixed(2), l.payableCents == null ? '' : (l.payableCents / 100).toFixed(2), l.driverPayCents == null ? '' : (l.driverPayCents / 100).toFixed(2), l.status, l.tripProgress]))]); };
  return <div data-testid="earnings-breakdown">
    <div className="psv-tools" role="toolbar" aria-label="Breakdown period">
      {(['daily', 'weekly', 'monthly'] as Period[]).map(v => <button key={v} type="button" aria-pressed={period === v} className={`psv-btn psv-small ${period === v ? 'psv-btn-primary' : ''}`} onClick={() => { setPeriod(v); setPage(0); }}>{v[0]!.toUpperCase() + v.slice(1)}</button>)}
      <input type="date" aria-label="Period date" value={anchor} onChange={e => { if (e.target.value) { setAnchor(e.target.value); setPage(0); } }} />
      <small>{range ? `${shortDay(range.start)} to ${shortDay(range.end)}` : ''}</small><span className="psv-grow" />
      <button type="button" className="psv-btn psv-small" onClick={() => onBack?.()}>‹ Back to overview</button><button type="button" className="psv-btn psv-small" disabled={!legs.length} onClick={csv}>Download CSV</button>
    </div>
    <div className="psv-earn-body space-y-3">
    <div className="psv-groupby" role="group" aria-label="Group by">Group by {(['driver', 'vehicle', 'provider', 'patient'] as GroupBy[]).map(v => <button key={v} type="button" aria-pressed={by === v} className={`psv-btn psv-small ${by === v ? 'psv-btn-primary' : ''}`} onClick={() => { setBy(v); setPage(0); }}>{v[0]!.toUpperCase() + v.slice(1)}</button>)}</div>
    <div className="psv-strip" role="status"><div>{all.count} leg records{all.receivableMissing ? ` · ${all.receivableMissing} without a recorded receivable` : ''}<small>Payables are listed apart and are not income. The CSV includes the full period.</small></div><div>Receivable <strong className="portal-money">{earningsUsd(all.receivableCents)}</strong></div><div>Driver pay <strong className="portal-money">{earningsUsd(all.driverPayCents)}</strong></div><div>Payable <strong className="portal-money">{earningsUsd(all.payableCents)}</strong></div></div>
    {q.isLoading ? <p role="status" className="ds-support">Loading leg records…</p> : q.isError ? <p role="alert" className="ds-support text-ds-error">Earnings breakdown is unavailable right now.</p> :
      <SplitView<(typeof groups)[number]> label="Earnings breakdown" rows={shown} rowKey={g => g.key} empty="No leg records in this period."
        item={g => ({ title: g.label, sub: `${g.legs.length} leg${g.legs.length === 1 ? '' : 's'} · Receivable ${earningsUsd(g.receivableCents)}`, sub2: `Driver pay ${earningsUsd(g.driverPayCents)}` })}
        listFooter={<footer className="psv-foot" role="status">{at * BOARD_PAGE_SIZE + 1}–{at * BOARD_PAGE_SIZE + shown.length} of {groups.length}<span className="psv-grow" />{at > 0 && <button type="button" className="psv-btn psv-small" onClick={() => setPage(at - 1)}>‹ Previous</button>}{at + 1 < pages && <button type="button" className="psv-btn psv-small" onClick={() => setPage(at + 1)}>Next ›</button>}</footer>}
        detail={g => <><SplitHead eyebrow={`Grouped by ${by}`} title={g.label} sub={`${g.legs.length} matching leg record${g.legs.length === 1 ? '' : 's'}`} />
          <SplitGroup title="Totals for this group"><SplitFacts items={[['Receivables', earningsUsd(g.receivableCents)], ['Driver pay', earningsUsd(g.driverPayCents)], ['Payables · not income', earningsUsd(g.payableCents)], ['Without a recorded receivable', g.receivableMissing]]} /></SplitGroup>
          <SplitGroup title="Leg records"><EarningsLegTable legs={g.legs} onTrip={l => openTrip({ kind: 'trip', id: l.tripId } as never)} /></SplitGroup></>} />}
    <p className="ds-caption">A receivable is shown per leg only when it is recorded for that leg: an accepted referral amount, or the trip total when the trip has one active leg. Multi-leg trip totals are not split or repeated across legs.</p>
  </div></div>;
}

/** Legs, driver, vehicle and driver pay for the trip behind a settlement, as far as the signed-in provider may read them. */
export function SettlementTripLegs({ tripRef }: { tripRef: string | null }) {
  const list = useServerFn(listEarningsLegs);
  const q = usePortalQuery<EarningsLeg[]>({ queryKey: ['earnings-legs', 'trip', tripRef], queryFn: () => list({ data: { tripRef: tripRef! } }), enabled: !!tripRef });
  const legs = q.data ?? [];
  return <section aria-label="Trip legs" className="rounded-ds border border-ds-border bg-ds-surface p-3 ds-caption space-y-2"><p className="ds-label uppercase">Trip {tripRef ?? NOT_RECORDED} · legs, driver, vehicle and driver pay</p>
    {q.isLoading ? <p role="status">Loading leg records…</p> : q.isError ? <p role="alert">Leg records are unavailable right now.</p> : legs.length ? <><EarningsLegTable legs={legs} /><p className="text-ds-on-subtle">Driver pay is a separate record from the settlement amount and is never part of it.</p></> : <p>No leg records for this trip are available to this account.</p>}</section>;
}
