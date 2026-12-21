import { useState, useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsSelect } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from './SegTabs';
import { RecordTable, type RecordColumn } from './RecordTable';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals, networkReferralRows, tripTypeLabel, todaysReferredLegs, localDateKey, type NetworkReferralRow } from '@/lib/network-referrals';
import { listNetworkOffers, listNetworkActivity, type NetworkOffer, type NetworkActivity } from '@/lib/trip-network.functions';
import { OfferResponse, BusinessDirectoryLink } from './TripNetwork';
import { referralLegRows, referralRowView, type ReferralLegRow } from './referral-columns';
import { legAddressLine, legDirectionLabel } from './ReferralLegs';
import { legColumns, legDateText, legTimeText, LEG_ACCESS_COLUMN_IDS } from '@/lib/leg-columns';
import { useLegClock } from './use-leg-clock';
import { getAccountConnections, manageConnectionInvitation } from '@/lib/account-connections.functions';

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export function useWorkspaceId(): string | undefined { const preview = usePortalPreview(); const { access } = useRouteContext({ strict: false }) as any; return preview.active ? 'preview-ws' : access?.primary?.id; }

/** Referrals whose every referred leg is completed, each listed once, newest first. */
export function CompletedReferrals() {
  const preview = usePortalPreview(), ws = useWorkspaceId(), open = useRequestDetails();
  const fn = useServerFn(listReferredLegs);
  const q = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => fn({ data: { workspaceId: ws! } }), enabled: !!ws });
  if (preview.active) return <p className="ds-support">Preview: completed referrals appear here once every referred leg is completed.</p>;
  const rows = ws ? completedReferrals(q.data ?? [], ws) : [];
  if (q.isLoading) return <p role="status" className="ds-support">Loading completed referrals…</p>;
  if (!rows.length) return <p className="ds-support">No completed referrals yet.</p>;
  return <ul className="max-h-[70vh] overflow-y-auto divide-y divide-ds-border">{rows.map(r => <li key={r.distributionId}><button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 text-left hover:bg-ds-sky focus-visible:bg-ds-sky" onClick={() => open({ kind: 'trip', id: r.tripId, context: 'referral' } as any)}>
    <span className="min-w-0"><span className="ds-label block">{r.direction === 'sent' ? 'Sent' : 'Received'} · {r.legs} leg{r.legs > 1 ? 's' : ''}</span><span className="ds-caption block">Completed {when(r.completedAt)}</span></span>
    <span className="portal-money self-center">{r.amountCents != null ? money(r.amountCents) : '—'}</span></button></li>)}</ul>;
}

