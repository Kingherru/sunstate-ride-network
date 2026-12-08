import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from './SegTabs';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { useRequestDetails } from './request-detail-context';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals } from '@/lib/network-referrals';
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
