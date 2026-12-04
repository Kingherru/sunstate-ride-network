import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DsButton } from '@/components/ds/controls';
import { StatusPill } from '@/components/ds/status';
import { usePortalPreview, usePortalQuery } from '@/components/portal/preview-data';
import { inviteDriverAccount, listDriverAccountLinks, revokeDriverAccount } from '@/lib/driver-portal.functions';

/** Fleet: this provider's Driver Portal connection for one driver. Nothing is sent; the driver connects by signing in with the saved, verified email or phone. */
export function DriverPortalLink({ driverId, workspaceId, hasContact }: { driverId: string; workspaceId: string | null | undefined; hasContact: boolean }) {
  const preview = usePortalPreview(); const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  const list = useServerFn(listDriverAccountLinks), invite = useServerFn(inviteDriverAccount), revoke = useServerFn(revokeDriverAccount);
  const q = usePortalQuery({ queryKey: ['driver-account-links', workspaceId], queryFn: () => list({ data: { workspaceId: workspaceId! } }), enabled: !!workspaceId && !preview.active });
  const rows = ((q.data ?? []) as { id: string; driver_id: string; status: string }[]).filter(r => r.driver_id === driverId);
  const open = rows.find(r => r.status === 'pending' || r.status === 'connected');
  const run = async (f: () => Promise<any>, ok: (r: any) => string) => { if (preview.active) { toast.info('Preview: nothing is saved.'); return; } setBusy(true); try { const r = await f(); toast.success(ok(r)); await qc.invalidateQueries({ queryKey: ['driver-account-links'] }); } catch (e) { toast.error(e instanceof Error ? e.message : 'Not saved.'); } finally { setBusy(false); } };
  return <div className="space-y-2">
    <p className="ds-body">Driver Portal: <StatusPill tone={open?.status === 'connected' ? 'green' : open ? 'yellow' : 'neutral'} status={open?.status === 'connected' ? 'Connected' : open ? 'Pending' : 'Not connected'} /></p>
    {!open && <DsButton size="sm" variant="secondary" disabled={busy || !hasContact || !workspaceId} onClick={() => run(() => invite({ data: { driverId } }), () => 'Invitation ready. The driver connects by signing in with this email or phone; nothing was sent.')}>Invite to Driver Portal</DsButton>}
    {!open && !hasContact && <p className="ds-caption">Save the driver's email or phone first.</p>}
    {open && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Remove this driver\'s portal connection with your business? History stays; their upcoming legs will be flagged for review.')) run(() => revoke({ data: { id: open.id } }), r => `Connection removed${r?.flagged ? `; ${r.flagged} upcoming leg(s) flagged` : ''}.`); }}>Remove connection</DsButton>}
    {rows.some(r => r.status === 'revoked') && <p className="ds-caption">Earlier connections are kept in history.</p>}
  </div>;
}
