import { useState, useEffect } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsSelect } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from './SegTabs';
import { RecordTable } from './RecordTable';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals, networkReferralRows, tripTypeLabel, todaysReferredLegs, localDateKey, type NetworkReferralRow } from '@/lib/network-referrals';
import { listNetworkOffers, listNetworkActivity, type NetworkOffer, type NetworkActivity } from '@/lib/trip-network.functions';
import { OfferResponse, BusinessDirectoryLink } from './TripNetwork';
import { legAddressLine, shortTime } from './ReferralLegs';
import { getAccountConnections, manageConnectionInvitation } from '@/lib/account-connections.functions';

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function useWorkspaceId(): string | undefined { const preview = usePortalPreview(); const { access } = useRouteContext({ strict: false }) as any; return preview.active ? 'preview-ws' : access?.primary?.id; }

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

/** Route-focused referral worksheets; completed history stays in the matching Received or Sent panel. */
export function ReferralTable({ mode, limit }: { mode: 'received' | 'sent' | 'completed' | 'completed_received' | 'completed_sent'; limit?: number }) {
  const ws = useWorkspaceId();
  const lo = useServerFn(listNetworkOffers), la = useServerFn(listNetworkActivity), ll = useServerFn(listReferredLegs);
  const offers = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => lo() });
  const acts = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => la() });
  const completedMode = mode.startsWith('completed');
  const direction = mode === 'completed_received' ? 'received' : mode === 'completed_sent' ? 'sent' : mode;
  const legs = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => ll({ data: { workspaceId: ws! } }), enabled: !!ws && completedMode });
  const [filter, setFilterState] = useState('all');
  const filterKey = `network-referral-filter:${mode}`;
  useEffect(() => { try { setFilterState(sessionStorage.getItem(filterKey) || 'all'); } catch { /* optional preference */ } }, [filterKey]);
  const setFilter = (v: string) => { setFilterState(v); try { sessionStorage.setItem(filterKey, v); } catch { /* optional preference */ } };
  const [review, setReview] = useState<{ offer: NetworkOffer; source: boolean } | null>(null);
  const all = networkReferralRows((offers.data ?? []) as NetworkOffer[], (acts.data ?? []) as NetworkActivity[]);
  const done = completedMode && ws ? completedReferrals(legs.data ?? [], ws).filter(c => c.direction === direction) : [];
  const rows = completedMode
    ? done.flatMap(c => { const matches = all.filter(x => (x.direction === 'sent' ? x.activity?.id : x.offer.distribution_id) === c.distributionId && x.direction === c.direction); const r = matches.find(x => x.offer.status === 'accepted') ?? matches[0]; return r ? [{ ...r, status: 'completed', key: `done:${c.direction}:${c.distributionId}` }] : []; })
    : all.filter(r => r.direction === direction);
  const filtered = rows.filter(r => filter === 'all' || r.status === filter);
  const shown = limit ? filtered.slice(0, limit) : filtered;
  const open = (r: NetworkReferralRow) => setReview({ offer: r.offer, source: r.direction === 'sent' });
  const legsFor = (r: NetworkReferralRow) => r.offer.referral_legs ?? [];
  if (offers.isLoading || acts.isLoading || (completedMode && !!ws && legs.isLoading)) return <p role="status" className="ds-support">Loading referrals…</p>;
  if (offers.error && acts.error) return <p role="alert" className="ds-support text-ds-error">Referrals couldn't load.</p>;
  if (!rows.length) return <p className="ds-support">{completedMode ? `No completed referrals ${direction} yet.` : `No referrals ${mode} yet.`}</p>;
  return <div className="min-w-0 space-y-3">
    {!limit && <DsField label={direction === 'sent' ? 'Distribution status' : 'Offer status'}>{p => <DsSelect {...p} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{[...new Set(rows.map(r => r.status))].map(s => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</DsSelect>}</DsField>}
    <RecordTable<NetworkReferralRow> tableId={`network-referrals-${mode}${limit ? '-recent' : ''}`} rows={shown} rowKey={r => r.key} onRowClick={open} rowLabel={r => `Open referral ${r.offer.source_mfn_id || r.offer.mfn_id}`} empty={`No referrals ${mode}.`} columns={[
      { id: 'provider', label: direction === 'sent' ? 'Receiving provider' : 'Sending provider', width: 150, minWidth: 125, wrap: true, render: r => { const sent = r.direction === 'sent'; const name = sent ? r.activity?.receiver_business ?? r.offer.receiver_business : r.offer.sender_mfn_id ?? r.offer.source_mfn_id; const mfn = sent ? r.activity?.receiver_mfn_id ?? r.offer.receiver_mfn_id : r.offer.sender_mfn_id ?? r.offer.source_mfn_id; return <div><span className="block font-semibold">{name || 'Provider unavailable'}</span><span className="ds-caption block font-mono">{mfn || 'Provider ID unavailable'}</span>{mfn && <BusinessDirectoryLink name="Directory" mfn={mfn} />}</div>; } },
      { id: 'pickup', label: 'Pickup / address / time', width: 190, minWidth: 155, wrap: true, render: r => { const l = legsFor(r)[0]; return l ? <div><span className="ds-label block">Pick Up {l.number}</span><span className="block">{legAddressLine(l.pickup)}</span><span className="ds-caption block">{l.date} · {shortTime(l.pickupTime)}</span></div> : <span>{r.offer.pickup_area} · {r.offer.pickup_date} {shortTime(r.offer.pickup_time)}</span>; } },
      { id: 'appointment', label: 'Appointment', width: 90, minWidth: 80, wrap: true, render: r => shortTime(legsFor(r)[0]?.appointmentTime) },
      { id: 'dropoff', label: 'Drop-off / components', width: 180, minWidth: 145, wrap: true, render: r => { const l = legsFor(r)[0]; return l ? <div><span className="ds-label block">Drop Off {l.number}</span><span>{legAddressLine(l.dropoff)}</span><span className="ds-caption block">Est. {shortTime(l.estimatedDropoffTime)}</span></div> : <span>{r.offer.destination_area}</span>; } },
      { id: 'second', label: 'Second pickup', width: 165, minWidth: 135, wrap: true, render: r => { const l = legsFor(r)[1]; return l ? <div><span className="ds-label block">Pick Up {l.number}</span><span>{legAddressLine(l.pickup)}</span><span className="ds-caption block">{l.date} · {shortTime(l.pickupTime)}</span></div> : '—'; } },
      { id: 'trip', label: 'Trip / transportation type', width: 145, minWidth: 120, wrap: true, render: r => { const ls = legsFor(r); return <div><span className="block font-semibold">{tripTypeLabel(r.offer.trip_type)}</span><span className="ds-caption block">{tripTypeLabel(r.offer.transport_type ?? r.offer.service_type)}</span><span className="ds-caption block">{ls.length ? `Selected: ${ls.map(l => `Leg ${l.number}`).join(', ')}` : 'Legacy selected-leg detail unavailable'}</span></div>; } },
      { id: 'quote', label: 'Quote / Original Offer', width: 115, minWidth: 100, wrap: true, render: r => <div><span className="portal-money block font-semibold">{money(r.offer.amount_cents)}</span>{r.offer.original_offer_cents != null && <span className="ds-caption block">Original {money(r.offer.original_offer_cents)}</span>}</div> },
      { id: 'status', label: 'Status', width: 90, minWidth: 75, wrap: true, render: r => <span className="ds-caption font-semibold">{r.status.replaceAll('_', ' ')}</span> },
      { id: 'open', label: 'Open', width: 70, minWidth: 65, render: r => <DsButton size="sm" variant="ghost" onClick={() => open(r)}>Open</DsButton> },
    ]} />
    {review && <OfferResponse offer={review.offer} source={review.source} onClose={() => setReview(null)} />}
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
