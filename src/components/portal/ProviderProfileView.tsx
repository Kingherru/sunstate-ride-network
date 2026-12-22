import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DsButton } from '@/components/ds/controls';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getProviderProfile } from '@/lib/provider-profile.functions';
import { requestAccountConnection, manageConnectionInvitation, removeAccountConnection } from '@/lib/account-connections.functions';
import { hoursLabel } from '@/lib/provider-profile';
import { useLegClock } from './use-leg-clock';

/** Provider profile as Connections, Facilities and Patients see it. Everything shown comes from the server's visitor projection. */
export function ProviderProfileView({ providerId, viewerWorkspaceId }: { providerId: string; viewerWorkspaceId: string | null }) {
  const qc = useQueryClient(), clock = useLegClock();
  const get = useServerFn(getProviderProfile), request = useServerFn(requestAccountConnection), invitation = useServerFn(manageConnectionInvitation), remove = useServerFn(removeAccountConnection);
  const key = ['provider-profile', providerId, viewerWorkspaceId];
  const q = useQuery({ queryKey: key, queryFn: () => get({ data: { providerId, viewerWorkspaceId } }), retry: false });
  const [busy, setBusy] = useState(false), [confirmRemove, setConfirmRemove] = useState(false);
  const back = () => { if (window.opener || window.history.length <= 1) window.close(); else window.history.back(); };
  if (q.isLoading) return <p role="status" className="ds-support">Loading profile…</p>;
  if (q.isError || !q.data) return <div className="space-y-3"><DsButton type="button" variant="secondary" onClick={back}>← Back</DsButton><p role="alert" className="ds-body">This provider profile is not available.</p></div>;
  const { profile: p, connection: c, requestable } = q.data;
  async function act(run: () => Promise<unknown>, done: string) {
    if (busy) return; setBusy(true);
    try { await run(); toast.success(done); } catch (e) { toast.error(e instanceof Error ? e.message : 'Connection unavailable.'); }
    finally { await Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['account-connections'] }), qc.invalidateQueries({ queryKey: ['connection-sharing'] })]); setBusy(false); setConfirmRemove(false); }
  }
  const ws = viewerWorkspaceId ?? '';
  return <div className="space-y-4">
    <DsButton type="button" variant="secondary" onClick={back}>← Back</DsButton>
    <section className="pp-card" aria-label={`${p.name} profile`}>
      <div className="pp-band" style={p.bannerUrl ? { backgroundImage: `url(${p.bannerUrl})` } : undefined} role="presentation" />
      <div className="pp-intro">
        {(p.logoUrl || p.initials) ? <div className="sv2-logo">{p.logoUrl ? <img src={p.logoUrl} alt={`${p.name} logo`} /> : p.initials}</div> : <div className="h-6" />}
        <h1 className="ds-heading uppercase text-ds-primary">{p.name}</h1>
        {p.place && <p className="ds-label">{p.place}</p>}
        {p.description && <p className="ds-body max-w-2xl whitespace-pre-line">{p.description}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {c.kind === 'none' && requestable && <DsButton type="button" disabled={busy} onClick={() => void act(() => request({ data: { workspaceId: ws, targetId: providerId, confirmed: true } }), 'Connection request sent.')}>＋ Add Connection</DsButton>}
          {c.kind === 'pending_sent' && <DsButton type="button" variant="secondary" disabled={busy} onClick={() => void act(() => invitation({ data: { workspaceId: ws, action: 'cancel', invitationId: c.invitationId, confirmed: true } }), 'Request canceled.')}>Cancel Request</DsButton>}
          {c.kind === 'pending_incoming' && <><DsButton type="button" disabled={busy} onClick={() => void act(() => invitation({ data: { workspaceId: ws, action: 'accept', invitationId: c.invitationId, confirmed: true } }), 'Connection accepted.')}>Accept Connection</DsButton><DsButton type="button" variant="ghost" disabled={busy} onClick={() => void act(() => invitation({ data: { workspaceId: ws, action: 'decline', invitationId: c.invitationId, confirmed: true } }), 'Request declined.')}>Decline</DsButton></>}
          {c.kind === 'connected' && <><span className="sv2-chip">✓ Connected</span><DsButton type="button" variant="ghost" disabled={busy} onClick={() => setConfirmRemove(true)}>Remove Connection</DsButton></>}
        </div>
        <p role="status" className="ds-caption">{c.kind === 'self' ? 'This is how your profile appears to Connections, Facilities and Patients.' : c.kind === 'pending_sent' ? 'Request pending · The provider must accept to connect.' : c.kind === 'pending_incoming' ? 'This provider asked to connect with you.' : c.kind === 'none' && !requestable ? 'This provider is not accepting new connection requests here.' : c.kind === 'viewer' ? 'Connection requests are sent by an account owner or administrator.' : ''}</p>
      </div>
      {(p.hours || p.facts.length > 0) && <div className="pp-facts">
        {p.hours && <div className="sv2-stat"><p className="ds-caption uppercase">Hours</p><p className="ds-body">{hoursLabel(p.hours.days, p.hours.from, p.hours.to, clock === '24')}</p></div>}
        {p.facts.map(f => <div key={f.label} className="sv2-stat"><p className="ds-caption uppercase">{f.label}</p><p className="ds-body break-words">{f.value}</p></div>)}
      </div>}
      {p.services.length > 0 && <div className="pp-section space-y-2"><h2 className="ds-label uppercase text-ds-primary">Services offered</h2><div className="sv2-chips">{p.services.map(s => <span key={s} className="sv2-chip">{s}</span>)}</div></div>}
      {p.vehicles.length > 0 && <div className="pp-section space-y-2"><h2 className="ds-label uppercase text-ds-primary">Vehicles by service</h2><div className="sv2-chips">{p.vehicles.map(s => <span key={s} className="sv2-chip">{s}</span>)}</div></div>}
      {p.locations.length > 0 && <div className="pp-section space-y-2"><h2 className="ds-label uppercase text-ds-primary">Additional locations</h2><div className="sv2-grid3">{p.locations.map((l, i) => <div key={i} className="sv2-stat space-y-1"><p className="ds-label">{l.place || 'Service area'}</p>{l.zips && <p className="ds-support">{l.zips}</p>}{l.services.length > 0 && <div className="sv2-chips">{l.services.map(s => <span key={s} className="sv2-chip">{s}</span>)}</div>}</div>)}</div></div>}
    </section>
    <Dialog open={confirmRemove} onOpenChange={open => { if (!busy) setConfirmRemove(open); }}><DialogContent className="theme-portal"><DialogTitle>Remove this connection?</DialogTitle><DialogDescription>You and {p.name} will no longer be connected, and contact details shared through the connection stop being shared. You can send a new request later.</DialogDescription><div className="flex flex-wrap justify-end gap-2"><DsButton type="button" variant="secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>Keep Connection</DsButton><DsButton type="button" disabled={busy} onClick={() => { if (c.kind === 'connected') void act(() => remove({ data: { workspaceId: ws, connectionId: c.connectionId, confirmed: true } }), 'Connection removed.'); }}>{busy ? 'Removing…' : 'Remove Connection'}</DsButton></div></DialogContent></Dialog>
  </div>;
}
