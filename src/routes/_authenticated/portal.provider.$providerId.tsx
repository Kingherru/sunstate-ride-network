import { createFileRoute } from '@tanstack/react-router';
import { PageHead } from '@/components/portal/PortalShell';
import { ProviderProfileView } from '@/components/portal/ProviderProfileView';

export const Route = createFileRoute('/_authenticated/portal/provider/$providerId')({
  head: () => ({ meta: [{ title: 'Provider profile — MY FLORIDA NEMT' }, { name: 'description', content: 'Provider profile shared with connections, facilities and patients.' }, { name: 'robots', content: 'noindex' }, { property: 'og:title', content: 'Provider profile — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Provider profile shared with connections, facilities and patients.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: ProviderProfilePage,
});
function ProviderProfilePage() {
  const { providerId } = Route.useParams(); const { access } = Route.useRouteContext();
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(providerId);
  return <><PageHead title="Provider profile" />{valid ? <ProviderProfileView providerId={providerId} viewerWorkspaceId={access.primary?.id ?? null} /> : <p role="alert" className="ds-body">This provider profile is not available.</p>}</>;
}
