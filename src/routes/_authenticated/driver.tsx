import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { DriverShell } from '@/components/driver/DriverShell';
import { DriverPortalView } from '@/components/driver/DriverPortalView';
import { acceptDriverInvitation, getMyDriverPortal } from '@/lib/driver-portal.functions';
import { revokeDriverAccount } from '@/lib/driver-portal.functions';

export const Route = createFileRoute('/_authenticated/driver')({
  head: () => ({ meta: [{ title: 'Driver Portal — MY FLORIDA NEMT' }, { name: 'robots', content: 'noindex' }] }),
  component: DriverPortalPage,
});

const iso = (d: Date) => d.toISOString().slice(0, 10);
function DriverPortalPage() {
  const now = new Date(), from = iso(new Date(now.getTime() - 365 * 864e5)), to = iso(new Date(now.getTime() + 30 * 864e5));
  const get = useServerFn(getMyDriverPortal), accept = useServerFn(acceptDriverInvitation), leave = useServerFn(revokeDriverAccount);
  const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['driver-portal', from, to], queryFn: () => get({ data: { from, to } }) });
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); await qc.invalidateQueries({ queryKey: ['driver-portal'] }); } catch (e) { toast.error(e instanceof Error ? e.message : 'Not saved.'); } finally { setBusy(false); } };
  return <DriverShell providerName={q.data?.profiles[0]?.provider_name}>
    <h1 className="sr-only">Driver Portal</h1>
    {q.isLoading && <p role="status">Loading…</p>}
    {q.isError && <p role="alert">Your driver schedule is unavailable right now.</p>}
    {q.data && <DriverPortalView data={q.data} busy={busy}
      onAccept={id => act(() => accept({ data: { id } }), 'Connected to the provider.')}
      onLeave={id => { if (window.confirm('Disconnect from this provider? Your history stays; upcoming legs go back to the provider for review.')) act(() => leave({ data: { id } }), 'Disconnected.'); }} />}
  </DriverShell>;
}
