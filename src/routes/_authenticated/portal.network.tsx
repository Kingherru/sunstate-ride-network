import { createFileRoute, redirect } from "@tanstack/react-router";
import { ProviderNetworkPage } from '@/components/portal/ProviderNetworkPage';

export const Route = createFileRoute("/_authenticated/portal/network")({
  head: () => ({ meta: [{ title: "Provider Network — MY FLORIDA NEMT" }, { name: 'description', content: 'Provider-to-provider offers, referrals, proposed amounts and network connections.' }, { property: 'og:title', content: 'Provider Network — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Protected provider-to-provider network activity.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: "robots", content: "noindex, nofollow" }] }),
  beforeLoad: ({ location }) => { const s = location.search as { view?: string; ref?: string; provider?: string }; if (s.view === 'connections' || s.ref === 'connections') throw redirect({ to: '/portal/connections', search: { view: 'connections' } }); if (s.view === 'contractors' || s.ref === 'contractors') throw redirect({ to: '/portal/connections', search: { view: 'contractors' } }); if (s.view === 'providers') throw redirect({ to: '/portal/connections', search: { view: 'add', provider: s.provider } }); },
  component: ProviderNetworkPage,
});
