import { NotificationIndicator } from './NotificationIndicator';
import { formatUsDate, referralBadges } from '@/lib/trip-form-rules';
import {CheckoutAcknowledgment} from '@/components/payments/CheckoutAcknowledgment';
import {currentCheckoutConsent} from '@/lib/payment-policy';
import {getReferralFundingPreparation} from '@/lib/trip-invoices.functions';
import { StatusPill } from "@/components/ds/status";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DetailPresentation } from './DetailPresentation';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { postToMarketplace } from '@/lib/marketplace.functions';
import { addPreviewPosting } from './marketplace-preview';
import { timeWindow } from '@/lib/marketplace-ranges';
import { toast } from 'sonner';
import { Check, Network, Send, X, MessageSquare, AlertTriangle } from 'lucide-react';
import { DsButton, DsCheckbox, DsField, DsInput, DsSelect, DsTextarea } from '@/components/ds/controls';
import { usePortalQuery, usePortalMutation } from '@/components/portal/preview-data';
import { listNetworkOffers, listNetworkActivity, acceptNetworkOffer, respondNetworkOffer, createNetworkDistribution, sendNetworkWave, getDistributionReadiness, getNetworkSettings, saveNetworkSettings, markNetworkAttention, getOfferHistory, getOfferSafeDetail, removeNetworkDistribution, type NetworkOffer, type OfferSafeDetail } from '@/lib/trip-network.functions';
import { nextRadius, PAYMENT_RESPONSIBILITY_WARNING } from '@/lib/trip-network-rules';
import { DetailOverlayFrame } from './DetailOverlayFrame';
import { useRequestDetails } from './request-detail-context';
import { DetailSection } from './DetailSection';
import {WaveReview} from '@/components/network/WaveReview';
import {readOfferWatermarks,markOffersRead,openOfferConversation} from '@/lib/trip-network.functions';
import { listTripReferralLegs, listDriverSharePartners } from '@/lib/schedule-legs.functions';
import {usePortalPreview} from './preview-data';
import { getPortalPreferences } from '@/lib/portal-preferences.functions';
import {WorkspaceMessaging} from '@/components/messaging/WorkspaceMessaging';
import {recoveryAction} from '@/lib/pilot-completion-rules';
import { Link, useRouteContext } from '@tanstack/react-router';
import { legTimeText } from '@/lib/leg-columns';
import { SplitRoute, SplitHead, SplitGroup } from './SplitView';
import { ReferralLegGrid, ReferralFieldGrid, legAddressLine, legDirectionLabel, referralLegTotals, referralReleased, selectedReferralLegs } from './ReferralLegs';

/** Same-tab link to the business's Directory profile by its permanent display ID; plain text when unknown. */
export function BusinessDirectoryLink({ name, mfn }: { name: string | null | undefined; mfn?: string | null }) {
  const text = name || 'Business unavailable';
  if (!mfn) return <>{text}</>;
  // Directory profiles live in Connections; its Back action returns to this referral.
  return <Link to="/portal/connections" search={{ view: 'add', provider: mfn }} className="text-ds-link underline underline-offset-2" title={`Open ${text} in Connections`}>{text}</Link>;
}

