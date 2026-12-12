import { useRef, useState, type ReactNode } from "react";
import { PageHead } from './PortalShell';
import { ProviderDirectory } from '@/components/network/ProviderDirectory';
import { PortalTabbedLayout } from './PortalTabbedLayout';
import { TargetedPatientRequests } from './TargetedPatientRequests';
import { NetworkPayments } from './NetworkPayments';
import { usePortalPreview } from './preview-data';
import { Link, useRouter } from '@tanstack/react-router';
import {ContractorNetwork} from './ContractorNetwork';
import {ContractorAssignment} from './ContractorAssignment';
import {useServerFn} from '@tanstack/react-start';
import {getNetworkAccess,getNetworkActivityCounts,markNetworkViewRead} from '@/lib/network-access.functions';
import {usePortalQuery} from './preview-data';
import {useTrainingCart} from '@/components/training/TrainingCart';
import {DsButton} from '@/components/ds/controls';
import { NetworkConnections, ReferralTable, TodaysReferredLegs } from './NetworkLists';
import { SegTabs } from './SegTabs';

type Sub = 'offers' | 'activity' | 'completed' | 'connections' | 'contractors' | 'patients' | 'payments' | 'settlements';
const SUBS: Sub[] = ['offers','activity','completed','connections','contractors','patients','payments','settlements'];
const initialSub = (): Sub => { if (typeof window === 'undefined') return 'offers'; const p = new URLSearchParams(window.location.search); const v = (p.get('ref') ?? p.get('view')) as Sub; return SUBS.includes(v) ? v : 'offers'; };
const initialTop = (): 'overview' | 'providers' | 'referrals' => { if (typeof window === 'undefined') return 'overview'; const v = new URLSearchParams(window.location.search).get('view') ?? ''; return v === 'providers' ? 'providers' : SUBS.includes(v as Sub) || v === 'referrals' ? 'referrals' : 'overview'; };

