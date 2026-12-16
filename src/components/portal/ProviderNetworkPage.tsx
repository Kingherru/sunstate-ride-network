import { useRef, useState, type ReactNode } from "react";
import { PageHead } from './PortalShell';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { TargetedPatientRequests } from './TargetedPatientRequests';
import { NetworkPayments } from './NetworkPayments';
import { usePortalPreview } from './preview-data';
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { getNetworkAccess, getNetworkActivityCounts, markNetworkViewRead } from '@/lib/network-access.functions';
import { usePortalQuery } from './preview-data';
import { useTrainingCart } from '@/components/training/TrainingCart';
import { DsButton } from '@/components/ds/controls';
import { ReferralTable, ReferralDirectionTab, useWorkspaceId, type ReferralOpen } from './NetworkLists';
import { ContactSharingDefaults } from './ContactSharing';
import { MarketplaceTrips } from './MarketplaceTrips';
import { MarketplaceListingPage, MarketplaceActivitySection } from './MarketplaceListing';

type Sub = 'offers' | 'activity' | 'completed' | 'patients' | 'payments' | 'settlements';
const SUBS: Sub[] = ['offers', 'activity', 'completed', 'patients', 'payments', 'settlements'];
type Top = 'overview' | 'received' | 'sent';
/** Earlier links (`offers`, `activity`, `completed`, `referrals`, `providers`, …) land on the matching new tab. */
const TOP_ALIASES: Record<string, Top> = { offers: 'received', completed: 'received', referrals: 'received', providers: 'received', patients: 'received', payments: 'received', settlements: 'received', activity: 'sent' };
const LEGACY: Sub[] = ['patients', 'payments', 'settlements'];
const initialTop = (): Top => { if (typeof window === 'undefined') return 'overview'; const v = new URLSearchParams(window.location.search).get('view') ?? ''; return v === 'received' || v === 'sent' ? v : TOP_ALIASES[v] ?? 'overview'; };

