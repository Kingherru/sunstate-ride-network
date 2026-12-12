import { createFileRoute } from '@tanstack/react-router';
import { PageHead } from '@/components/portal/PortalShell';
import { ConnectionsPanel } from '@/components/portal/ConnectionsPanel';

export const Route = createFileRoute('/_authenticated/portal/connections')({
  head: () => ({ meta: [{ title: 'My Connections — MY FLORIDA NEMT' }, { name: 'description', content: 'Manage accepted business connections and incoming or outgoing requests.' }, { property: 'og:title', content: 'My Connections — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Authorized business connections and requests.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: ConnectionsPage,
});
function ConnectionsPage() {
  const { access } = Route.useRouteContext(), ws = access.primary;
  return <><PageHead title="My Connections" />{ws ? <ConnectionsPanel workspaceId={ws.id} provider={access.portalKind === 'provider'} /> : <p role="alert">An active account is required to manage connections.</p>}</>;
}