const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const label = (s: string | null | undefined) => (s ?? '').replaceAll('_', ' ');
const NA = (v: unknown, empty = 'Not Provided') => v == null || v === '' ? empty : String(v);
const tierLabel = (t: string | null) => !t || t === 'none' ? 'Not Verified' : t === 'super_verified' ? 'Super Verified' : label(t);
const stageLabel = (m: number | null) => m ? `${m}-mile stage` : 'Not Sent';
function useOfferDetail(offerId: string) {
  const fn = useServerFn(getOfferSafeDetail);
  return usePortalQuery({ queryKey: ['offer-safe-detail', offerId], queryFn: () => fn({ data: { offer_id: offerId } }) });
}
function OfferCardMeta({ offerId }: { offerId: string }) {
  const q = useOfferDetail(offerId); const d = q.data as OfferSafeDetail | undefined;
  if (!d) return null;
  return <p className="ds-support text-ds-muted">{stageLabel(d.distribution_stage_miles)} · {tierLabel(d.verification_tier)}{d.latest_negotiation ? ` · Latest: ${d.latest_negotiation.side} ${label(d.latest_negotiation.action)}${d.latest_negotiation.amount_cents ? ` ${money(d.latest_negotiation.amount_cents)}` : ''}` : ' · No negotiation'}</p>;
}
function useRefreshNetwork() {
  const qc = useQueryClient();
  return () => ['network-offers', 'network-activity', 'reservations-by-state', 'day-reservations', 'schedule-board', 'request-overlay'].forEach(key => qc.invalidateQueries({ queryKey: [key] }));
}
export function OfferResponse({ offer, source = false, onClose, actionsDisabled = false, inline = false, backLabel = 'Back to referrals', markRead = true, compact = false }: { offer: NetworkOffer; source?: boolean; onClose: () => void; actionsDisabled?: boolean; inline?: boolean; compact?: boolean; backLabel?: string; /** False while a split view shows this record only because it is first in the list. */ markRead?: boolean }) {
  const accept = useServerFn(acceptNetworkOffer), respond = useServerFn(respondNetworkOffer), remove = useServerFn(removeNetworkDistribution);
  const refresh = useRefreshNetwork();
  const historyFn=useServerFn(getOfferHistory);
  const clock = usePortalQuery({ queryKey: ['portal-preferences'], queryFn: () => getPortalPreferences() }).data?.schedule_clock === '24' ? '24' as const : '12' as const;
  const history=usePortalQuery({queryKey:['offer-history',offer.id],queryFn:()=>historyFn({data:{offer_id:offer.id}})});
  const safe = useOfferDetail(offer.id); const sd = safe.data as OfferSafeDetail | undefined;
  const preview=usePortalPreview(),mark=useServerFn(markOffersRead),openConversation=useServerFn(openOfferConversation),qc=useQueryClient();
  const readRevision=useRef<number|null>(null);
  const [conversation,setConversation]=useState<{conversationId:string;workspaceId:string}|null>(null),[messageBusy,setMessageBusy]=useState(false);
  useEffect(()=>{if(!markRead||preview.active||!sd?.activity_revision||readRevision.current===sd.activity_revision)return;readRevision.current=sd.activity_revision;mark({data:{items:[{id:offer.id,revision:sd.activity_revision}]}}).then(()=>qc.invalidateQueries({queryKey:['offer-watermarks']})).catch(()=>{readRevision.current=null;toast.error('Offer loaded, but read marker was not saved.');});},[sd?.activity_revision,offer.id,preview.active,mark,qc,markRead]);
  const can = actionsDisabled ? { accept: false, counter: false, decline: false } : sd?.actions ?? { accept: false, counter: false, decline: false };
  const [mode, setMode] = useState<'review' | 'counter' | 'decline' | 'revise' | 'accept'>('review');
  const [amount, setAmount] = useState(String(offer.amount_cents / 100));
  const [note, setNote] = useState('');
  const [expires, setExpires] = useState('');
  const [reason, setReason] = useState('');
  const [removeBusy, setRemoveBusy] = useState(false);
  const m = usePortalMutation({ mutationFn: async (action: 'accept' | 'counter' | 'decline' | 'revise' | 'reject_counter') => {
    if(action==='accept'&&!sd?.offer_version)throw new Error('Review the latest offer before accepting.');
    const r = action === 'accept' ? await accept({ data: { offer_id: offer.id, approve_counter: source,amount_cents:offer.amount_cents,offer_version:sd?.offer_version??'' } }) : await respond({ data: { offer_id: offer.id, action, ...(action === 'counter' || action === 'revise' ? { amount_cents: Math.round(Number(amount) * 100), expires_at: new Date(expires).toISOString() } : {}), business_note: note || undefined, reason: (reason || undefined) as 'no_availability' | 'outside_service_area' | 'distance' | 'payment_too_low' | 'other' | undefined } });
    if (!r.ok) throw new Error(r.error || 'This offer is no longer available');
  }, onSuccess: () => { toast.success('Offer response recorded.'); refresh(); onClose(); }, onError: (e: Error) => toast.error(e.message) });
  const removeReferral = async () => {
    if (preview.active) { toast.info('Preview only — no referral was removed.'); return; }
    if (!window.confirm('Remove this pending direct referral? Awarded or completed referrals cannot be removed.')) return;
    setRemoveBusy(true);
    try { await remove({ data: { distributionId: offer.distribution_id } }); toast.success('Direct referral removed.'); refresh(); onClose(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Referral could not be removed.'); }
    finally { setRemoveBusy(false); }
  };
  const providerId = source ? sd?.receiver_mfn_id ?? offer.receiver_mfn_id : sd?.sender_mfn_id ?? offer.sender_mfn_id ?? offer.source_mfn_id;
  const offeredIds = new Set((offer.referral_legs ?? []).map(l => l.id));
  const selectedLegs = selectedReferralLegs(compact ? (sd?.referral_legs ?? offer.referral_legs ?? []).filter(l => offeredIds.has(l.id)) : sd?.referral_legs ?? offer.referral_legs), totals = referralLegTotals(sd?.referral_legs ?? offer.referral_legs, offer.estimated_miles, clock);
  const selectionLabel = selectedLegs.length ? selectedLegs.map(l => `leg ${l.number} of ${l.legCount}`).join(', ') : 'offered legs';
  const body = <div className="space-y-5">
      {backLabel && <DsButton variant="ghost" size="sm" onClick={onClose}>← {backLabel}</DsButton>}
      {compact && <SplitHead title={sd?.sender_business || sd?.receiver_business || providerId || "Provider"} eyebrow={`${offer.mfn_id} · ${selectionLabel}`} sub={`${label(sd?.trip_type ?? offer.trip_type)} · ${label(sd?.transport_type ?? offer.transport_type ?? offer.service_type)}`} />}
      <details open={!compact}><summary className="ds-label">Provider and referral fields</summary><DetailSection title="Provider and referral"><ReferralFieldGrid label="Referral details" fields={[
        ['Original provider ID', <span className="font-mono">{offer.source_mfn_id || 'Not recorded'}</span>],
        ['Referral ID', <span className="font-mono">{sd?.offer_mfn_id ?? offer.mfn_id ?? 'Not recorded'}</span>],
        ['Sender', <>{sd?.sender_business ? <BusinessDirectoryLink name={sd.sender_business} mfn={sd.sender_mfn_id} /> : preview.active && source ? 'Your provider workspace' : 'Name not recorded'}<span className="ds-caption block font-mono">{sd?.sender_mfn_id ?? offer.sender_mfn_id ?? offer.source_mfn_id ?? 'ID not recorded'}</span></>],
        ['Receiver', <><span className="block">{sd?.receiver_business ?? offer.receiver_business ?? (preview.active ? 'Sunshine Coast Transport (Demo)' : source ? 'Selected provider' : 'Your provider workspace')}</span><span className="ds-caption block font-mono">{sd?.receiver_mfn_id ?? offer.receiver_mfn_id ?? 'ID not recorded'}</span></>],
        ['Status', label(sd?.status ?? offer.status)],
        ['Trip type', (sd?.trip_type ?? offer.trip_type) ? label(sd?.trip_type ?? offer.trip_type) : 'Not recorded'],
        ['Transportation type', (sd?.transport_type ?? offer.transport_type ?? (offer.service_type || offer.capability)) ? label(sd?.transport_type ?? offer.transport_type ?? (offer.service_type || offer.capability)) : 'Not recorded'],
        ['Selected legs', selectedLegs.length ? selectedLegs.map(l => legDirectionLabel(l)).join('; ') : 'Not recorded'],
        ['Referral date and pickup time', totals.dateTime],
        ['Appointment', totals.appointment],
        ['Mileage', totals.mileage],
        ['Offer', <><span className="portal-money font-semibold">{money(offer.amount_cents)}</span>{(sd?.original_offer_cents ?? offer.original_offer_cents) != null && <span className="ds-caption block">Original {money((sd?.original_offer_cents ?? offer.original_offer_cents) as number)}</span>}</>],
        ['Offer expires', new Date(offer.expires_at).toLocaleString()],
      ]} /></DetailSection></details>
      {compact && <p className="ds-support">{selectedLegs.length ? `Offered selection: ${selectionLabel}` : 'Offered leg identity not recorded'} · Passenger identity stays private until accepted.</p>}
      <DetailSection tone="trip" title="Selected booking legs">{compact ? selectedLegs.map(l => <SplitRoute key={l.id} title={legDirectionLabel(l)} stops={[{ label: `Pickup · ${l.date} · ${legTimeText(l.pickupTime, clock)}`, value: [legAddressLine(l.pickup), l.pickup.street ? l.pickup.unit : null].filter(Boolean).join(", ") }, { label: `Drop-off · ${legTimeText(l.estimatedDropoffTime, clock)} · Appointment ${legTimeText(l.appointmentTime, clock)}`, value: [legAddressLine(l.dropoff), l.dropoff.street ? l.dropoff.unit : null].filter(Boolean).join(", ") }]} note={`Leg mileage: ${l.estimatedMiles ?? "Not recorded"}`} />) : <ReferralLegGrid tableId={`referral-detail-legs-${source ? 'sent' : 'received'}`} clock={clock} released={referralReleased(source, sd?.status ?? offer.status)} legs={sd?.referral_legs ?? offer.referral_legs} />}<p className="ds-support mt-3">Local timezone: {sd?.pickup_timezone ?? 'Timezone review required'} · Capability: {offer.capability}</p></DetailSection>
      {compact && selectedLegs[0] && <SplitGroup title="Other original legs"><p className="ds-support">Other legs are not part of this offer. Their addresses, times, passenger information and assignment details are not loaded here.</p>{Array.from({length:selectedLegs[0].legCount},(_,i)=>i+1).filter(n=>!selectedLegs.some(l=>l.number===n)).map(n=><p key={n} className="ds-body">Leg {n} of {selectedLegs[0]!.legCount} · Not offered</p>)}</SplitGroup>}
      <DetailSection tone="payment" title="Negotiated Payment"><dl className="grid gap-3 grid-cols-1 sm:grid-cols-2 ds-body [&_dt]:font-bold [&_dt]:text-ds-primary"><dt>{["accepted", "completed"].includes(sd?.status ?? offer.status) ? "Accepted offer" : "Current offer"}</dt><dd className="ds-money"><span className={`portal-money ${["accepted", "completed"].includes(sd?.status ?? offer.status) ? "psv-accepted" : ""}`}>{money(offer.amount_cents)}</span></dd><dt>Original Offer</dt><dd className="portal-money">{money(sd?.original_offer_cents ?? offer.original_offer_cents ?? offer.amount_cents)}</dd>{sd && <><dt>2% Network fee (sender)</dt><dd className="portal-money">{money(sd.network_fee_cents)}</dd><dt>Processing fee</dt><dd>{sd.processing_fee_rule}</dd><dt>Sender total before processing</dt><dd className="portal-money">{money(sd.sender_total_before_processing_cents)}</dd></>}<dt>Expires</dt><dd className="font-bold">{new Date(offer.expires_at).toLocaleString()}</dd>{sd?.viewer === 'sender' && <><dt>Payment responsibility</dt><dd>{sd.payment_ack_at ? `Acknowledged ${new Date(sd.payment_ack_at).toLocaleString()}` : 'Not Provided'}</dd></>}</dl></DetailSection>
      <p className="ds-body rounded-ds-sm ds-status-yellow px-3 py-2 font-semibold">{PAYMENT_RESPONSIBILITY_WARNING}</p>
      {sd&&<DetailSection title={`Message ${source?'receiving':'sending'} provider`}>{sd.pilot_reason&&<p className="ds-status-yellow p-2">{sd.pilot_reason}</p>}<DsButton variant="secondary" disabled={!sd.can_message||messageBusy} title={!sd.can_message?'Workspace messaging permission required':undefined} onClick={async()=>{if(preview.active){setConversation({conversationId:'demo-p1',workspaceId:'preview-ws'});return;}setMessageBusy(true);try{setConversation(await openConversation({data:{offerId:offer.id}}));}catch(e){toast.error(e instanceof Error?e.message:'Conversation unavailable.');}finally{setMessageBusy(false);}}}>Message {source?'Provider':'Sender'}</DsButton>{conversation&&<WorkspaceMessaging mode="portal" workspaceId={conversation.workspaceId} initialConversationId={conversation.conversationId}/>}<p className="ds-support mt-3">{recoveryAction(sd.events.at(-1)?.event_type??sd.status)}</p></DetailSection>}
      <p className="ds-support text-ds-muted">Passenger identity and exact trip details remain protected until assignment.</p>
      <DetailSection tone="notes" title="Negotiation History"><div className="space-y-2">{(history.data??[]).length ? (history.data??[]).map(h=><div className="border-b border-ds-border pb-2 ds-support" key={h.id}><p><strong>{h.actor_business ?? (h.side === 'provider' ? 'Receiving provider' : 'Sending provider')}</strong>{h.actor_mfn_id ? ` · ${h.actor_mfn_id}` : ''}</p><p>{label(h.action)}{h.amount_cents ? <> · <span className="portal-money">{money(h.amount_cents)}</span></> : ''} · {new Date(h.created_at).toLocaleString()}</p>{h.reason && <p>Decline reason: {label(h.reason)}</p>}<p>{h.business_note || 'No business note.'}</p></div>) : <p className="ds-support">No negotiation events recorded.</p>}</div></DetailSection>
      {mode === 'review' ? <div className="flex flex-wrap gap-2 border-t-2 border-ds-primary/20 pt-4">
        {can.accept && <DsButton disabled={m.isPending || (compact && !selectedLegs.length)} onClick={() => { if (preview.active) { setMode('accept'); return; } if (confirm(source ? 'Approve this counteroffer and reserve the trip?' : 'Accept this compensation and reserve the trip for your business?')) m.mutate('accept'); }}><Check className="size-4" />{`${source ? 'Accept counteroffer for' : 'Accept'} ${selectionLabel}`}</DsButton>}
        {can.counter && <DsButton disabled={compact && !selectedLegs.length} variant="secondary" onClick={() => setMode(source ? 'revise' : 'counter')}><MessageSquare className="size-4" />{source ? offer.status === 'countered' ? 'Revise counteroffer' : 'Edit offer' : 'Counter offer'}</DsButton>}
        {source && sd?.referral_mode === 'directed' && !sd.accepted && ['ready','offers_sent','negotiating','needs_attention'].includes(sd.distribution_status) && <DsButton variant="ghost" className="!text-ds-error border border-ds-error" disabled={removeBusy} onClick={removeReferral}><X className="size-4" />{removeBusy ? 'Removing…' : 'Remove referral'}</DsButton>}
        {can.decline && <DsButton disabled={compact && !selectedLegs.length} variant="ghost" className="!text-ds-error border border-ds-error" onClick={() => setMode('decline')}><X className="size-4" />{source ? 'Decline counteroffer' : 'Decline'}</DsButton>}
        {sd && !can.accept && !can.counter && !can.decline && <p className="ds-support text-ds-muted">No actions are available for this offer right now.</p>}
      </div> : mode === 'accept' ? <section className="space-y-4 border-t border-ds-border pt-4"><h3 className="ds-label text-ds-primary">Review acceptance — preview only</h3><p className="ds-body">{money(offer.amount_cents)} · {offer.pickup_area} → {offer.destination_area}</p><p className="ds-support">No reservation, assignment or payment will be created.</p><DsButton disabled>Confirm acceptance unavailable</DsButton><DsButton variant="ghost" onClick={()=>setMode('review')}>Back to offer</DsButton></section> : <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (preview.active) return; m.mutate(mode === 'decline' && source ? 'reject_counter' : mode === 'decline' ? 'decline' : mode); }}>
        {mode !== 'decline' ? <><DsField label="Proposed amount ($)">{p => <DsInput {...p} type="number" min="0.01" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} />}</DsField><DsField label="Offer expiration">{p => <DsInput {...p} type="datetime-local" required value={expires} onChange={e => setExpires(e.target.value)} />}</DsField></> : !source && <DsField label="Decline reason">{p => <DsSelect {...p} required value={reason} onChange={e => setReason(e.target.value)}><option value="" disabled>Select a reason</option><option value="no_availability">No availability</option><option value="outside_service_area">Outside service area</option><option value="distance">Distance</option><option value="payment_too_low">Payment too low</option><option value="other">Other</option></DsSelect>}</DsField>}
        <DsField label="Business note (optional)" hint="Do not include passenger, medical or payer information.">{p => <DsTextarea {...p} maxLength={300} value={note} onChange={e => setNote(e.target.value)} />}</DsField>
        <div className="flex flex-wrap gap-2"><DsButton disabled={preview.active || m.isPending} type="submit"><Send className="size-4" />{preview.active ? "Response unavailable in preview" : "Submit response"}</DsButton><DsButton variant="ghost" type="button" onClick={()=>setMode('review')}>Back to offer</DsButton></div>
      </form>}
    </div>;
  if (inline) return <section className="portal-business-section min-w-0" data-referral-detail aria-label="Direct referral details"><div className="portal-business-heading"><h2 className="ds-label uppercase text-ds-primary">Direct referral</h2><p className="ds-support">Provider ID <span className="font-mono font-semibold text-ds-primary">{providerId || 'Not Available'}</span></p></div><div className="portal-business-body min-w-0"><DetailPresentation>{body}</DetailPresentation></div></section>;
  return <DetailOverlayFrame title="Direct referral" idLabel={providerId} onClose={onClose}>{body}</DetailOverlayFrame>;
}
export function ProviderNetworkOffers({actionsDisabled = false,pendingOnly=false,compact=false}: {actionsDisabled?: boolean;pendingOnly?:boolean;compact?:boolean} = {}) {
  const list = useServerFn(listNetworkOffers);
  const q = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => list() });
  const [review, setReview] = useState<NetworkOffer | null>(null);
  const read=useServerFn(readOfferWatermarks),mark=useServerFn(markOffersRead),preview=usePortalPreview();
  const visible=(q.data??[]).filter(o=>!pendingOnly || ['pending','countered','revised'].includes(o.status) && Date.parse(o.expires_at)>Date.now());
  const ids=visible.map(o=>o.id);
  const watermarks=usePortalQuery({queryKey:['offer-watermarks',ids],queryFn:()=>read({data:{ids}}),enabled:ids.length>0});
  const markAll=usePortalMutation({mutationFn:()=>mark({data:{items:(watermarks.data??[]).map(s=>({id:s.id,revision:s.revision}))}}),onSuccess:()=>watermarks.refetch(),onError:(e:Error)=>toast.error(e.message)});
  if (compact) return <div className="space-y-1" data-compact-offers>
    {!!q.error && <p role="alert" className="text-ds-error ds-support">Could not load offers.</p>}
    {visible.map(o => { const w = watermarks.data?.find(s=>s.id===o.id); return <div key={o.id} data-compact-trip className="trip-compact-row" role="button" tabIndex={0} aria-label={`Review offer ${o.mfn_id}`} onClick={e => { if (!(e.target as HTMLElement).closest('button')) setReview(o); }} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setReview(o); } }}>
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><span className="ds-label text-ds-primary">Passenger protected until accepted</span>{referralBadges({direction:'received',unread:w ? w.unread : null,status:o.status}).map(b=><span key={b} data-trip-badge={b} className={`trip-mini-badge ${b==='Unread'||b==='Unconfirmed'?'ds-status-yellow':'bg-ds-sky text-ds-primary'}`}>{b}</span>)}</div>
        <p className="ds-support trip-card-date">{formatUsDate(o.pickup_date)}</p><p className="ds-support trip-card-route">{o.pickup_area} → {o.destination_area}</p></div>
      <button type="button" className="trip-compact-action" onClick={() => setReview(o)}>Review Offer</button>
    </div>; })}
    {review && <OfferResponse offer={review} actionsDisabled={actionsDisabled} onClose={() => setReview(null)} />}
  </div>;
  return <div className="space-y-4">
    <DsButton variant="secondary" disabled={preview.active||!watermarks.data?.some(s=>s.unread)||markAll.isPending} onClick={()=>markAll.mutate()}>Mark visible offers as read</DsButton>
    {q.isLoading && <p className="ds-body">Loading offers…</p>}
    {!!q.error && <p role="alert" className="text-ds-error">Could not load offers.</p>}
    {!q.isLoading && !q.error && !q.data?.length && <p className="ds-body text-ds-muted py-6">No offers addressed to your business yet.</p>}
    <div className="divide-y divide-ds-border">{visible.map(o => <article key={o.id} role="button" tabIndex={0} aria-label={`Review offer ${o.mfn_id}`} onClick={e => { if (!(e.target as HTMLElement).closest('button')) setReview(o); }} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setReview(o); } }} className="cursor-pointer min-w-0 bg-ds-surface py-5 space-y-3 focus-visible:outline-2 focus-visible:outline-ds-focus">
      <div className="flex flex-wrap justify-between gap-2"><span className="font-mono ds-support">{o.mfn_id}</span>{(preview.active||watermarks.data?.find(s=>s.id===o.id)?.unread)&&<span className="inline-flex items-center gap-1.5"><NotificationIndicator label="Unread or changed offer" /><span data-overflow-text className="ds-support">Unread / changed</span></span>}<span className="ds-label uppercase text-ds-primary">{label(o.status)}</span></div>
      <h3 className="ds-subheading text-ds-primary">{o.pickup_area} → {o.destination_area}</h3>
      <p className="ds-support font-mono">{o.source_mfn_id}</p><p className="ds-body">{o.pickup_date} · {o.pickup_time.slice(0,5)} · {label(o.trip_type)}</p>
      <p className="ds-body">{label(o.service_type)} · {o.capability}{` · ${o.estimated_miles != null ? `Approximate route: ${o.estimated_miles} miles` : 'Service area match'}`}</p>
      <OfferCardMeta offerId={o.id} />
      {'match_explanation'in o&&Array.isArray(o.match_explanation)&&<p className="ds-support">{o.match_explanation.filter((x:unknown)=>typeof x==='string').join(' · ')}</p>}
      <div className="flex justify-between gap-3"><strong className="ds-body"><span className="portal-money">{money(o.amount_cents)}</span></strong><span className="ds-support text-ds-muted">{Math.max(0, Math.ceil((Date.parse(o.expires_at)-Date.now())/3600000))} hours remaining</span></div>
      <p className="ds-support">Respond by {new Date(o.expires_at).toLocaleString()}</p>
      <DsButton variant="secondary" onClick={() => setReview(o)}>Review offer</DsButton>
    </article>)}</div>
    {review && <OfferResponse offer={review} actionsDisabled={actionsDisabled} onClose={() => setReview(null)} />}
  </div>;
}
export function DistributionActivity({ admin = false,pendingOnly=false,compact=false }: { admin?: boolean;pendingOnly?:boolean;compact?:boolean }) {
  const [openDist, setOpenDist] = useState<string | null>(null);
  const openDetails = useRequestDetails();
  const list = useServerFn(listNetworkActivity), send = useServerFn(sendNetworkWave);
  const q = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => list() });
  // Kept for this tab only so browser Back from a Directory profile restores the same filtered list (no record data stored).
  const [filter, setFilterState] = useState('all');
  useEffect(() => { try { const v = sessionStorage.getItem('network-activity-filter'); if (v) setFilterState(v); } catch { /* optional */ } }, []);
  const setFilter = (v: string) => { setFilterState(v); try { sessionStorage.setItem('network-activity-filter', v); } catch { /* optional */ } };
  const ownMfn = (useRouteContext({ strict: false }) as { access?: { primary?: { mfn_id?: string | null } | null } }).access?.primary?.mfn_id ?? null;
  const [review, setReview] = useState<NetworkOffer | null>(null);
  const refresh = useRefreshNetwork();
  const attentionFn=useServerFn(markNetworkAttention);
  const attention=usePortalMutation({mutationFn:()=>attentionFn(),onSuccess:()=>{refresh();toast.success('Attention status recorded.');},onError:(e:Error)=>toast.error(e.message)});
  const m = usePortalMutation({ mutationFn: (id: string) => send({ data: { distribution_id: id } }), onSuccess: r => { toast.success(`${r.radius}-mile wave sent to ${r.recipients} eligible businesses.`); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const shownDists = (q.data ?? []).filter(d => (!pendingOnly || !d.offers.some(o=>o.status==='accepted') && ['ready','offers_sent','negotiating','needs_attention'].includes(d.status)) && (filter==='all' || d.status===filter));
  const distBody = (d: (typeof shownDists)[number]) => <div className="space-y-4 mt-4"><p className="ds-body">{d.source_business ? <BusinessDirectoryLink name={d.source_business} mfn={ownMfn} /> : 'Public request'} · {d.source_mfn_id} · <span className="portal-money">{money(d.amount_cents)}</span> · {d.pickup_date} {d.pickup_time}</p>
        {(d.request_id || d.trip_id) && <DsButton variant="ghost" onClick={() => openDetails({ kind: d.request_id ? 'request' : 'trip', id: d.request_id || d.trip_id || '' })}>View request details</DsButton>}
        {d.can_manage&&<WaveReview distributionId={d.id}/>}
        {admin && d.can_manage && d.status==='needs_attention' && <DsButton variant="secondary" disabled={attention.isPending} onClick={()=>attention.mutate()}><AlertTriangle className="size-4"/>Record attention alert</DsButton>}
        <div className="ds-support space-y-2">{d.waves.map(w => <p key={w.id}>{w.radius_miles}-mile wave · {new Date(w.sent_at).toLocaleString()} · {d.offers.filter(o => o.wave_id===w.id).length} recipients</p>)}</div>
        <h3 className="ds-label text-ds-primary">Offers</h3>
        {d.offers.map(o => <div key={o.id} className="flex flex-wrap justify-between gap-2 border-t border-ds-border py-2 ds-body"><span>{o.mfn_id} · <span className="portal-money">{money(o.amount_cents)}</span> · {label(o.status)}</span>{o.status==='countered' && d.can_manage && <DsButton size="sm" variant="secondary" onClick={() => setReview({ ...o, source_mfn_id: d.source_mfn_id, pickup_area: d.pickup_area, destination_area: d.destination_area, pickup_date: d.pickup_date, pickup_time: d.pickup_time, capability: d.capability })}>Review counteroffer</DsButton>}</div>)}
        <h3 className="ds-label text-ds-primary">Negotiation history</h3>{d.negotiations.map(n => <p className="ds-support" key={n.id}>{n.side} · {label(n.action)}{n.amount_cents ? <> · <span className="portal-money">{money(n.amount_cents)}</span></> : ''} · {n.business_note || '—'} · {new Date(n.created_at).toLocaleString()}</p>)}
        <h3 className="ds-label text-ds-primary">Audit history</h3>{d.events.map(e => <p className="ds-support" key={e.id}>{label(e.event_type)} · {e.actor_mfn_id || 'System'} · {new Date(e.created_at).toLocaleString()}</p>)}
      </div>;
  if (compact) { const opened = shownDists.find(d => d.id === openDist); return <div className="space-y-1" data-compact-distributions>
    {!!q.error && <p role="alert" className="text-ds-error ds-support">Could not load network activity.</p>}
    {shownDists.map(d => <div key={d.id} data-compact-trip className="trip-compact-row" role="button" tabIndex={0} aria-label={`Open sent referral ${d.mfn_id}`} onClick={e => { if (!(e.target as HTMLElement).closest('button')) setOpenDist(d.id); }} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setOpenDist(d.id); } }}>
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><span className="ds-label text-ds-primary">{d.mfn_id}</span>{referralBadges({direction:'sent',status:d.status}).map(b=><span key={b} data-trip-badge={b} className={`trip-mini-badge ${b==='Unconfirmed'?'ds-status-yellow':'bg-ds-sky text-ds-primary'}`}>{b}</span>)}{d.status==='needs_attention'&&<span className="trip-mini-badge ds-status-red">Needs attention</span>}</div>
        <p className="ds-support trip-card-date">{formatUsDate(d.pickup_date)}</p><p className="ds-support trip-card-route">{d.pickup_area} → {d.destination_area}</p></div>
      <button type="button" className="trip-compact-action" onClick={() => setOpenDist(d.id)}>Open</button>
    </div>)}
    {opened && <DetailOverlayFrame title={`Sent referral ${opened.mfn_id}`} onClose={() => setOpenDist(null)}>{distBody(opened)}</DetailOverlayFrame>}
    {review && <OfferResponse source offer={review} onClose={() => setReview(null)} />}
  </div>; }
  return <div className="space-y-4">
    <DsField label="Distribution status">{p => <DsSelect {...p} className="max-w-sm" value={filter} onChange={e => setFilter(e.target.value)}>{['all','ready','offers_sent','negotiating','provider_selected','needs_attention','closed','unavailable'].map(s => <option value={s} key={s}>{label(s)}</option>)}</DsSelect>}</DsField>
    {!!q.error && <p role="alert" className="text-ds-error">Could not load network activity.</p>}
    {!q.isLoading && !q.data?.length && <p className="ds-body text-ds-muted">No controlled distributions yet.</p>}
    {(q.data ?? []).filter(d => (!pendingOnly || !d.offers.some(o=>o.status==='accepted') && ['ready','offers_sent','negotiating','needs_attention'].includes(d.status)) && (filter==='all' || d.status===filter)).map(d => <details key={d.id} className="min-w-0 border-b border-ds-border bg-ds-surface py-5" onClick={e => { if ((e.target as HTMLElement).closest('button, input, select, textarea, summary')) return; if (d.request_id || d.trip_id) openDetails({ kind: d.request_id ? 'request' : 'trip', id: d.request_id || d.trip_id || '' }); }}>
      <summary className="cursor-pointer ds-body font-semibold text-ds-primary">{d.status==='needs_attention' && <AlertTriangle className="inline size-4 mr-2 text-ds-error" />}{d.mfn_id} · {d.pickup_area} → {d.destination_area} · {label(d.status)}</summary>
      <DsButton variant="ghost" size="sm" className="mt-2" onClick={e => { const details = e.currentTarget.closest('details'); if (details) details.open = !details.open; }}>Distribution actions and history</DsButton>
      <div className="space-y-4 mt-4"><p className="ds-body">{d.source_business ? <BusinessDirectoryLink name={d.source_business} mfn={ownMfn} /> : 'Public request'} · {d.source_mfn_id} · <span className="portal-money">{money(d.amount_cents)}</span> · {d.pickup_date} {d.pickup_time}</p>
        {(d.request_id || d.trip_id) && <DsButton variant="ghost" onClick={() => openDetails({ kind: d.request_id ? 'request' : 'trip', id: d.request_id || d.trip_id || '' })}>View request details</DsButton>}
        {d.can_manage&&<WaveReview distributionId={d.id}/>}
        {admin && d.can_manage && d.status==='needs_attention' && <DsButton variant="secondary" disabled={attention.isPending} onClick={()=>attention.mutate()}><AlertTriangle className="size-4"/>Record attention alert</DsButton>}
        <div className="ds-support space-y-2">{d.waves.map(w => <p key={w.id}>{w.radius_miles}-mile wave · {new Date(w.sent_at).toLocaleString()} · {d.offers.filter(o => o.wave_id===w.id).length} recipients</p>)}</div>
        <h3 className="ds-label text-ds-primary">Offers</h3>
        {d.offers.map(o => <div key={o.id} className="flex flex-wrap justify-between gap-2 border-t border-ds-border py-2 ds-body"><span>{o.mfn_id} · <span className="portal-money">{money(o.amount_cents)}</span> · {label(o.status)}</span>{o.status==='countered' && d.can_manage && <DsButton size="sm" variant="secondary" onClick={() => setReview({ ...o, source_mfn_id: d.source_mfn_id, pickup_area: d.pickup_area, destination_area: d.destination_area, pickup_date: d.pickup_date, pickup_time: d.pickup_time, capability: d.capability })}>Review counteroffer</DsButton>}</div>)}
        <h3 className="ds-label text-ds-primary">Negotiation history</h3>{d.negotiations.map(n => <p className="ds-support" key={n.id}>{n.side} · {label(n.action)}{n.amount_cents ? <> · <span className="portal-money">{money(n.amount_cents)}</span></> : ''} · {n.business_note || '—'} · {new Date(n.created_at).toLocaleString()}</p>)}
        <h3 className="ds-label text-ds-primary">Audit history</h3>{d.events.map(e => <p className="ds-support" key={e.id}>{label(e.event_type)} · {e.actor_mfn_id || 'System'} · {new Date(e.created_at).toLocaleString()}</p>)}
      </div>
    </details>)}
    {review && <OfferResponse source offer={review} onClose={() => setReview(null)} />}
  </div>;
}
/** React events bubble through portals, so the form is an explicit boundary: a clickable trip row never sees its clicks or keys. */
const stopRowEvent = (e: { stopPropagation: () => void }) => e.stopPropagation();
/** `legIds`/`partnerName` prefill the same reviewed referral for one Schedule leg; sending still needs the manual confirmation below. */
export function ShareTripControl({ requestId, tripId, legIds, partnerName, partnerWorkspaceId, defaultOpen = false, onClosed }: { requestId?: string; tripId?: string; legIds?: string[]; partnerName?: string; partnerWorkspaceId?: string; defaultOpen?: boolean; onClosed?: () => void }) {
  const [open, setOpenState] = useState(defaultOpen);
  const setOpen = (v: boolean) => { setOpenState(v); if (!v) onClosed?.(); };
  const [amount, setAmount] = useState(''), [expires, setExpires] = useState('');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [referralMode, setReferralMode] = useState<'directed' | 'marketplace' | 'broad'>('directed');
  const [receiver, setReceiver] = useState(partnerWorkspaceId ?? '');
  const feeReview = useServerFn(getReferralFundingPreparation);
  const [funding, setFunding] = useState<Awaited<ReturnType<typeof getReferralFundingPreparation>> | null>(null);
  const ready = useServerFn(getDistributionReadiness), create = useServerFn(createNetworkDistribution), send = useServerFn(sendNetworkWave);
  const refresh = useRefreshNetwork();
  const legsFn = useServerFn(listTripReferralLegs), partnersFn = useServerFn(listDriverSharePartners);
  const legsQ = usePortalQuery({ queryKey: ['referral-legs', tripId], queryFn: () => legsFn({ data: { tripId: tripId! } }), enabled: open && !!tripId });
  const [picked, setPicked] = useState<string[] | null>(legIds ?? null);
  type RefLeg = { id: string; key: string; seq: number; from: string; to: string; date: string; start: string | null; status: string; held: boolean };
  const legChoices = ((legsQ.data ?? []) as RefLeg[]).filter(l => l.status === 'scheduled' && !l.held && (!legIds || legIds.includes(l.id)));
  const chosen: string[] = picked ?? legChoices.map(l => l.id);
  const selectedLegs = legChoices.filter(l => chosen.includes(l.id));
  const q = usePortalQuery({ queryKey: ['network-readiness', requestId, tripId], queryFn: () => ready({ data: { request_id: requestId, trip_id: tripId } }), enabled: open });
  const partnersQ = usePortalQuery({ queryKey: ['driver-share-partners', q.data?.source_workspace_id], queryFn: () => partnersFn({ data: { workspaceId: q.data!.source_workspace_id! } }), enabled: open && !!tripId && !!q.data?.source_workspace_id && !partnerWorkspaceId });
  const partners = ((partnersQ.data ?? []) as { partnerId: string; name: string; enabled: boolean }[]).filter(p => p.enabled);
  const directed = !!tripId && referralMode === 'directed';
  // Marketplace posts the selected legs at one total price; it creates no referral, moves no leg and charges nothing.
  const market = !!tripId && !legIds && referralMode === 'marketplace';
  const preview = usePortalPreview(), queryClient = useQueryClient(), postMarket = useServerFn(postToMarketplace);
  const marketMissing = (q.data?.missing ?? []).filter(x => x !== 'Reliable pickup coordinates');
  // Stays in place after posting: the confirmation and a same-tab way to the listing.
  const [posted, setPosted] = useState<{ id: string; summary: string; warning: string | null } | null>(null);
  const marketPost = useMutation({
    mutationFn: async () => {
      const amountCents = Math.round(Number(amount) * 100), expiresAt = new Date(expires).toISOString();
      if (preview.active) return { ...addPreviewPosting({ amountCents, expiresAt, bookingLegCount: ((legsQ.data ?? []) as RefLeg[]).length, tripType: q.data?.trip_type ?? 'one_way', transportType: q.data?.service_type ?? null, legs: selectedLegs.map(l => ({ number: l.seq + 1, pickupArea: l.from, dropoffArea: l.to, date: l.date, pickupWindow: timeWindow(l.start), appointmentWindow: null, dropoffWindow: null, milesBand: null })) }), message: undefined as string | undefined };
      return postMarket({ data: { tripId: tripId!, legIds: chosen, amountCents, expiresAt, acknowledged: true } });
    },
    onSuccess: r => {
      const summary = `${r.listingCode}: ${r.legNumbers.length === 1 ? 'Leg' : 'Legs'} ${r.legNumbers.join(', ')} for ${money(r.amountCents)} total`;
      if (r.message) toast.warning(`${summary}. ${r.message}`, { duration: 15000 }); else toast.success(preview.active ? `Preview only — demo posting ${summary}. Nothing was saved.` : r.existing ? `Already posted to the Marketplace as ${summary}.` : `Posted to the Marketplace as ${summary}.`);
      void queryClient.invalidateQueries({ queryKey: ['marketplace-feed'] }); void queryClient.invalidateQueries({ queryKey: ['marketplace-activity'] }); setPosted({ id: r.id, summary, warning: r.message ?? null }); setPaymentConfirmed(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const m = usePortalMutation({
    mutationFn: async () => {
      const prepared = await create({ data: { request_id: requestId, trip_id: tripId, amount_cents: Math.round(Number(amount) * 100), expires_at: new Date(expires).toISOString(), payment_responsibility_confirmed: paymentConfirmed, policyConsent: currentCheckoutConsent(policyAccepted), referral_mode: directed ? 'directed' : 'broad', intended_receiver_workspace_id: directed ? receiver : undefined, leg_ids: tripId && legChoices.length ? chosen : undefined } });
      if (directed) await send({ data: { distribution_id: prepared.id } });
      return prepared;
    },
    onSuccess: () => { toast.success(directed ? 'Direct referral sent to the selected provider.' : 'Ready for reviewed distribution. No wave has been sent.'); refresh(); setOpen(false); setPaymentConfirmed(false); },
    onError: (e: Error) => toast.error(e.message),
  });
  const invalidFixedLeg = !!legIds && !!legsQ.data && !legIds.every(id => legChoices.some(l => l.id === id));
  const submitDisabled = market ? (marketPost.isPending || !chosen.length || !paymentConfirmed || !(Number(amount) > 0) || !expires || marketMissing.length > 0) : m.isPending || invalidFixedLeg || (directed && (!receiver || !chosen.length || (!!legIds && chosen.length !== 1))) || !!q.data?.missing.length || (!!tripId && legChoices.length > 0 && !chosen.length) || (!!tripId && (!paymentConfirmed || !policyAccepted || !funding || funding.totalCents === null));
  return <>{!defaultOpen && <DsButton variant="secondary" onClick={() => setOpen(true)}><Network className="size-4" />{requestId ? 'Send to provider network' : 'Share with network'}</DsButton>}{open && typeof document !== 'undefined' && createPortal(<div role="dialog" aria-modal="true" aria-label="Confirm network sharing" data-share-form className="theme-portal fixed inset-0 z-50 flex justify-center items-center bg-ds-primary/50 p-5" onClick={stopRowEvent} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') setOpen(false); }} onKeyUp={stopRowEvent} onPointerDown={stopRowEvent} onMouseDown={stopRowEvent} onDragStart={stopRowEvent}>{posted ? <div className="max-w-xl w-full max-h-[85vh] overflow-auto bg-ds-surface rounded-ds p-6 space-y-4" data-market-posted role="status"><h2 className="ds-subheading text-ds-primary">Posted to the Marketplace</h2><p className="ds-body" data-text-wrap>{posted.summary}.</p>{posted.warning ? <p className="ds-body text-ds-error" data-text-wrap>{posted.warning}</p> : <p className="ds-support" data-text-wrap>Eligible providers near the first offered pickup can now accept this total or send you a counteroffer. Nothing was sent, moved or charged. The unselected legs stay with you.</p>}<div className="flex flex-wrap items-center gap-3"><Link to="/portal/network" search={{ view: 'sent', listing: posted.id, from: 'trips' } as any} className="ds-btn-link font-semibold text-ds-link underline" onClick={() => { setPosted(null); setOpenState(false); onClosed?.(); }}>View listing</Link><DsButton type="button" variant="ghost" onClick={() => { setPosted(null); setOpen(false); }}>Done</DsButton></div></div> : <form className="max-w-xl w-full max-h-[85vh] overflow-auto bg-ds-surface rounded-ds p-6 space-y-4" onSubmit={e => { e.preventDefault(); if (market) marketPost.mutate(); else m.mutate(); }}>
    <div className="flex justify-between"><h2 className="ds-subheading text-ds-primary">Confirm distribution</h2><DsButton type="button" variant="ghost" aria-label="Close distribution" onClick={() => setOpen(false)}><X className="size-4" /></DsButton></div>
    {q.isLoading && <p>Checking readiness…</p>}{!!q.error && <p role="alert" className="text-ds-error">{q.error instanceof Error ? q.error.message : 'Could not check readiness.'}</p>}
    {q.data && <>
      <p className="font-mono">{q.data.source_id}</p>
      <p className="ds-body">{label(q.data.service_type)} · {label(q.data.trip_type)}{q.data.estimated_miles ? ` · Booking mileage ${q.data.estimated_miles} miles (not a leg split)` : ''}</p>
      {(market ? marketMissing : q.data.missing).length > 0 && <p className="text-ds-error ds-body">Missing: {(market ? marketMissing : q.data.missing).join(', ')}</p>}
      {tripId && !legIds && <DsField label="Share with">{p => <DsSelect {...p} value={referralMode} onChange={e => setReferralMode(e.target.value as 'directed' | 'marketplace' | 'broad')}><option value="directed">Connection — direct to one connected provider</option><option value="marketplace">Marketplace — post to eligible nearby providers</option><option value="broad">Controlled distance waves</option></DsSelect>}</DsField>}
      {directed && !partnerWorkspaceId && <DsField label="Receiving provider" hint="Only active connections with availability sharing enabled are eligible.">{p => <DsSelect {...p} value={receiver} onChange={e => setReceiver(e.target.value)}><option value="">Select a provider</option>{partners.map(partner => <option key={partner.partnerId} value={partner.partnerId}>{partner.name}</option>)}</DsSelect>}</DsField>}
      {directed && !partnerWorkspaceId && partnersQ.data && !partners.length && <p className="ds-support">No eligible connected providers are available. You can use controlled distance waves instead.</p>}
      {partnerName && <p className="ds-body"><strong>Partner you chose:</strong> {partnerName}. The partner assigns their own driver and vehicle after accepting; eligibility is checked again on acceptance.</p>}
      {invalidFixedLeg && <p role="alert" className="text-ds-error ds-body">This leg can’t be referred: it is already referred, held or not scheduled.</p>}
      {tripId && legChoices.length > 0 && <fieldset className="space-y-1"><legend className="ds-label">Legs to refer</legend>{legChoices.map(l => <DsCheckbox key={l.id} label={`Pick Up ${l.seq + 1} / Drop Off ${l.seq + 1} · ${l.from} → ${l.to} · ${l.date}${l.start ? ` ${l.start}` : ''}`} checked={chosen.includes(l.id)} onChange={e => setPicked(e.target.checked ? [...new Set([...chosen, l.id])] : chosen.filter(x => x !== l.id))} />)}<p className="ds-caption">Choose one, several or all eligible legs. Original booking numbering and times stay unchanged; unselected legs stay with you.</p></fieldset>}
      {directed && selectedLegs.length > 0 && <p className="ds-support">Sending only {selectedLegs.map(l => `Leg ${l.seq + 1}`).join(', ')} to one provider. This will not create a broadcast.</p>}
      {market && <p className="ds-support" data-market-summary>{selectedLegs.length ? `Posting ${selectedLegs.length === 1 ? 'Leg' : 'Legs'} ${selectedLegs.map(l => l.seq + 1).join(', ')} to the Marketplace. The Original Offer below is one negotiable total covering ${selectedLegs.length} ${selectedLegs.length === 1 ? 'leg' : 'legs'}, not a price per leg.` : 'Choose at least one leg to post.'} Eligible Network providers near the first offered pickup can find it even if you are not connected. Nothing is sent, moved or charged by posting.</p>}
      <DsField label={market ? `Original Offer ($) — total for ${selectedLegs.length} ${selectedLegs.length === 1 ? 'leg' : 'legs'}` : 'Provider compensation ($)'}>{p => <DsInput {...p} type="number" min="0.01" step="0.01" required value={amount} onChange={e => { setAmount(e.target.value); setFunding(null); setPolicyAccepted(false); setPaymentConfirmed(false); }} />}</DsField>
      <DsField label="Offer expiration">{p => <DsInput {...p} type="datetime-local" required value={expires} onChange={e => setExpires(e.target.value)} />}</DsField>
      <p className="ds-support text-ds-muted">Prospective providers receive only general selected-leg routes, service, times and compensation. Exact addresses remain protected until assignment.</p>
      {tripId && <div className="space-y-3 rounded-ds bg-ds-surface-muted p-4"><p className="ds-body rounded-ds-sm ds-status-yellow px-3 py-2 font-semibold">{PAYMENT_RESPONSIBILITY_WARNING}</p><DsCheckbox label="I acknowledge responsibility for paying the receiving provider" checked={paymentConfirmed} onChange={e => setPaymentConfirmed(e.target.checked)} required /></div>}
      {tripId && !market && <div className="space-y-3"><DsButton type="button" variant="secondary" disabled={!amount} onClick={async () => { try { setFunding(await feeReview({ data: { workspaceId: q.data.source_workspace_id ?? '', receiverCents: Math.round(Number(amount) * 100), environment: 'sandbox', tripId } })); } catch { toast.error('Funding review unavailable.'); } }}>Review sender funding</DsButton>{funding && <>{funding.regionalLines.map((line, i) => <p key={i} className="ds-support break-words">{line}</p>)}<p className="ds-body">Receiver compensation: {money(funding.receiverCents)} · Sender 2% fee: {money(funding.networkFeeCents)} · Processing estimate: {funding.processingCents === null ? 'Configuration required' : money(funding.processingCents)} · Sender total: {funding.totalCents === null ? 'Unavailable' : money(funding.totalCents)}</p><p className="ds-support">Receiver compensation is not reduced by platform fees. Standard hold 10 days; Super/Gold 4 days; dispute window 24 hours. {funding.blocker}</p></>}<CheckoutAcknowledgment accepted={policyAccepted} onChange={setPolicyAccepted} /></div>}
      <DsButton disabled={submitDisabled} type="submit">{market ? (marketPost.isPending ? 'Posting…' : 'Post to Marketplace') : directed ? 'Confirm and send direct referral' : tripId ? 'Fund / share preparation' : 'Confirm ready for distribution'}</DsButton>
    </>}
    <DsButton type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</DsButton>
  </form>}</div>, document.body)}</>;
}
export function NetworkTimingSettings() {
  const get = useServerFn(getNetworkSettings), save = useServerFn(saveNetworkSettings);
  const q = usePortalQuery({ queryKey: ['network-settings'], queryFn: () => get() });
  const [values, setValues] = useState<Record<string,string>>({});
  const m = usePortalMutation({ mutationFn: () => save({ data: { wave_50_delay_minutes: value('wave_50_delay_minutes'), wave_100_delay_minutes: value('wave_100_delay_minutes'), wave_200_delay_minutes: value('wave_200_delay_minutes'),max_candidates:Number(values.max_candidates??q.data?.max_candidates??5),response_minutes:Number(values.response_minutes??q.data?.response_minutes??60),max_radius:Number(values.max_radius??q.data?.max_radius??200) as 20|50|100|200 } }), onSuccess: () => toast.success('Future timing settings saved; automation remains off.'), onError: (e: Error) => toast.error(e.message) });
  function value(k: 'wave_50_delay_minutes'|'wave_100_delay_minutes'|'wave_200_delay_minutes') { const raw=values[k] ?? String(q.data?.[k] ?? ''); return raw ? Number(raw) : null; }
  return <form className="space-y-4" onSubmit={e=>{e.preventDefault();m.mutate();}}><h2 className="ds-subheading text-ds-primary">Network distribution</h2><p className="ds-body">Automatic expansion: OFF</p><div className="grid gap-4 sm:grid-cols-3">{[50,100,200].map(r=>{const key=`wave_${r}_delay_minutes` as 'wave_50_delay_minutes';return <DsField key={r} label={`${r}-mile delay (minutes)`}>{p=><DsInput {...p} type="number" min="1" value={values[key] ?? String(q.data?.[key] ?? '')} onChange={e=>setValues({...values,[key]:e.target.value})} />}</DsField>;})}{(['max_candidates','response_minutes','max_radius'] as const).map(k=><DsField key={k} label={{max_candidates:'Maximum candidates per wave',response_minutes:'Response window (minutes)',max_radius:'Maximum radius (20, 50, 100, 200)'}[k]}>{p=><DsInput {...p} type="number" min={1} value={values[k]??String(q.data?.[k]??({max_candidates:5,response_minutes:60,max_radius:200}[k]))} onChange={e=>setValues({...values,[k]:e.target.value})}/>}</DsField>)}</div><DsButton disabled={m.isPending} type="submit">Save future timing</DsButton></form>;
}