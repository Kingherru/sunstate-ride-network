import { useState, useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsSelect } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from './SegTabs';
import { SplitView, SplitHead, SplitRoute, SplitFacts, SplitActions } from './SplitView';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals, networkReferralRows, tripTypeLabel, todaysReferredLegs, localDateKey, type NetworkReferralRow } from '@/lib/network-referrals';
import { listNetworkOffers, listNetworkActivity, type NetworkOffer, type NetworkActivity } from '@/lib/trip-network.functions';
import { OfferResponse, BusinessDirectoryLink } from './TripNetwork';
import { legAddressLine, legDirectionLabel } from './ReferralLegs';
import { legDateText, legTimeText } from '@/lib/leg-columns';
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
export function ReferralTable({ mode, limit, onOpen, selectedId }: { mode: Direction | 'completed_received' | 'completed_sent'; limit?: number; onOpen: (r: ReferralOpen) => void; selectedId?: string | null }) {
  const ws = useWorkspaceId(), clock = useLegClock();
  const lo = useServerFn(listNetworkOffers), la = useServerFn(listNetworkActivity), ll = useServerFn(listReferredLegs);
  const offers = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => lo() });
  const acts = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => la() });
  const completedMode = mode.startsWith('completed');
  const direction: Direction = mode === 'completed_received' ? 'received' : mode === 'completed_sent' ? 'sent' : mode as Direction;
  const legs = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => ll({ data: { workspaceId: ws! } }), enabled: !!ws && completedMode });
  const [filter, setFilterState] = useState('all');
  // A referral is marked read only after the provider picks it (or opened it from Overview), never because it is listed first.
  const [touched, setTouched] = useState<string | null>(null);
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
  const initial = selectedId ? shown.find(r => r.offer.id === selectedId)?.key ?? null : null;
  useEffect(() => { if (initial) setTouched(t => t ?? initial); }, [initial]);
  const open = (r: NetworkReferralRow) => onOpen({ offer: r.offer, source: r.direction === 'sent' });
  const legsFor = (r: NetworkReferralRow) => r.offer.referral_legs ?? [];
  const counterpart = (r: NetworkReferralRow) => { const sent = r.direction === 'sent'; return { name: sent ? r.activity?.receiver_business ?? r.offer.receiver_business : r.offer.sender_mfn_id ?? r.offer.source_mfn_id, mfn: sent ? r.activity?.receiver_mfn_id ?? r.offer.receiver_mfn_id : r.offer.sender_mfn_id ?? r.offer.source_mfn_id }; };
  if (offers.isLoading || acts.isLoading || (completedMode && !!ws && legs.isLoading)) return <p role="status" className="ds-support">Loading referrals…</p>;
  if (offers.error && acts.error) return <p role="alert" className="ds-support text-ds-error">Referrals couldn't load.</p>;
  if (!rows.length) return <p className="ds-support">{completedMode ? `No completed referrals ${direction} yet.` : `No referrals ${mode} yet.`}</p>;
  const completedRow = completedMode;
  const item = (r: NetworkReferralRow) => { const c = counterpart(r), ls = legsFor(r), l = ls[0]; return {
    title: c.name || 'Provider unavailable', pill: <StatusPill status={r.status} />,
    sub: `${legDateText(l?.date ?? r.offer.pickup_date)} · ${legTimeText(l?.pickupTime ?? r.offer.pickup_time, clock)} · ${ls.length ? ls.map(x => `Leg ${x.number} of ${x.legCount}`).join(', ') : tripTypeLabel(r.offer.trip_type)}`,
    sub2: `${r.offer.pickup_area} → ${r.offer.destination_area} · ${money(r.offer.amount_cents)}`,
  }; };
  const detail = (r: NetworkReferralRow) => { const c = counterpart(r), ls = legsFor(r), o = r.offer, sent = r.direction === 'sent'; return <>
    <SplitHead eyebrow={<><span className="font-mono">{o.source_mfn_id || o.mfn_id}</span> / {ls.length ? ls.map(legDirectionLabel).join('; ') : 'Selected-leg detail not recorded'}</>} pill={<StatusPill status={r.status} />} title={c.name || 'Provider unavailable'}
      sub={<>{legDateText(ls[0]?.date ?? o.pickup_date)} · {legTimeText(ls[0]?.pickupTime ?? o.pickup_time, clock)} · {tripTypeLabel(o.trip_type)} · {tripTypeLabel(o.transport_type ?? o.service_type)}{c.mfn && <> · <span className="font-mono">{c.mfn}</span> <BusinessDirectoryLink name="Directory" mfn={c.mfn} /></>}</>} />
    {ls.length ? ls.map(l => <SplitRoute key={l.id} title={legDirectionLabel(l)} stops={[
      { label: <>Pickup · {legDateText(l.date)} · {legTimeText(l.pickupTime, clock)}</>, value: legAddressLine(l.pickup) },
      { label: <>Drop-off · Appointment at {legTimeText(l.appointmentTime, clock)} · Estimated drop-off {legTimeText(l.estimatedDropoffTime, clock)}</>, value: legAddressLine(l.dropoff) },
    ]} note={<>{l.estimatedMiles == null ? 'Leg mileage not recorded' : `Leg mileage ${l.estimatedMiles} mi`}{!(l.pickup?.street && l.dropoff?.street) && ' · Street addresses are shared after acceptance.'}</>} />)
      : <SplitRoute stops={[{ label: <>Pickup · {legDateText(o.pickup_date)} · {legTimeText(o.pickup_time, clock)}</>, value: o.pickup_area }, { label: 'Drop-off', value: o.destination_area }]} note="Selected-leg detail not recorded." />}
    <SplitFacts offers items={[['Current offer', <span className="portal-money">{money(o.amount_cents)}</span>], ['Original offer', <span className="portal-money">{money(o.original_offer_cents ?? o.amount_cents)}</span>], ['Trip mileage', o.estimated_miles == null ? 'Not recorded' : `${o.estimated_miles} mi`]]} />
    {limit ? <SplitActions><DsButton size="sm" aria-label={label(r)} onClick={() => open(r)}>Open referral</DsButton></SplitActions>
      : <OfferResponse inline key={`${r.key}:${completedRow}`} offer={o} source={sent} onClose={() => undefined} backLabel="" markRead={touched === r.key} />}
  </>; };
  const label = (r: NetworkReferralRow) => `Open referral ${r.offer.source_mfn_id || r.offer.mfn_id}`;
  const split = <SplitView<NetworkReferralRow> label={`Referrals ${mode.replace('_', ' ')}`} rows={shown} rowKey={r => r.key} item={item} detail={detail} empty={`No referrals ${mode.replace('_', ' ')} match this status.`} initialKey={initial} onSelect={r => setTouched(r.key)} />;
  if (limit) return split;
  return <div className="min-w-0 space-y-3">
    <DsField label={direction === 'sent' ? 'Referral status' : 'Offer status'}>{p => <DsSelect {...p} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{[...new Set(rows.map(r => r.status))].map(s => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</DsSelect>}</DsField>
    {split}
  </div>;
}

/** One top-level referral tab: its own records and its Completed section, each with the selected referral's details beside the list. */
export function ReferralDirectionTab({ direction, detail, onOpen, onBack, backLabel }: { direction: Direction; detail: ReferralOpen | null; onOpen: (r: ReferralOpen) => void; onBack: () => void; backLabel: string }) {
  void onBack; void backLabel;
  const title = direction === 'sent' ? 'Sent' : 'Received';
  return <div className="min-w-0 space-y-5">
    <section className="portal-business-section min-w-0"><h2 className="portal-business-heading ds-label uppercase">Referrals {title}</h2><div className="portal-business-body min-w-0"><ReferralTable mode={direction} onOpen={onOpen} selectedId={detail?.offer.id} /></div></section>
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
