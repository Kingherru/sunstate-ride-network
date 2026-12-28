import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getAccountConnections, manageConnectionInvitation } from '@/lib/account-connections.functions';
import type { ConnectionsData } from '@/lib/connections-view';
import { usePortalPreview, usePortalQuery, previewBlocked } from '@/components/portal/preview-data';

/** The signed-in account's own connection records (same read and cache key as Connections), matched only by account ID. */
export function useConnectionState(workspaceId: string, enabled: boolean) {
  const get = useServerFn(getAccountConnections);
  const q = usePortalQuery<ConnectionsData>({ queryKey: ['account-connections', 'account', workspaceId], queryFn: async () => await get({ data: { workspaceId } }) as ConnectionsData, enabled: enabled && !!workspaceId });
  const incoming = q.data?.incoming ?? [], sent = q.data?.sent ?? [], connections = q.data?.connections ?? [];
  const of = (otherId?: string | null) => {
    if (!otherId || !q.data) return null;
    const inc = incoming.find(i => i.inviter_workspace_id === otherId);
    if (inc) return { state: 'incoming' as const, invitationId: inc.id };
    if (sent.some(i => i.recipient_workspace_id === otherId)) return { state: 'sent' as const };
    if (connections.some(c => (c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a) === otherId)) return { state: 'connected' as const };
    return { state: 'none' as const };
  };
  return { workspaceId, requestCount: q.data ? incoming.length + sent.length : null, of, refetch: q.refetch };
}

export function ThreadRelationship({ rel, otherId }: { rel: ReturnType<typeof useConnectionState>; otherId?: string | null }) {
  const preview = usePortalPreview(), qc = useQueryClient(), act = useServerFn(manageConnectionInvitation);
  const [pending, setPending] = useState<'accept' | 'decline' | null>(null), [busy, setBusy] = useState(false);
  const r = rel.of(otherId);
  if (!r) return null;
  const run = async (action: 'accept' | 'decline', invitationId: string) => {
    if (preview.active) { previewBlocked(); setPending(null); return; }
    setBusy(true);
    try { await act({ data: { workspaceId: rel.workspaceId, action, invitationId, confirmed: true } }); toast.success(action === 'accept' ? 'Connection accepted.' : 'Request declined.'); await rel.refetch(); await qc.invalidateQueries({ queryKey: ['account-connections'] }); await qc.invalidateQueries({ queryKey: ['workspace-conversations'] }); }
    catch { toast.error('The request could not be updated. Nothing changed.'); }
    finally { setBusy(false); setPending(null); }
  };
  const label = r.state === 'incoming' ? 'Incoming connection request' : r.state === 'sent' ? 'Request sent · awaiting their reply' : r.state === 'connected' ? 'Connected' : 'Not connected';
  return <div className='psv-rel' data-relationship={r.state} role='status'><b>{label}</b>
    {r.state === 'incoming' && (pending
      ? <><span>{pending === 'accept' ? 'Accept' : 'Decline'} this connection request? No membership, trip, medical or financial access is granted.</span><button type='button' className='psv-rel-btn psv-rel-primary' disabled={busy} onClick={() => void run(pending, r.invitationId)}>Confirm</button><button type='button' className='psv-rel-btn' disabled={busy} onClick={() => setPending(null)}>Cancel</button></>
      : <><button type='button' className='psv-rel-btn psv-rel-primary' onClick={() => setPending('accept')}>Accept connection</button><button type='button' className='psv-rel-btn' onClick={() => setPending('decline')}>Decline</button></>)}
  </div>;
}