/** Provider-to-provider activity stays separate from owned trip operations. */
export function ProviderNetworkPage() {
  const [top, setTop] = useState<Top>(initialTop);
  const router = useRouter();
  // Earlier patient/payment links keep working: the URL, not tab state, decides when their panel shows.
  const view = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; const tab = q['view']; const v = (tab === 'received' || tab === 'sent' || tab === 'overview' ? tab : q['ref'] ?? tab) as Sub; return SUBS.includes(v) ? v : 'offers'; } });
  // The open referral remembers the tab it was opened from so Back restores it.
  const [detail, setDetail] = useState<(ReferralOpen & { tab: Top; origin: Top }) | null>(null), detailRef = useRef(detail);
  detailRef.current = detail;
  const navTop = (t: Top) => { void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, view: t }), resetScroll: false } as any); };
  const changeTop = (t: Top) => { setTop(t); setDismissed(listing.id); if (detailRef.current && detailRef.current.tab !== t) setDetail(null); };
  const openReferral = (r: ReferralOpen) => { const tab: Top = r.source ? 'sent' : 'received'; setDetail({ ...r, tab, origin: top }); if (tab !== top || LEGACY.includes(view)) navTop(tab); };
  const back = () => { const origin = detail?.origin; setDetail(null); if (origin && origin !== top) navTop(origin); };
  // One Marketplace listing by ID, opened in place from Trips, Overview, Marketplace Received or Marketplace Sent.
  const listing = useRouterState({ select: s => { const q = s.location.search as Record<string, unknown>; const id = q['listing']; return { id: typeof id === 'string' && id ? id : null, fromTrips: q['from'] === 'trips' }; } });
  const [dismissed, setDismissed] = useState<string | null>(null);
  const listingId = listing.id && listing.id !== dismissed ? listing.id : null;
  const openListing = (id: string) => { setDismissed(null); setDetail(null); void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, listing: id, from: undefined }), resetScroll: false } as any); };
  const closeListing = () => { void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, listing: undefined, from: undefined }), resetScroll: false } as any); };
  const ws = useWorkspaceId();
  const legacy = top !== 'overview' && LEGACY.includes(view) && !detail;
  const readView: Sub = legacy ? view : top === 'sent' ? 'activity' : 'offers';
  const preview = usePortalPreview(), get = useServerFn(getNetworkAccess), cart = useTrainingCart();
  const access = usePortalQuery({ queryKey: ['network-access'], queryFn: () => get() });
  const inactive = !access.data?.entitled;
  const getCounts = useServerFn(getNetworkActivityCounts), markRead = useServerFn(markNetworkViewRead);
  const counts = usePortalQuery({ queryKey: ['network-view-counts'], queryFn: () => getCounts() });
  const [demoInactive, setDemoInactive] = useState(false), [readError, setReadError] = useState('');
  const badge = (key: string) => counts.data?.[key] || undefined;

  return <div className="portal-compact-module min-w-0 space-y-5">
    <PageHead title="Florida Network" />
    <PortalTabbedLayout label="Network" queryKey="view" value={top} onChange={changeTop} aliases={TOP_ALIASES} options={[{ value: 'overview', label: 'Overview' }, { value: 'received', label: 'Referrals Received', badge: badge('offers') }, { value: 'sent', label: 'Referrals Sent', badge: badge('activity') }]}>
      {preview.active && <div className="portal-toolbar"><DsButton size="sm" variant="ghost" onClick={() => setDemoInactive(!demoInactive)}>{demoInactive ? 'Preview active membership' : 'Preview inactive membership'}</DsButton></div>}
      {(inactive || demoInactive) && <details className="border-b border-ds-border pb-3" open><summary className="ds-label cursor-pointer text-ds-primary">Network membership inactive</summary><div className="mt-2 space-y-2"><p className="ds-body">{access.data?.contractor ? 'Independent Contractor membership is $20/month; eligibility and accepted relationships are still required.' : 'Referral actions require the $10/month Network add-on and an eligible Provider base membership.'} Authorized history and provider information remain available.</p><DsButton disabled={preview.active || !access.data?.canPurchase} onClick={() => { cart.setMembership(access.data?.contractor ? { contractor: true } : { base: !access.data?.baseActive, network: true, baseActive: access.data?.baseActive ?? false, addonActive: false }); cart.open(); }}>Join Our Network</DsButton><p className="ds-support">Adding membership to your cart does not activate access. Checkout remains unavailable.</p></div></details>}
      {preview.active && <p role="status" className="ds-support border-l-2 border-ds-primary bg-ds-sky px-3 py-2">Preview mode — demo data. Accept, Decline, Counter and Message are preview only — nothing is saved, sent or charged.</p>}
      {top !== 'overview' && !detail && !listingId && <div className="portal-toolbar"><DsButton size="sm" variant="ghost" disabled={preview.active || !(counts.data as any)?.[readView]} onClick={async () => { setReadError(''); try { await markRead({ data: { view: readView } }); await counts.refetch(); } catch { setReadError('Network activity could not be marked read.'); } }}>Mark activity as read</DsButton></div>}
      {readError && <p role="alert" className="text-ds-error">{readError}</p>}
      <section className="min-w-0 py-2">
        {listingId ? <MarketplaceListingPage key={listingId} workspaceId={ws} listingId={listingId} back={<div className="portal-toolbar">{listing.fromTrips ? <Link to="/portal/trips" className="text-sm font-semibold text-ds-link underline">← Back to Trips</Link> : <DsButton size="sm" variant="ghost" onClick={closeListing}>← {top === 'overview' ? 'Back to Overview' : top === 'sent' ? 'Back to Referrals Sent' : 'Back to Referrals Received'}</DsButton>}</div>} />
        : top === 'overview' ? <NetworkOverview onTab={navTop} onOpen={openReferral} onListing={openListing} /> : !legacy ? <div className="min-w-0 space-y-5"><ReferralDirectionTab direction={top} detail={detail?.tab === top ? detail : null} onOpen={openReferral} onBack={back} backLabel={detail?.origin === 'overview' ? 'Back to Overview' : top === 'sent' ? 'Back to Referrals Sent' : 'Back to Referrals Received'} />{!(detail?.tab === top) && <MarketplaceActivitySection workspaceId={ws} direction={top} onOpen={openListing} />}</div> : view === 'patients' ? <TargetedPatientRequests /> : view === 'payments' ? <div className="space-y-3"><p className="ds-support">Settlement records, holds, disputes and payout state for accepted referrals are in <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p><NetworkPayments operationalOnly /></div> : <p className="ds-support">Settlements moved to <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p>}
      </section>
    </PortalTabbedLayout>
  </div>;
}

/** Overview: the two recent referral summaries, Marketplace Trips, then contact-sharing defaults. */
function NetworkOverview({ onTab, onOpen, onListing }: { onTab: (t: Top) => void; onOpen: (r: ReferralOpen) => void; onListing: (id: string) => void }) {
  const Card = ({ title, tab, children }: { title: string; tab: Top; children: ReactNode }) => <section className="portal-business-section min-w-0"><div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary">{title}</h2><button type="button" className="text-sm font-semibold text-ds-link underline" onClick={() => onTab(tab)}>View all</button></div><div className="portal-business-body max-h-80 min-w-0 overflow-y-auto">{children}</div></section>;
  const ws = useWorkspaceId();
  return <div className="grid min-w-0 gap-5"><div className="grid min-w-0 gap-5 lg:grid-cols-2"><Card title="Recent referrals received" tab="received"><ReferralTable mode="received" limit={5} onOpen={onOpen} /></Card><Card title="Recent referrals sent" tab="sent"><ReferralTable mode="sent" limit={5} onOpen={onOpen} /></Card></div><MarketplaceTrips workspaceId={ws} onOpen={onListing} /><ContactSharingDefaults workspaceId={ws} /></div>;
}
