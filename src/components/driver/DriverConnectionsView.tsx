import { useState } from 'react';
import { DsButton } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { SegTabs } from '@/components/portal/SegTabs';
import { ProviderVerificationBadge } from '@/components/portal/ProviderVerificationBadge';
import type { DriverConnection, DriverProfile } from '@/lib/driver-portal';

export function DriverConnectionsView({ profiles, connections, invites, readOnly, busy, onAccept, onLeave }: {
  profiles: DriverProfile[]; connections?: DriverConnection[];
  invites: { id: string; provider_workspace_id?: string; provider_name: string | null; driver_name: string; invited_at: string; employment_type?: string | null }[];
  readOnly?: boolean; busy?: boolean; onAccept?: (id: string) => void; onLeave?: (id: string) => void;
}) {
  const [view, setView] = useState<'connections' | 'requests'>('connections');
  const rows: DriverConnection[] = connections ?? profiles.map(p => ({ driver_id: p.driver_id, provider_workspace_id: '', provider_name: p.provider_name, employment_type: p.employment_type, link_id: p.link_id, status: p.employment_type === 'independent_contractor' ? 'connection_required' : 'active', basis: p.employment_type === 'independent_contractor' ? 'W-9 accepted provider connection required' : 'W-2 verified employer link', contractor_workspace_id: null }));
  return <section aria-label="Driver connections" className="portal-business-section p-4 sm:p-5 space-y-4">
    <p className="ds-support">W-2 employers connect automatically after your verified driver invitation is accepted. W-9 work also requires a separate accepted, active contractor connection with each provider.</p>
    <SegTabs label="Driver connection views" value={view} onChange={setView} options={[{ value: 'connections', label: 'My Connections' }, { value: 'requests', label: `Requests (${invites.length})` }]} />
    {view === 'connections' && <ul className="divide-y divide-ds-border">{rows.map(r => <li key={r.link_id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="min-w-0"><div className="flex min-w-0 items-start gap-2">{r.provider_workspace_id && <ProviderVerificationBadge workspaceId={r.provider_workspace_id} earnedOnly />}<span className="ds-label break-words text-ds-primary">{r.provider_name ?? 'Provider'}</span></div><div className="mt-1 flex flex-wrap items-center gap-2"><StatusPill status={r.status === 'active' ? 'Connected' : 'Connection required'} /><span className="ds-caption">{r.employment_type === 'independent_contractor' ? 'W-9' : 'W-2'} · {r.basis}</span></div>{r.status !== 'active' && <p className="ds-caption mt-1">The provider and contractor must accept their business connection in Provider Connections. A driver link alone is not enough.</p>}</div><div className="flex flex-wrap gap-2"><DsButton size="sm" variant="secondary" disabled title="Driver-specific messaging is scheduled for pass 2">Message</DsButton><DsButton size="sm" variant="ghost" disabled={readOnly || busy} onClick={() => onLeave?.(r.link_id)}>Disconnect driver link</DsButton></div></li>)}</ul>}
    {view === 'requests' && <div><p className="ds-caption mb-2">Incoming provider invitations</p>{invites.length ? <ul className="divide-y divide-ds-border">{invites.map(i => <li key={i.id} className="grid gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><div className="flex min-w-0 items-start gap-2">{i.provider_workspace_id && <ProviderVerificationBadge workspaceId={i.provider_workspace_id} earnedOnly />}<p className="ds-label">{i.provider_name ?? 'Provider'}</p></div><p className="ds-caption">Verified driver invitation for {i.driver_name}. W-9 relationships still need separate business acceptance.</p></div><DsButton size="sm" disabled={readOnly || busy} onClick={() => onAccept?.(i.id)}>Accept driver invitation</DsButton></li>)}</ul> : <p className="ds-support">No incoming provider invitations.</p>}<p className="ds-caption mt-4">Outgoing requests are not used: providers initiate driver invitations. W-9 business requests remain in the contractor’s Provider Connections page.</p></div>}
    <p className="ds-caption">Disconnecting your driver link preserves history and flags future legs for provider review. It does not deactivate a contractor’s separate business connection.</p>
  </section>;
}