/** Business connections split into Incoming, Outgoing and Recently Connected (accepted, newest first). */
export function NetworkConnections() {
  const preview = usePortalPreview(), ws = useWorkspaceId();
  const [view, setView] = useState<'incoming' | 'outgoing' | 'recent'>('incoming');
  const get = useServerFn(getAccountConnections), act = useServerFn(manageConnectionInvitation);
  const q = usePortalQuery({ queryKey: ['account-connections', ws], queryFn: () => get({ data: { workspaceId: ws! } }), enabled: !!ws });
  const [busy, setBusy] = useState(false);
  const names = q.data?.names ?? [], name = (id: string | null | undefined) => names.find(n => n.id === id)?.display_name ?? 'Business';
  const incoming = q.data?.incoming ?? [], sent = q.data?.sent ?? [];
  const recent = (q.data?.connections ?? []).filter((c: any) => c.active).sort((a: any, b: any) => String(b.accepted_at ?? b.created_at).localeCompare(String(a.accepted_at ?? a.created_at)));
  const respond = async (id: string, action: 'accept' | 'decline') => {
    if (!ws || !window.confirm(`${action === 'accept' ? 'Accept' : 'Decline'} this business connection? No workspace membership or trip access is granted.`)) return;
    setBusy(true); try { await act({ data: { workspaceId: ws, action, invitationId: id, confirmed: true } as any }); await q.refetch(); toast.success('Connections updated.'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update connections'); } finally { setBusy(false); }
  };
  return <div className="space-y-3">
    <SegTabs label="Connections" value={view} onChange={v => setView(v as typeof view)} options={[{ value: 'incoming', label: `Incoming (${incoming.length})` }, { value: 'outgoing', label: `Outgoing (${sent.length})` }, { value: 'recent', label: `Recently Connected (${recent.length})` }]} />
    {preview.active ? <p className="ds-support">Preview: demo connections are not loaded. Nothing can be accepted or sent.</p> : q.isLoading ? <p role="status" className="ds-support">Loading connections…</p> : <ul className="max-h-[70vh] overflow-y-auto divide-y divide-ds-border">
      {view === 'incoming' && (incoming.length ? incoming.map((i: any) => <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"><span className="min-w-0"><span className="ds-label block truncate">{name(i.inviter_workspace_id)}</span><span className="ds-caption">{i.mfn_id} · {when(i.created_at)}</span></span>{i.status === 'pending' ? <span className="flex gap-2"><DsButton size="sm" disabled={busy} onClick={() => respond(i.id, 'accept')}>Accept</DsButton><DsButton size="sm" variant="ghost" disabled={busy} onClick={() => respond(i.id, 'decline')}>Decline</DsButton></span> : <StatusPill status={i.status} />}</li>) : <li className="ds-support py-3">No incoming requests.</li>)}
      {view === 'outgoing' && (sent.length ? sent.map((i: any) => <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"><span className="min-w-0"><span className="ds-label block truncate">{i.recipient_workspace_id ? name(i.recipient_workspace_id) : i.intended_type}</span><span className="ds-caption">{i.mfn_id} · sent {when(i.created_at)}</span></span><StatusPill status={i.status} /></li>) : <li className="ds-support py-3">No outgoing requests.</li>)}
      {view === 'recent' && (recent.length ? recent.map((c: any) => <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"><span className="ds-label min-w-0 truncate">{name(c.workspace_a === ws ? c.workspace_b : c.workspace_a)}</span><span className="ds-caption">Connected {when(c.accepted_at ?? c.created_at)}</span></li>) : <li className="ds-support py-3">No connections yet.</li>)}
    </ul>}
  </div>;
}

type Direction = 'received' | 'sent';
export type ReferralOpen = { offer: NetworkOffer; source: boolean };
/** Referral worksheet for one direction; `onOpen` replaces the tab content with the shared details. */
export function ReferralTable({ mode, limit, onOpen }: { mode: Direction | 'completed_received' | 'completed_sent'; limit?: number; onOpen: (r: ReferralOpen) => void }) {
  const ws = useWorkspaceId(), clock = useLegClock();
  const lo = useServerFn(listNetworkOffers), la = useServerFn(listNetworkActivity), ll = useServerFn(listReferredLegs);
  const offers = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => lo() });
  const acts = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => la() });
  const completedMode = mode.startsWith('completed');
  const direction: Direction = mode === 'completed_received' ? 'received' : mode === 'completed_sent' ? 'sent' : mode as Direction;
  const legs = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => ll({ data: { workspaceId: ws! } }), enabled: !!ws && completedMode });
  const [filter, setFilterState] = useState('all');
  const filterKey = `network-referral-filter:${mode}`;
  useEffect(() => { try { setFilterState(sessionStorage.getItem(filterKey) || 'all'); } catch { /* optional preference */ } }, [filterKey]);
  const setFilter = (v: string) => { setFilterState(v); try { sessionStorage.setItem(filterKey, v); } catch { /* optional preference */ } };
  const all = networkReferralRows((offers.data ?? []) as NetworkOffer[], (acts.data ?? []) as NetworkActivity[]);
  const done = completedMode && ws ? completedReferrals(legs.data ?? [], ws).filter(c => c.direction === direction) : [];
  const rows = completedMode
    ? done.flatMap(c => { const matches = all.filter(x => (x.direction === 'sent' ? x.activity?.id : x.offer.distribution_id) === c.distributionId && x.direction === c.direction); const r = matches.find(x => x.offer.status === 'accepted') ?? matches[0]; return r ? [{ ...r, status: 'completed', key: `done:${c.direction}:${c.distributionId}` }] : []; })
    : all.filter(r => r.direction === direction);
  const filtered = rows.filter(r => filter === 'all' || r.status === filter);
  const shown = limit ? filtered.slice(0, limit) : filtered;
  const open = (r: NetworkReferralRow) => onOpen({ offer: r.offer, source: r.direction === 'sent' });
  const legsFor = (r: NetworkReferralRow) => r.offer.referral_legs ?? [];
  const counterpart = (r: NetworkReferralRow) => { const sent = r.direction === 'sent'; return { name: sent ? r.activity?.receiver_business ?? r.offer.receiver_business : r.offer.sender_mfn_id ?? r.offer.source_mfn_id, mfn: sent ? r.activity?.receiver_mfn_id ?? r.offer.receiver_mfn_id : r.offer.sender_mfn_id ?? r.offer.source_mfn_id }; };
  if (offers.isLoading || acts.isLoading || (completedMode && !!ws && legs.isLoading)) return <p role="status" className="ds-support">Loading referrals…</p>;
  if (offers.error && acts.error) return <p role="alert" className="ds-support text-ds-error">Referrals couldn't load.</p>;
  if (!rows.length) return <p className="ds-support">{completedMode ? `No completed referrals ${direction} yet.` : `No referrals ${mode} yet.`}</p>;
  const provider: RecordColumn<NetworkReferralRow> = { id: 'provider', label: direction === 'sent' ? 'Receiving provider' : 'Sending provider', width: 150, minWidth: 125, wrap: true, sortValue: r => counterpart(r).name, render: r => { const c = counterpart(r); return <div><span className="block font-semibold">{c.name || 'Provider unavailable'}</span><span className="ds-caption block font-mono">{c.mfn || 'Provider ID unavailable'}</span>{c.mfn && <BusinessDirectoryLink name="Directory" mfn={c.mfn} />}</div>; } };
  const legSummary: RecordColumn<NetworkReferralRow> = { id: 'legs', label: 'Offered legs', width: 230, minWidth: 170, wrap: true, sortValue: r => { const l = legsFor(r)[0]; return l ? `${l.date} ${l.pickupTime ?? ''}` : `${r.offer.pickup_date} ${r.offer.pickup_time}`; }, render: r => { const ls = legsFor(r); return ls.length ? <div className="space-y-1">{ls.map(l => <div key={l.id}><span className="ds-label block">{legDirectionLabel(l)}</span><span className="block">{legAddressLine(l.pickup)} → {legAddressLine(l.dropoff)}</span><span className="ds-caption block">{legDateText(l.date)} · {legTimeText(l.pickupTime, clock)}</span></div>)}</div> : <span>{r.offer.pickup_area} → {r.offer.destination_area} · {legDateText(r.offer.pickup_date)} {legTimeText(r.offer.pickup_time, clock)} · selected-leg detail not recorded</span>; } };
  const quote: RecordColumn<NetworkReferralRow> = { id: 'quote', label: 'Quote / Original Offer', width: 115, minWidth: 100, wrap: true, sortValue: r => r.offer.amount_cents, render: r => <div><span className="portal-money block font-semibold">{money(r.offer.amount_cents)}</span>{r.offer.original_offer_cents != null && <span className="ds-caption block">Original {money(r.offer.original_offer_cents)}</span>}</div> };
  const status: RecordColumn<NetworkReferralRow> = { id: 'status', label: 'Status', width: 95, minWidth: 80, wrap: true, sortValue: r => r.status, render: r => <span className="ds-caption font-semibold">{r.status.replaceAll('_', ' ')}</span> };
  const openColumn: RecordColumn<NetworkReferralRow> = { id: 'open', label: 'Open', width: 70, minWidth: 65, render: r => <DsButton size="sm" variant="ghost" onClick={() => open(r)}>Open</DsButton> };
  const label = (r: NetworkReferralRow) => `Open referral ${r.offer.source_mfn_id || r.offer.mfn_id}`;
  const mobile = <ul className="divide-y divide-ds-border">{shown.map(r => <li key={r.key} className="grid min-w-0 gap-2 py-3">{[provider, legSummary, quote, status].map(c => <div key={c.id} className="min-w-0"><span className="ds-label block text-ds-primary">{c.label}</span><div className="ds-body min-w-0" data-text-wrap>{c.render(r)}</div></div>)}<DsButton size="sm" variant="secondary" aria-label={label(r)} onClick={() => open(r)}>Open</DsButton></li>)}</ul>;
  if (limit) return <RecordTable<NetworkReferralRow> tableId={`network-referrals-${mode}-recent`} rows={shown} rowKey={r => r.key} onRowClick={open} rowLabel={label} empty={`No referrals ${mode}.`} mobile={mobile} columns={[provider, legSummary, quote, status, openColumn]} />;
  // One worksheet row per original trip leg; the referral's own fields repeat on each of its legs.
  const of = (column: RecordColumn<NetworkReferralRow>): RecordColumn<ReferralLegRow> => ({ ...column, render: x => column.render(x.referral), sortValue: column.sortValue ? x => column.sortValue!(x.referral) : undefined });
  const legRows = referralLegRows(shown);
  const types: RecordColumn<ReferralLegRow>[] = [
    { id: 'miles', label: 'Mileage', hideable: true, width: 90, minWidth: 80, sortValue: x => x.leg?.estimatedMiles ?? x.referral.offer.estimated_miles, render: x => x.leg ? x.leg.estimatedMiles == null ? 'Not recorded' : `${x.leg.estimatedMiles} mi` : x.referral.offer.estimated_miles == null ? 'Not recorded' : `${x.referral.offer.estimated_miles} mi (referral)` },
    { id: 'trip_type', label: 'Trip type', hideable: true, width: 105, minWidth: 90, sortValue: x => x.referral.offer.trip_type, render: x => tripTypeLabel(x.referral.offer.trip_type) },
    { id: 'transport_type', label: 'Transportation type', hideable: true, width: 125, minWidth: 100, sortValue: x => x.referral.offer.transport_type ?? x.referral.offer.service_type, render: x => tripTypeLabel(x.referral.offer.transport_type ?? x.referral.offer.service_type) },
  ];
  return <div className="min-w-0 space-y-3">
    <DsField label={direction === 'sent' ? 'Referral status' : 'Offer status'}>{p => <DsSelect {...p} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{[...new Set(rows.map(r => r.status))].map(s => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</DsSelect>}</DsField>
    <RecordTable<ReferralLegRow> tableId={`network-referral-legs-${mode}`} rows={legRows} rowKey={x => x.key} onRowClick={x => open(x.referral)} rowLabel={x => label(x.referral)} empty={`No referrals ${mode}.`} mobile={mobile} reorderable initialHidden={LEG_ACCESS_COLUMN_IDS} columns={[of(provider), ...legColumns<ReferralLegRow>(referralRowView, { clock, access: true }), ...types, of(quote), of(status), of(openColumn)]} />
  </div>;
}

/** One top-level referral tab: its own records with its own Completed section, or the shared details with Back. */
export function ReferralDirectionTab({ direction, detail, onOpen, onBack, backLabel }: { direction: Direction; detail: ReferralOpen | null; onOpen: (r: ReferralOpen) => void; onBack: () => void; backLabel: string }) {
  if (detail) return <OfferResponse inline offer={detail.offer} source={detail.source} onClose={onBack} backLabel={backLabel} />;
  const title = direction === 'sent' ? 'Sent' : 'Received';
  return <div className="min-w-0 space-y-5">
    <section className="portal-business-section min-w-0"><h2 className="portal-business-heading ds-label uppercase">Referrals {title}</h2><div className="portal-business-body min-w-0"><ReferralTable mode={direction} onOpen={onOpen} /></div></section>
    <section className="portal-business-section min-w-0"><h2 className="portal-business-heading ds-label uppercase">Completed Referrals {title}</h2><div className="portal-business-body min-w-0"><ReferralTable mode={`completed_${direction}`} onOpen={onOpen} /></div></section>
  </div>;
}

/** Today's referred legs, sent or received, from the authorized leg reader. */
export function TodaysReferredLegs() {
  const preview = usePortalPreview(), ws = useWorkspaceId(), fn = useServerFn(listReferredLegs), openDetails = useRequestDetails();
  const q = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => fn({ data: { workspaceId: ws! } }), enabled: !!ws });
  if (preview.active) return <p className="ds-support">Preview: today's referred legs appear here.</p>;
  const rows = todaysReferredLegs(q.data ?? [], localDateKey());
  if (q.isLoading) return <p role="status" className="ds-support">Loading…</p>;
  if (!rows.length) return <p className="ds-support">No referred legs today.</p>;
  return <ul className="divide-y divide-ds-border">{rows.map(l => <li key={l.id}><button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 text-left hover:bg-ds-sky focus-visible:bg-ds-sky" onClick={() => openDetails({ kind: 'trip', id: l.trip_id } as any)}>
    <span className="min-w-0 truncate">{l.start_time?.slice(0, 5) ?? '—'} · {l.leg_key === 'outbound' ? 'Outbound' : l.leg_key === 'return' ? 'Return' : 'Leg'} · {l.performing_workspace_id === ws && l.workspace_id !== ws ? 'Received' : 'Sent'}</span>
    <StatusPill status={l.status} /></button></li>)}</ul>;
}
