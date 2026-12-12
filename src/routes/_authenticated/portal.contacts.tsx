import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { PageHead, panelCls } from "@/components/portal/PortalShell";
import { ContactsPayersPanel } from "@/components/dashboard/ContactsPayersPanel";

type ContactsSearch = { tab?: "patients" | "contacts" | "payers" };

export const Route = createFileRoute("/_authenticated/portal/contacts")({
  head: () => ({ meta: [{ title: "People — MY FLORIDA NEMT" }, { name: 'description', content: 'Your authorized patients, contacts and payers.' }, { property: 'og:title', content: 'People — MY FLORIDA NEMT' }, { property: 'og:description', content: 'Your authorized patients, contacts and payers.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: "robots", content: "noindex, nofollow" }] }),
  validateSearch: (s: Record<string, unknown>): ContactsSearch => ({
    tab: s.tab === 'patients' ? 'patients' : s.tab === "payers" ? "payers" : "contacts",
  }),
  beforeLoad: ({ location }) => { const tab = (location.search as { tab?: string }).tab; if (tab === 'connections' || tab === 'accepted') throw redirect({ to: '/portal/connections', search: { view: tab === 'accepted' ? 'connections' : 'requests' } }); },
  component: PortalContacts,
});

function PortalContacts() {
  const {access}=Route.useRouteContext();
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  return (
    <>
      <PageHead title="People" />
      <section className="min-w-0">
        <ContactsPayersPanel
          tab={tab ?? "contacts"}
          patient={access.primary?.type==='private_pay'} workspaceId={access.primary?.id}
          onTab={(t) => navigate({ to: "/portal/contacts", search: prev => ({ ...prev, tab: t }) })}
        />
      </section>
    </>
  );
}
