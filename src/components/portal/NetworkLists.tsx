import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useServerFn } from '@tanstack/react-start';
import { useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsSelect } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from './SegTabs';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals, networkReferralRows, tripTypeLabel, todaysReferredLegs, localDateKey, type NetworkReferralRow } from '@/lib/network-referrals';
import { listNetworkOffers, listNetworkActivity, type NetworkOffer, type NetworkActivity } from '@/lib/trip-network.functions';
import { OfferResponse, BusinessDirectoryLink } from './TripNetwork';
import { getAccountConnections, manageConnectionInvitation } from '@/lib/account-connections.functions';

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function useWorkspaceId(): string | undefined { const preview = usePortalPreview(); const { access } = useRouteContext({ strict: false }) as any; return preview.active ? undefined : access?.primary?.id; }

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

/** Compact Received / Sent / Completed table: one row per referral, whole row opens detail; Provider is a separate Directory link. Passenger names stay protected by the existing readers. */
export function ReferralTable({ mode, onProvider, limit }: { mode: 'received' | 'sent' | 'completed'; onProvider?: (workspaceId: string) => void; limit?: number }) {
  const ws = useWorkspaceId(), openDetails = useRequestDetails();
  const lo = useServerFn(listNetworkOffers), la = useServerFn(listNetworkActivity), ll = useServerFn(listReferredLegs);
  const offers = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => lo() });
  const acts = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => la() });
  const legs = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => ll({ data: { workspaceId: ws! } }), enabled: !!ws && mode === 'completed' });
  const [filter, setFilterState] = useState('all');
  const filterKey = `network-referral-filter:${mode}`;
  useEffect(() => { try { setFilterState(sessionStorage.getItem(filterKey) || 'all'); } catch { /* optional preference */ } }, [filterKey]);
  const setFilter = (v: string) => { setFilterState(v); try { sessionStorage.setItem(filterKey, v); } catch { /* optional preference */ } };
  const {access} = useRouteContext({strict:false}) as any;
  const preview = usePortalPreview();
  const [review, setReview] = useState<NetworkOffer | null>(null);
  const all = networkReferralRows((offers.data ?? []) as NetworkOffer[], (acts.data ?? []) as NetworkActivity[]);
  const done = mode === 'completed' && ws ? completedReferrals(legs.data ?? [], ws) : [];
  const rows = mode === 'completed'
    ? done.flatMap(c => { const r = all.find(x => (x.direction === 'sent' ? x.activity?.id : x.offer.distribution_id) === c.distributionId); return r ? [{ ...r, status: 'completed', key: `done:${c.distributionId}` }] : []; })
    : all.filter(r => r.direction === mode);
  const filtered = rows.filter(r => filter === 'all' || r.status === filter);
  const shown = limit ? filtered.slice(0, limit) : filtered;
  // Sender only: its own trip/request names, read as the signed-in user so row-level rules decide. Recipients keep the protected label.
  const tIds = [...new Set(shown.flatMap(r => r.direction === 'sent' && r.activity?.trip_id ? [r.activity.trip_id] : []))];
  const rIds = [...new Set(shown.flatMap(r => r.direction === 'sent' && !r.activity?.trip_id && r.activity?.request_id ? [r.activity.request_id] : []))];
  const names = usePortalQuery({ queryKey: ['referral-sender-names', tIds, rIds], enabled: tIds.length + rIds.length > 0, queryFn: async () => {
    const out: Record<string, string> = {};
    const fill = (rows: any[] | null) => (rows ?? []).forEach(x => { const n = [x.patient_first_name, x.patient_last_name].filter(Boolean).join(' '); if (n) out[x.id] = n; });
    if (tIds.length) fill((await supabase.from('trips').select('id,patient_first_name,patient_last_name').in('id', tIds)).data);
    if (rIds.length) fill((await supabase.from('ride_requests').select('id,patient_first_name,patient_last_name').in('id', rIds)).data);
    return out;
  } });
  const open = (r: NetworkReferralRow) => { const id = r.activity?.trip_id || r.activity?.request_id; if (r.direction === 'sent' && id) openDetails({ kind: r.activity?.request_id ? 'request' : 'trip', id } as any); else setReview(r.offer); };
  if (offers.isLoading || acts.isLoading || (mode === 'completed' && !!ws && legs.isLoading)) return <p role="status" className="ds-support">Loading referrals…</p>;
  if (offers.error && acts.error) return <p role="alert" className="ds-support text-ds-error">Referrals couldn't load.</p>;
  if (!rows.length) return <p className="ds-support">{mode === 'completed' ? 'No completed referrals yet.' : `No referrals ${mode} yet.`}</p>;
  return <div className="max-h-[70vh] min-w-0 overflow-auto">
    {!limit && <DsField label={mode === 'sent' ? 'Distribution status' : 'Offer status'}>{p => <DsSelect {...p} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All statuses</option>{[...new Set(rows.map(r => r.status))].map(s => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</DsSelect>}</DsField>}
    <table className="fleet-table referral-table w-full" aria-label={`Referrals ${mode}`}>
      <thead><tr><th>Trips</th><th>Pickup</th><th>Provider</th><th>Trip type</th><th>Quote</th><th>Status</th></tr></thead>
      <tbody>{shown.map(r => { const o = r.offer, pw = r.providerWorkspaceId;
        return <tr key={r.key} tabIndex={0} role="button" aria-label={`Open referral ${o.source_mfn_id || o.mfn_id}`} className="cursor-pointer hover:bg-ds-sky focus-visible:bg-ds-sky focus-visible:outline-2 focus-visible:outline-ds-focus"
          onClick={e => { if (!(e.target as HTMLElement).closest('a,button')) open(r); }} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(r); } }}>
          <td><span className="block font-semibold">{r.direction === 'sent' ? ((names.data as Record<string, string> | undefined)?.[r.activity?.trip_id || r.activity?.request_id || ''] ?? 'Patient name not available') : (['accepted','completed'].includes(String(o.status)) ? 'Patient name not shared here' : 'Passenger protected until accepted')}</span><span className="ds-caption font-mono">{o.mfn_id}</span></td>
          <td><span className="block">{o.pickup_date} {o.pickup_time?.slice(0, 5)}</span><span className="ds-caption">{o.pickup_area}</span></td>
          <td>{r.direction === 'sent' && <span className="block ds-caption"><BusinessDirectoryLink name={r.activity?.source_business} mfn={preview.active ? 'MFN-A-DEMO01' : access?.primary?.mfn_id}/></span>}{r.direction === 'sent' && pw && onProvider ? <button type="button" className="text-ds-link underline" onClick={() => onProvider(pw)}>View provider</button> : r.direction === 'sent' ? <span className="ds-caption">Not yet accepted</span> : <BusinessDirectoryLink name={r.activity?.source_business ?? o.source_mfn_id ?? 'Referring provider'} mfn={(o as any).sender_mfn_id} />}</td>
          <td>{tripTypeLabel(o.trip_type)}</td><td className="portal-money">{money(o.amount_cents)}</td><td><StatusPill status={r.status} /></td>
        </tr>; })}</tbody></table>
    {review && <OfferResponse offer={review} onClose={() => setReview(null)} />}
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
