import { useRef, useState, type ReactNode } from "react";
import { PageHead } from './PortalShell';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { TargetedPatientRequests } from './TargetedPatientRequests';
import { NetworkPayments } from './NetworkPayments';
import { usePortalPreview } from './preview-data';
import { Link, useRouter } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { getNetworkAccess, getNetworkActivityCounts, markNetworkViewRead } from '@/lib/network-access.functions';
import { usePortalQuery } from './preview-data';
import { useTrainingCart } from '@/components/training/TrainingCart';
import { DsButton } from '@/components/ds/controls';
import { ReferralTable } from './NetworkLists';

type Sub = 'offers' | 'activity' | 'completed' | 'patients' | 'payments' | 'settlements';
const SUBS: Sub[] = ['offers', 'activity', 'completed', 'patients', 'payments', 'settlements'];
const initialSub = (): Sub => { if (typeof window === 'undefined') return 'offers'; const p = new URLSearchParams(window.location.search); const v = (p.get('ref') ?? p.get('view')) as Sub; return SUBS.includes(v) ? v : 'offers'; };
const initialTop = (): 'overview' | 'referrals' => { if (typeof window === 'undefined') return 'overview'; const v = new URLSearchParams(window.location.search).get('view') ?? ''; return SUBS.includes(v as Sub) || v === 'referrals' || v === 'providers' ? 'referrals' : 'overview'; };

/** Provider-to-provider activity stays separate from owned trip operations. */
export function ProviderNetworkPage() {
  const [top, setTop] = useState(initialTop), [view, setView] = useState<Sub>(initialSub);
  const router = useRouter(), pending = useRef<string | null>(null);
  const navTop = (t: typeof top) => { pending.current = t; void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, view: t }), resetScroll: false } as any); };
  const goRef = (v: Sub) => { setView(v); navTop('referrals'); };
  const changeTop = (t: typeof top) => { pending.current = null; setTop(t); };
  const preview = usePortalPreview(), get = useServerFn(getNetworkAccess), cart = useTrainingCart();
  const access = usePortalQuery({ queryKey: ['network-access'], queryFn: () => get() });
  const inactive = !access.data?.entitled;
  const getCounts = useServerFn(getNetworkActivityCounts), markRead = useServerFn(markNetworkViewRead);
  const counts = usePortalQuery({ queryKey: ['network-view-counts'], queryFn: () => getCounts() });
  const [demoInactive, setDemoInactive] = useState(false), [readError, setReadError] = useState('');
  const badge = (key: string) => counts.data?.[key] || undefined;
  const standardReferrals = view === 'offers' || view === 'activity' || view === 'completed';

  return <div className="portal-compact-module min-w-0 space-y-5">
    <PageHead title="Florida Network" />
    <PortalTabbedLayout label="Network" queryKey="view" value={top} onChange={changeTop} aliases={Object.fromEntries(SUBS.map(v => [v, 'referrals' as const]))} options={[{ value: 'overview', label: 'Overview' }, { value: 'referrals', label: 'Referrals', badge: badge('offers') }]}>
      {preview.active && <div className="portal-toolbar"><DsButton size="sm" variant="ghost" onClick={() => setDemoInactive(!demoInactive)}>{demoInactive ? 'Preview active membership' : 'Preview inactive membership'}</DsButton></div>}
      {(inactive || demoInactive) && <details className="border-b border-ds-border pb-3" open><summary className="ds-label cursor-pointer text-ds-primary">Network membership inactive</summary><div className="mt-2 space-y-2"><p className="ds-body">{access.data?.contractor ? 'Independent Contractor membership is $20/month; eligibility and accepted relationships are still required.' : 'Referral actions require the $10/month Network add-on and an eligible Provider base membership.'} Authorized history and provider information remain available.</p><DsButton disabled={preview.active || !access.data?.canPurchase} onClick={() => { cart.setMembership(access.data?.contractor ? { contractor: true } : { base: !access.data?.baseActive, network: true, baseActive: access.data?.baseActive ?? false, addonActive: false }); cart.open(); }}>Join Our Network</DsButton><p className="ds-support">Adding membership to your cart does not activate access. Checkout remains unavailable.</p></div></details>}
      {preview.active && <p role="status" className="ds-support border-l-2 border-ds-primary bg-ds-sky px-3 py-2">Preview mode — demo data. Accept, Decline, Counter and Message are preview only — nothing is saved, sent or charged.</p>}
      {top === 'referrals' && <div className="portal-toolbar"><DsButton size="sm" variant="ghost" disabled={preview.active || !(counts.data as any)?.[view]} onClick={async () => { setReadError(''); try { await markRead({ data: { view } }); await counts.refetch(); } catch { setReadError('Network activity could not be marked read.'); } }}>Mark activity as read</DsButton></div>}
      {readError && <p role="alert" className="text-ds-error">{readError}</p>}
      <section className="min-w-0 py-2">
        {top === 'overview' ? <NetworkOverview onOpen={goRef} /> : standardReferrals ? <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <ReferralPanel title="Referrals Received"><ReferralTable mode="received" /><div className="mt-6 border-t border-ds-border pt-4"><h3 className="ds-label mb-3 uppercase text-ds-primary">Completed Referrals Received</h3><ReferralTable mode="completed_received" /></div></ReferralPanel>
          <ReferralPanel title="Referrals Sent"><ReferralTable mode="sent" /><div className="mt-6 border-t border-ds-border pt-4"><h3 className="ds-label mb-3 uppercase text-ds-primary">Completed Referrals Sent</h3><ReferralTable mode="completed_sent" /></div></ReferralPanel>
        </div> : view === 'patients' ? <TargetedPatientRequests /> : view === 'payments' ? <div className="space-y-3"><p className="ds-support">Settlement records, holds, disputes and payout state for accepted referrals are in <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p><NetworkPayments operationalOnly /></div> : <p className="ds-support">Settlements moved to <Link to="/portal/earnings" search={{ view: 'provider' }} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Provider Earnings &amp; Payments</Link>.</p>}
      </section>
    </PortalTabbedLayout>
  </div>;
}

function ReferralPanel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="portal-business-section min-w-0"><h2 className="portal-business-heading ds-label uppercase">{title}</h2><div className="portal-business-body min-w-0">{children}</div></section>;
}

/** Overview contains only the two recent referral summaries. */
function NetworkOverview({ onOpen }: { onOpen: (v: Sub) => void }) {
  const Card = ({ title, v, children }: { title: string; v: Sub; children: ReactNode }) => <section className="portal-business-section min-w-0"><div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary">{title}</h2><button type="button" className="text-sm font-semibold text-ds-link underline" onClick={() => onOpen(v)}>View all</button></div><div className="portal-business-body max-h-80 min-w-0 overflow-y-auto">{children}</div></section>;
  return <div className="grid min-w-0 gap-5 lg:grid-cols-2"><Card title="Recent referrals received" v="offers"><ReferralTable mode="received" limit={5} /></Card><Card title="Recent referrals sent" v="activity"><ReferralTable mode="sent" limit={5} /></Card></div>;
}