/** Provider-to-provider activity stays separate from owned trip operations. */
export function ProviderNetworkPage() {
  const [top, setTop] = useState(initialTop);
  const [view, setView] = useState<Sub>(initialSub);
  const [origin, setOrigin] = useState<null | { top: 'overview' | 'referrals'; view: Sub }>(null);
  const [providerId, setProviderId] = useState<string | null>(null);
  const router = useRouter(), pending = useRef<string | null>(null);
  const navTop = (t: typeof top) => { pending.current = t; void router.navigate({ to: '.', search: (prev: any) => ({ ...prev, view: t }), resetScroll: false } as any); };
  const goRef = (v: Sub) => { setOrigin({ top: 'overview', view }); setView(v); navTop('referrals'); };
  const goProvider = (id: string) => { setOrigin({ top: top === 'providers' ? 'overview' : top, view }); setProviderId(id); navTop('providers'); };
  const back = () => { if (!origin) return; const o = origin; setView(o.view); setProviderId(null); setOrigin(null); navTop(o.top); };
  const changeTop = (t: typeof top) => { if (pending.current !== t) { setOrigin(null); setProviderId(null); } pending.current = null; setTop(t); };
  const preview = usePortalPreview();
  const get=useServerFn(getNetworkAccess),cart=useTrainingCart();
  const access=usePortalQuery({queryKey:['network-access'],queryFn:()=>get()});
  const inactive=!access.data?.entitled;
  const getCounts=useServerFn(getNetworkActivityCounts),markRead=useServerFn(markNetworkViewRead);
  const counts=usePortalQuery({queryKey:['network-view-counts'],queryFn:()=>getCounts()});
  const [demoInactive,setDemoInactive]=useState(false),[readError,setReadError]=useState('');
  const badge=(key:string)=>counts.data?.[key] || undefined;
  return <div className="min-w-0 space-y-5">
    <PageHead title="Florida Network" />
    <PortalTabbedLayout label="Network" queryKey="view" value={top} onChange={changeTop} aliases={Object.fromEntries(SUBS.map(v => [v, 'referrals' as const]))} options={[{ value: 'overview', label: 'Overview' }, { value: 'providers', label: 'Provider Directory' }, { value: 'referrals', label: 'Referrals', badge: badge('offers') }]}>
    {preview.active&&<div className="portal-toolbar"><DsButton size="sm" variant="ghost" onClick={()=>setDemoInactive(!demoInactive)}>{demoInactive?'Preview active membership':'Preview inactive membership'}</DsButton></div>}
    {(inactive||demoInactive)&&<details className="border-b border-ds-border pb-3" open><summary className="ds-label cursor-pointer text-ds-primary">Network membership inactive</summary><div className="mt-2 space-y-2"><p className="ds-body">{access.data?.contractor?'Independent Contractor membership is $20/month; eligibility and accepted relationships are still required.':'Referral actions require the $10/month Network add-on and an eligible Provider base membership.'} Authorized history and provider information remain available.</p><DsButton disabled={preview.active||!access.data?.canPurchase} onClick={()=>{cart.setMembership(access.data?.contractor?{contractor:true}:{base:!access.data?.baseActive,network:true,baseActive:access.data?.baseActive??false,addonActive:false});cart.open();}}>Join Our Network</DsButton><p className="ds-support">Adding membership to your cart does not activate access. Checkout remains unavailable.</p></div></details>}
    {preview.active && <p role="status" className="ds-support border-l-2 border-ds-primary bg-ds-sky px-3 py-2">Preview mode — demo data. Accept, Decline, Counter and Message are preview only — nothing is saved, sent or charged.</p>}
    {top==='referrals'&&<SegTabs label="Referral views" value={view} onChange={v=>{setView(v as Sub);void router.navigate({to:'.',search:(prev:any)=>({...prev,view:'referrals',ref:v}),resetScroll:false} as any);}} options={[{ value: 'offers', label: 'Referrals Received',badge:badge('offers') }, { value: 'activity', label: 'Referrals Sent',badge:badge('activity') }, { value: 'completed', label: 'Completed' }, { value: 'connections', label: 'Connections' }, { value: 'payments', label: 'Accepted / active',badge:badge('payments') }, { value: 'patients', label: 'Patient requests',badge:badge('patients') }, { value: 'providers', label: 'Provider directory',badge:badge('providers') },{value:'contractors',label:'Contractor connections',badge:badge('contractors')}]} />}
    {top==='referrals'&&<div className="portal-toolbar"><DsButton size="sm" variant="ghost" disabled={preview.active||!(counts.data as any)?.[view]} onClick={async()=>{setReadError('');try{await markRead({data:{view}});await counts.refetch();}catch{setReadError('Network activity could not be marked read.');}}}>Mark activity as read</DsButton></div>}{readError&&<p role="alert" className="text-ds-error">{readError}</p>}
    {preview.active&&top==='referrals'&&view==='contractors'&&<section className="space-y-3"><h2 className="ds-subheading text-ds-primary">Example eligible ambulatory trip assignment</h2><ContractorAssignment tripId="00000000-0000-4000-8000-000000000048" service="ambulatory"/></section>}
    <section className="min-w-0 py-2">
      {origin && top !== 'overview' && <div className="mb-3"><DsButton size="sm" variant="ghost" onClick={back}>← Back to {origin.top === 'overview' ? 'Overview' : 'Referrals'}</DsButton></div>}
      {top === 'overview' ? <NetworkOverview onOpen={goRef} onProvider={goProvider} /> : top === 'providers' ? <ProviderDirectory key={providerId ?? 'all'} initialSelectedId={providerId} providerOperations /> : view === 'offers' ? <ReferralTable mode="received" onProvider={goProvider} /> : view === 'completed' ? <ReferralTable mode="completed" onProvider={goProvider} /> : view === 'connections' ? <NetworkConnections/> : view === 'contractors'?<ContractorNetwork/>: view === 'patients' ? <TargetedPatientRequests /> : view === 'activity' ? <ReferralTable mode="sent" onProvider={goProvider} /> : view === 'payments' ? <div className="space-y-3"><p className="ds-support">Settlement records, holds, disputes and payout state for accepted referrals are in <Link to="/portal/earnings" search={{view:'network'} as never} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Network settlements</Link>.</p><NetworkPayments operationalOnly /></div> : view === 'settlements' ? <p className="ds-support">Settlements moved to <Link to="/portal/earnings" search={{view:'network'} as never} className="font-semibold text-ds-link underline">Earnings &amp; Payments → Network settlements</Link>.</p> : <ProviderDirectory providerOperations />}
    </section>
    </PortalTabbedLayout>
  </div>;
}

/** Compact landing: recent received/sent referrals, connections and suggested providers; each card opens its full list. */
function NetworkOverview({ onOpen, onProvider }: { onOpen: (v: Sub) => void; onProvider: (id: string) => void }) {
  const Card = ({ title, v, children }: { title: string; v?: Sub; children: ReactNode }) => <section className="portal-business-section min-w-0 space-y-2">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary truncate">{title}</h2>{v && <button type="button" className="text-sm font-semibold text-ds-link underline" onClick={() => onOpen(v)}>View all</button>}</div>
    <div className="max-h-80 min-w-0 overflow-y-auto">{children}</div></section>;
  return <div className="grid min-w-0 gap-4 lg:grid-cols-2">
    <Card title="Recent referrals received" v="offers"><ReferralTable mode="received" limit={5} onProvider={onProvider} /></Card>
    <Card title="Recent referrals sent" v="activity"><ReferralTable mode="sent" limit={5} onProvider={onProvider} /></Card>
    <Card title="Today's referred legs"><TodaysReferredLegs /></Card>
    <Card title="Connections" v="connections"><NetworkConnections /></Card>
    <Card title="Completed referrals" v="completed"><ReferralTable mode="completed" limit={5} onProvider={onProvider} /></Card>
    <div className="lg:col-span-2"><Card title="Suggested providers"><ProviderDirectory providerOperations /></Card></div>
  </div>;
}
