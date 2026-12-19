import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { DriverShell, useDriverTab } from '@/components/driver/DriverShell';
import { DriverPortalView } from '@/components/driver/DriverPortalView';
import { acceptDriverInvitation, getMyDriverPortal, getMyDriverEarnings, getMyDriverAdjustments, getMyDriverConnections, getMyDriverConnectionInvitations, getMyDriverFleet, saveMyDriverSettings, revokeDriverAccount, respondToDriverLeg } from '@/lib/driver-portal.functions';
import { calendarRange, todayInZone } from '@/lib/driver-portal';
import { getMyW2Pay } from '@/lib/driver-pay.functions';
import { listDriverMessaging } from '@/lib/driver-messaging.functions';

export const Route = createFileRoute('/_authenticated/driver')({
  head: () => ({ meta: [{ title: 'Driver Schedule, Earnings & Settings — MY FLORIDA NEMT' }, { name: 'description', content: 'Your assigned transportation legs, recorded driver payouts and private driver settings.' }, { property: 'og:title', content: 'Driver Portal — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Your own driver schedule, earnings and settings.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }] }),
  component: DriverPortalPage,
});
function DriverPortalPage() {
  const [range, setRange] = useState(() => calendarRange(todayInZone(), 'day'));
  const changeRange = useCallback((r: { from: string; to: string }) => setRange(old => old.from === r.from && old.to === r.to ? old : r), []);
  const get = useServerFn(getMyDriverPortal), earnings = useServerFn(getMyDriverEarnings), save = useServerFn(saveMyDriverSettings), accept = useServerFn(acceptDriverInvitation), leave = useServerFn(revokeDriverAccount), respond = useServerFn(respondToDriverLeg);
  const tab = useDriverTab(), qc = useQueryClient(), [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['driver-portal', range.from, range.to], queryFn: () => get({ data: range }), placeholderData: keepPreviousData, refetchOnWindowFocus: true, refetchInterval: 60000 });
  const connectionsFn = useServerFn(getMyDriverConnections), connectionInvitesFn = useServerFn(getMyDriverConnectionInvitations);
  const connections = useQuery({ queryKey: ['driver-connections'], queryFn: () => connectionsFn(), enabled: tab === 'connections', refetchOnWindowFocus: true });
  const connectionInvites = useQuery({ queryKey: ['driver-connection-invitations'], queryFn: () => connectionInvitesFn(), enabled: tab === 'connections', refetchOnWindowFocus: true });
  // Fleet facts are re-read on focus so a reassigned or removed vehicle shows without signing in again.
  const fleetFn = useServerFn(getMyDriverFleet), fleet = useQuery({ queryKey: ['driver-portal', 'fleet'], queryFn: () => fleetFn(), enabled: tab === 'settings', refetchOnWindowFocus: true, refetchInterval: 60000 });
  const w2Fn = useServerFn(getMyW2Pay), inboxFn = useServerFn(listDriverMessaging);
  // Same cache key as the Messaging tab, so reading or Mark All as Read updates this badge too.
  const inbox = useQuery({ queryKey: ['driver-messaging', 'driver'], queryFn: () => inboxFn({ data: { workspaceId: null } }), staleTime: 60000, retry: false, refetchOnWindowFocus: true });
  const messagingUnread = (inbox.data ?? []).reduce((n, r) => n + (r.unread_count ?? 0), 0);
  const w2 = useQuery({ queryKey: ['driver-earnings', 'w2'], queryFn: () => w2Fn(), enabled: tab === 'earnings', refetchOnWindowFocus: true });
  const pay = useQuery({ queryKey: ['driver-earnings'], queryFn: () => earnings(), enabled: tab === 'earnings', refetchOnWindowFocus: true, refetchInterval: 60000 });
  const adjustmentsFn = useServerFn(getMyDriverAdjustments);
  const adjustments = useQuery({ queryKey: ['driver-earnings', 'adjustments'], queryFn: () => adjustmentsFn(), enabled: tab === 'earnings', refetchOnWindowFocus: true });
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); await Promise.all([qc.invalidateQueries({ queryKey: ['driver-portal'] }), qc.invalidateQueries({ queryKey: ['driver-earnings'] }), qc.invalidateQueries({ queryKey: ['driver-connections'] }), qc.invalidateQueries({ queryKey: ['driver-connection-invitations'] }), qc.invalidateQueries({ queryKey: ['drivers'] }), qc.invalidateQueries({ queryKey: ['portal-preferences'] }), qc.invalidateQueries({ queryKey: ['my-drivers'] }), qc.invalidateQueries({ queryKey: ['schedule-legs'] }), qc.invalidateQueries({ queryKey: ['personal-settings'] })]); } catch (e) { toast.error(e instanceof Error ? e.message : 'Not saved.'); throw e; } finally { setBusy(false); } };
  return <DriverShell messagingUnread={messagingUnread} providerName={q.data?.profiles.map(p => p.provider_name).filter(Boolean).join(' · ')}>
    <h1 className="sr-only">Driver Portal</h1>
    {q.isLoading && <p role="status">Loading…</p>}
    {(q.isError || (tab === 'earnings' && (pay.isError || adjustments.isError)) || (tab === 'connections' && (connections.isError || connectionInvites.isError))) && <p role="alert">Your driver information is unavailable right now.</p>}
    {q.data && !q.isError && <DriverPortalView data={{ ...q.data, ...(connectionInvites.data ? { invites: connectionInvites.data } : {}), earnings: pay.data ?? [], adjustments: adjustments.data ?? [], ...(connections.data ? { connections: connections.data } : {}), ...(w2.data ? { w2: w2.data } : {}), fleet: fleet.isError ? { state: 'error' } : fleet.data ? { state: 'ok', rows: fleet.data } : { state: 'loading' } }} busy={busy} loading={q.isFetching} earningsLoading={pay.isLoading || adjustments.isLoading} onRangeChange={changeRange}
      onRespond={(offerId, accept) => { void act(() => respond({ data: { offerId, accept } }), accept ? 'Leg accepted.' : 'Leg declined and returned to the provider.').catch(() => {}); }}
      onSave={data => act(() => save({ data }), 'Driver settings saved.')}
      onAccept={id => { void act(() => accept({ data: { id } }), 'Connected to the provider.').catch(() => {}); }}
      onLeave={id => { if (window.confirm('Disconnect from this provider? Your history stays; upcoming legs go back to the provider for review.')) void act(() => leave({ data: { id } }), 'Disconnected.').catch(() => {}); }} />}
  </DriverShell>;
}
