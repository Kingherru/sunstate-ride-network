import { useState } from "react";
import { PageHead } from './PortalShell';
import { TargetedPatientRequests } from './TargetedPatientRequests';
import { NetworkPayments } from './NetworkPayments';
import { usePortalPreview } from './preview-data';
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { getNetworkAccess } from '@/lib/network-access.functions';
import { usePortalQuery } from './preview-data';
import { useTrainingCart } from '@/components/training/TrainingCart';
import { DsButton } from '@/components/ds/controls';
import { useWorkspaceId } from './NetworkLists';
import { NetworkBoard, NETWORK_TABS, type NetworkTab } from './NetworkBoard';
import { MarketplaceListingPage } from './MarketplaceListing';

type Sub = 'offers' | 'activity' | 'completed' | 'patients' | 'payments' | 'settlements';
const LEGACY: Sub[] = ['patients', 'payments', 'settlements'];
/** Earlier links (`overview`, `offers`, `activity`, `completed`, …) land on the matching tab. */
const TAB_ALIASES: Record<string, NetworkTab> = { overview: 'received', offers: 'received', referrals: 'received', providers: 'received', activity: 'sent', completed: 'history', mine: 'postings' };
const tabOf = (v: unknown): NetworkTab => (NETWORK_TABS as readonly string[]).includes(String(v)) ? v as NetworkTab : TAB_ALIASES[String(v)] ?? 'received';

/** Provider-to-provider activity stays separate from owned trip operations. */
export function ProviderNetworkPage() {
  const router = useRouter();
  // The URL decides the tab, and earlier patient/payment links keep their own panels.
  const query = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; return { view: q['view'], ref: q['ref'] }; } });
  const legacyView = [query.ref, query.view].find(v => LEGACY.includes(v as Sub)) as Sub | undefined;
  const tab = tabOf(query.view);
  const setTab = (t: NetworkTab) => { void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, view: t, ref: undefined }), resetScroll: false } as any); };
  // One Marketplace listing by ID, opened in place from Trips, Overview, Marketplace Received or Marketplace Sent.
  const listing = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; const id = q['listing']; return { id: typeof id === 'string' && id ? id : null, fromTrips: q['from'] === 'trips' }; } });
  const [dismissed, setDismissed] = useState<string | null>(null);
  const listingId = listing.id && listing.id !== dismissed ? listing.id : null;
  const openListing = (id: string) => { setDismissed(null); void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, listing: id, from: undefined }), resetScroll: false } as any); };
  const closeListing = () => { void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, listing: undefined, from: undefined }), resetScroll: false } as any); };
  const ws = useWorkspaceId();
  const preview = usePortalPreview(), get = useServerFn(getNetworkAccess), cart = useTrainingCart();
  const access = usePortalQuery({ queryKey: ['network-access'], queryFn: () => get() });
  const inactive = !access.data?.entitled;
  const [demoInactive, setDemoInactive] = useState(false);

  return <div className="portal-compact-module min-w-0 space-y-5">
    <PageHead title="Florida Network" />
      {preview.active && <div className="portal-toolbar"><DsButton size="sm" variant="ghost" onClick={() => setDemoInactive(!demoInactive)}>{demoInactive ? 'Preview active membership' : 'Preview inactive membership'}</DsButton></div>}
      {(inactive || demoInactive) && <details className="border-b border-ds-border pb-3" open><summary className="ds-label cursor-pointer text-ds-primary">Network membership inactive</summary><div className="mt-2 space-y-2"><p className="ds-body">{access.data?.contractor ? 'Independent Contractor membership is $20/month; eligibility and accepted relationships are still required.' : 'Referral actions require Network access ($10/month or $120/year) and an eligible Provider membership ($25/month or $299.99/year).'} Authorized history and provider information remain available.</p><DsButton disabled={preview.active || !access.data?.canPurchase} onClick={() => { cart.setMembership(access.data?.contractor ? { contractor: true } : { base: !access.data?.baseActive, network: true, baseActive: access.data?.baseActive ?? false, addonActive: false }); cart.open(); }}>Join Our Network</DsButton><p className="ds-support">Adding membership to your cart does not activate access. Checkout remains unavailable.</p></div></details>}
      {preview.active && <p role="status" className="ds-support border-l-2 border-ds-primary bg-ds-sky px-3 py-2">Preview mode — demo data. Accept, Decline, Counter and Message are preview only — nothing is saved, sent or charged.</p>}
      <section className="min-w-0 py-2">
        {listingId ? <MarketplaceListingPage key={listingId} workspaceId={ws} listingId={listingId} back={<div className="portal-toolbar">{listing.fromTrips ? <Link to="/portal/trips" className="text-sm font-semibold text-ds-link underline">← Back to Trips</Link> : <DsButton size="sm" variant="ghost" onClick={() => { setDismissed(listing.id); closeListing(); }}>← Back to Network</DsButton>}</div>} />
        : <>{legacyView && <section aria-label="Linked Network records" className="psv-banner mb-4"><div className="space-y-3"><DsButton size="sm" variant="ghost" onClick={() => setTab(tab)}>Close</DsButton>{legacyView === 'patients' ? <TargetedPatientRequests /> : legacyView === 'payments' ? <><p className="ds-support">Settlement records, holds, disputes and payout state for accepted referrals are in <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p><NetworkPayments operationalOnly /></> : <p className="ds-support">Settlements moved to <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p>}</div></section>}<NetworkBoard tab={tab} onTab={setTab} onListing={openListing} /></>}
      </section>
  </div>;
}
