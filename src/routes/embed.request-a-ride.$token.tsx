import { createFileRoute, notFound } from "@tanstack/react-router";
import { resolveEmbedToken } from "@/lib/embed-tokens.functions";
import { RequestForm } from "@/components/requests/RequestForm";

const meta = [
  { title: "Request a Ride — MY FLORIDA NEMT" },
  { name: "description", content: "Request non-emergency medical transportation from this provider. Requests are reviewed; acceptance is not guaranteed." },
  { property: "og:title", content: "Request a Ride — MY FLORIDA NEMT" },
  { property: "og:description", content: "Request non-emergency medical transportation from this provider." },
  { property: "og:type", content: "website" },
  { name: "twitter:card", content: "summary" },
  { name: "robots", content: "noindex, nofollow" },
];

/** Provider website form: the shared public booking form, tagged to the provider that owns the code. */
export const Route = createFileRoute("/embed/request-a-ride/$token")({
  head: () => ({ meta }),
  loader: async ({ params }) => {
    if (!/^[a-z0-9]{6,64}$/.test(params.token)) throw notFound();
    const r = await resolveEmbedToken({ data: { token: params.token } });
    if (!r.ok) throw notFound();
    return { providerName: r.providerName };
  },
  component: EmbedPage,
  notFoundComponent: Inactive,
  errorComponent: Inactive,
});

function EmbedPage() {
  const { providerName } = Route.useLoaderData();
  const { token } = Route.useParams();
  return <main className="theme-public min-h-screen bg-ds-bg"><RequestForm context="public" embed={{ token, providerName }} /></main>;
}

function Inactive() {
  return <main className="theme-public grid min-h-screen place-items-center bg-ds-bg p-6"><div className="max-w-md text-center"><h1 className="ds-section-title uppercase text-ds-primary">Booking link not active</h1><p className="ds-body mt-3 text-ds-text-2">This booking link is not active, so no request can be sent from it. Please contact the provider for a current link.</p></div></main>;
}
