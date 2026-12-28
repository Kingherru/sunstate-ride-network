import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHead } from "@/components/portal/PortalShell";
import { WorkspaceMessaging } from "@/components/messaging/WorkspaceMessaging";
import { MessagesPanel } from '@/components/dashboard/MessagesPanel';
import { PortalTabbedLayout } from '@/components/portal/PortalTabbedLayout';

export const Route = createFileRoute("/_authenticated/portal/messaging")({
  head: () => ({ meta: [{ title: "Messaging — MY FLORIDA NEMT Portal" }, { name: "description", content: "Secure account and business conversations in your MY FLORIDA NEMT portal." }, { property: "og:title", content: "Messaging — MY FLORIDA NEMT Portal" }, { property: "og:description", content: "Secure account and business conversations." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex, nofollow" }] }),
  validateSearch: (s: Record<string, unknown>): { c?: string; tab?: string; to?: string; provider?: string; driver?: string } => ({
    tab: typeof s.tab === 'string' ? s.tab : 'business',
    c: typeof s.c === "string" ? s.c : undefined,
    to: typeof s.to === 'string' ? s.to : undefined,
    provider: typeof s.provider === 'string' ? s.provider : undefined,
    driver: typeof s.driver === 'string' ? s.driver : undefined,
  }),
  component: PortalMessaging,
});

function PortalMessaging() {
  const { user, access } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const unified = <WorkspaceMessaging
    mode="portal"
    initialConversationId={search.c ?? null}
    initialTargetWorkspaceId={search.to ?? search.provider}
    initialDriverId={search.driver}
    onConversationChange={(id) => navigate({ search: (prev) => ({ ...prev, c: id ?? undefined }), replace: true })}
  />;
  // Providers always land on the one inbox; account-support threads stay reachable from a link, not as a default view.
  if (access.portalKind === 'provider') return <>
    <PageHead title="Messaging" />
    {search.tab === 'account'
      ? <section className="psv-messaging psv-account min-w-0 space-y-3"><div className="psv-bar"><div className="psv-grow"><h2 className="psv-title">Messaging</h2><p>Account conversations with My Florida NEMT.</p></div><Link to="/portal/messaging" search={{ tab: 'business' }} className="psv-link">← Back to inbox</Link></div><MessagesPanel userId={user.id} portal="provider" /></section>
      : <>{unified}<p className="ds-support mt-4">Looking for platform account threads? <Link to="/portal/messaging" search={{ tab: 'account' }} className="font-semibold text-ds-link underline">Open account conversations</Link></p></>}
  </>;
  return (
    <>
      <PageHead title="Messaging" />
      <PortalTabbedLayout label="Messaging sections" value={search.tab === 'account' ? 'account' : 'business'} onChange={tab => navigate({ search: prev => ({ ...prev, tab }) })} options={[{ value: 'business', label: 'Business conversations' }, { value: 'account', label: 'Account conversations' }]} >
      <section hidden={search.tab === 'account'} className="mb-8 min-w-0">
        <WorkspaceMessaging
          mode="portal"
          initialConversationId={search.c ?? null}
          initialTargetWorkspaceId={search.to ?? search.provider}
          initialDriverId={search.driver}
          onConversationChange={(id) => navigate({ search: (prev) => ({ ...prev, c: id ?? undefined }), replace: true })}
        />
      </section>
      <section hidden={search.tab !== 'account'} className="min-w-0"><MessagesPanel userId={user.id} portal="facility" /></section>
    </PortalTabbedLayout>
    </>
  );
}
