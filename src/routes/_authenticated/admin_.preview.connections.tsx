import { createFileRoute, redirect } from '@tanstack/react-router';
import { getAccessState } from '@/lib/access.functions';
import { PortalShell, PageHead } from '@/components/portal/PortalShell';
import { ADMIN_NAV } from '@/components/portal/portal-nav';
import { PortalPreviewContext } from '@/components/portal/preview-data';
import { ConnectionsPanel } from '@/components/portal/ConnectionsPanel';

/** Master-only synthetic Admin Connections preview; no live reads or writes. */
export const Route = createFileRoute('/_authenticated/admin_/preview/connections')({
  head: () => ({ meta: [{ title: 'Admin Connections Preview — MY FLORIDA NEMT' }, { name: 'description', content: 'Read-only synthetic administrator connection management.' }, { property: 'og:title', content: 'Admin Connections Preview — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Synthetic Admin connection management with no live writes.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  beforeLoad: async () => { const access = await getAccessState(); if (!access.isMasterAdmin) throw redirect({ to: '/admin/settings' }); },
  component: AdminConnectionsPreview,
});
function AdminConnectionsPreview() {
  return <PortalPreviewContext.Provider value={{ active: true, kind: 'provider', accountType: 'general_facility' }}><PortalShell nav={ADMIN_NAV} area="MFN Admin" changelogTo="/admin/changelog" settingsTo="/admin/settings" identity={{ name: 'MY FLORIDA NEMT', mfnId: 'MFN-P-DEMO-ADMIN', label: 'MASTER ADMIN PREVIEW' }}><PageHead title="Connections Preview" /><p role="note" className="ds-caption mb-4 rounded-ds bg-ds-surface-muted px-3 py-2">Synthetic Admin preview. Administrator actions are attributed as Admin; nothing is saved or sent.</p><ConnectionsPanel workspaceId="preview-ws" provider admin /></PortalShell></PortalPreviewContext.Provider>;
}
