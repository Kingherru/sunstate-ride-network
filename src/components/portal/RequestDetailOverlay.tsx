import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { DetailOverlayFrame } from './DetailOverlayFrame';
import { RequestDetail, fmtDateTime, isDelivery } from '@/components/portal/request-display';
import { RequestDetailContext, type DetailTarget } from './request-detail-context';
import { getAuthorizedRequestDetail } from '@/lib/portal-requests.functions';
import { markRequestViewed } from '@/lib/request-lifecycle.functions';
import { usePortalPreview, previewBlocked } from './preview-data';
import { DetailSection } from './DetailSection';
import { RequestLifecycle } from './RequestLifecycle';
import { AdminRequestActions } from './AdminRequestActions';
import { useAdminLevel } from '@/lib/use-admin-level';
import { PatientTimeline } from './PatientTimeline';
import { TripInvoiceDetails } from './TripInvoiceDetails';
import { AssignedDriverContactConsent, TripCommunicationOverride } from './TripCommunicationSettings';
import { patientDetailFields } from '@/lib/patient-detail-presentation';
import { formatWait, type WaitReview } from '@/lib/requested-wait';
import { WAIT_UNIT_LABEL } from '@/lib/trip-wait-terms';

const money = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const words = (s: string) => s.replaceAll('_', ' ');

function titleFor(t: DetailTarget, delivery: boolean) {
  if (t.context === 'draft') return 'Draft Details';
  if (t.context === 'referral' || t.context === 'network') return 'Referral Details';
  if (delivery) return 'Delivery Details';
  return t.kind === 'trip' ? 'Trip Details' : 'Request Details';
}

function AdminLifecycle({ id }: { id: string }) {
  const level = useAdminLevel('requests');
  return <RequestLifecycle requestId={id} canManage={level === 'manage'} />;
}

const WAIT_UNIT = { minute: 'minute', half_hour: 'half hour', hour: 'hour' } as const;
/** Requested wait is the patient's ask; billable wait is the provider's own recorded minutes. Only billable minutes produce the single wait line. */
function WaitReviewSection({ wait, trip }: { wait: WaitReview; trip: boolean }) {
  const cell = 'min-w-0 border border-ds-border p-2', label = 'ds-label font-bold text-ds-primary';
  const Item = ({ k, v }: { k: string; v: string }) => <div className={cell}><dt className={label}>{k}</dt><dd className="ds-body mt-1 break-words">{v}</dd></div>;
  return <DetailSection tone="payment" title="Driver wait review">
    <div data-wait-review className="grid gap-4 lg:grid-cols-2">
      <div><h3 className="ds-label mb-2 uppercase">Patient request</h3><dl className="grid gap-0 sm:grid-cols-2">
        <Item k="Requested wait" v={wait.requestedMinutes ? formatWait(wait.requestedMinutes) : 'None requested'} />
        <Item k="Requested at stop" v={wait.requestedStop ?? 'Not applicable'} />
      </dl><p className="ds-caption mt-2">A request only. It is not charged until billable wait minutes are recorded.</p></div>
      {wait.providerTerms && <div data-provider-wait-terms><h3 className="ds-label mb-2 uppercase">Trip wait terms</h3><dl className="grid gap-0 sm:grid-cols-2">
        <Item k="Wait minutes" v={`${wait.providerTerms.minutes} (${wait.providerTerms.billedMinutes} billable)`} />
        <Item k="Trip wait price" v={wait.providerTerms.rateCents == null ? 'Not recorded' : `${money(wait.providerTerms.rateCents)} ${WAIT_UNIT_LABEL[wait.providerTerms.unit]}`} />
        <Item k="One-hour minimum" v={wait.providerTerms.oneHourMinimum ? 'Yes' : 'No'} />
        <Item k="Wait fee" v={money(wait.providerTerms.feeCents)} />
      </dl><p className="ds-caption mt-2">Saved with this trip at submission, one fee per booking. An attached invoice keeps its own confirmed lines.</p></div>}
      {trip && !wait.providerTerms && <div><h3 className="ds-label mb-2 uppercase">Invoice review</h3><dl className="grid gap-0 sm:grid-cols-2">
        <Item k="Billable wait minutes" v={wait.billableMinutes == null ? 'Not recorded' : String(wait.billableMinutes)} />
        <Item k="Configured wait rate" v={wait.rateCents > 0 ? `${money(wait.rateCents)} per ${WAIT_UNIT[wait.rateUnit]}` : 'Not configured'} />
        <Item k="Wait charge" v={money(wait.waitChargeCents)} />
        <Item k="Transport total" v={money(wait.transportCents)} />
        <div className={`${cell} sm:col-span-2 flex justify-between gap-3`}><dt className={label}>Booking total</dt><dd className="portal-money">{money(wait.totalCents)}</dd></div>
      </dl></div>}
    </div>
  </DetailSection>;
}

export function RequestDetailProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<DetailTarget | null>(null);
  const preview = usePortalPreview();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isAdmin = pathname.startsWith('/admin') && !pathname.startsWith('/admin/preview');
  const isProviderPortal = pathname.startsWith('/portal');
  const get = useServerFn(getAuthorizedRequestDetail);
  const viewed = useServerFn(markRequestViewed);
  const recorded = useRef(new Set<string>());
  const q = useQuery({ queryKey: ['request-overlay', target], queryFn: () => target ? get({ data: target }) : null, enabled: !!target, gcTime: 0 });

  // Provider Viewed: only on an explicit open in the live portal, once per request.
  // The database records it only for the selected provider business while Distributed.
  const loadedId = q.data?.ok && target?.kind === 'request' ? String(q.data.request.id) : null;
  useEffect(() => {
    if (!loadedId || q.data?.ok && q.data.patient || !isProviderPortal || preview.active || recorded.current.has(loadedId)) return;
    recorded.current.add(loadedId);
    viewed({ data: { id: loadedId } }).catch(() => {});
  }, [loadedId, isProviderPortal, preview.active, viewed]);

  const ok = q.data?.ok ? q.data : null;
  const delivery = ok ? isDelivery(ok.request) : false;
  const requestId = ok ? (target?.kind === 'request' ? String(ok.request.id) : ok.request.ride_request_id ? String(ok.request.ride_request_id) : null) : null;
  return <RequestDetailContext.Provider value={t => { if (preview.active) { previewBlocked(); return; } setTarget(t); }}>
    {children}
    {target && <DetailOverlayFrame onClose={() => setTarget(null)} title={ok ? titleFor(target, delivery) : 'Information'} idLabel={ok ? ok.request.mfn_id || null : null}>
        {q.isPending ? <p role="status">Loading details…</p> : q.error || !ok ? <p role="alert">Details not available.</p> : <div className="space-y-6">
          {typeof ok.request.series_id==='string'&&<DetailSection title="Recurring series"><p className="ds-support">Series {ok.request.series_id} · Occurrence {Number(ok.request.series_index??0)+1}. Each occurrence is independent; series-wide editing is unavailable.</p></DetailSection>}
          {ok.request.deactivated_at && <DetailSection tone="warning" title="Deactivated"><p>This request was deactivated on {fmtDateTime(String(ok.request.deactivated_at))}. All history is preserved.</p></DetailSection>}
          {ok.patient ? <DetailSection tone="trip" title="Trip details"><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{patientDetailFields(ok.request).map(field=><div key={field.label} className="min-w-0 rounded-ds-sm bg-ds-bg p-3"><dt className="ds-label font-bold text-ds-primary">{field.label}</dt><dd className="ds-body mt-1 break-words">{field.value}</dd></div>)}</dl></DetailSection> : <RequestDetail r={ok.request} showSource />}
          {!ok.patient && ok.wait && <WaitReviewSection wait={ok.wait} trip={target.kind==='trip'} />}
          {!ok.patient && target.kind==='trip' && typeof ok.request.driver_id==='string' && ok.invoices.some(i=>i.canManage) && <AssignedDriverContactConsent tripId={target.id} driverId={ok.request.driver_id}/>}
          {!ok.patient && target.kind==='trip' && ok.invoices.some(i=>i.canManage) && <TripCommunicationOverride tripId={target.id}/>}
          {ok.patient && <div className="grid gap-5 lg:grid-cols-2"><DetailSection title="Your trip timeline"><PatientTimeline stage={ok.patient.stage} events={ok.patient.timeline}/><p className="ds-support mt-3">Latest update: {ok.patient.latestUpdate?fmtDateTime(ok.patient.latestUpdate):'Not Available'}</p></DetailSection><DetailSection title="Trip communications"><p className="ds-body">Provider: {ok.patient.providerName??'Not Available'}</p><p className="ds-body mt-3">{ok.patient.source}: {ok.patient.creatorName??'Not Available'}</p><p className="ds-body mt-3">Dispatch: {ok.patient.contacts?.dispatchPhone??'Not Available'}</p><p className="ds-body mt-3">Driver: {ok.patient.contacts?.driverName??'Not Available'}</p><p className="ds-body mt-3">Driver phone: {ok.patient.contacts?.driverPhone??'Not Available'}</p><p className="ds-body mt-3">Vehicle: {ok.patient.vehicleName??'Not Available'}</p></DetailSection></div>}
          {ok.invoices.length>0?<div className="grid gap-5 lg:grid-cols-2">{ok.invoices.map(invoice=><DetailSection key={invoice.id} title="Invoice & payment summary"><TripInvoiceDetails invoice={invoice}/></DetailSection>)}</div>:<DetailSection title="Invoice & payment summary"><p className="ds-body">No invoice available</p>{ok.patient?.payments.map(p=><p key={p.reference} className="ds-support mt-3">{p.status} · <span className="portal-money">{money(p.amountCents)}</span> · {fmtDateTime(p.createdAt)}</p>)}</DetailSection>}
          {!ok.patient && <div className="grid gap-6 lg:grid-cols-2">
            <DetailSection tone="contact" title="Request account"><p className="ds-body">{ok.account ? `${ok.account.display_name} · ${ok.account.mfn_id}` : 'Not Available'}</p></DetailSection>
            <DetailSection title="Assignment and activity">
              <p className="ds-body">{ok.assignment || 'Not Available'}</p>
              {ok.history.length > 0 && <ol className="mt-2 divide-y divide-ds-sky-border">{ok.history.map((h, i) => <li key={i} className="ds-support py-2">{words(h.action)} · {fmtDateTime(h.at)}{h.actor ? ` · ${h.actor}` : ''}</li>)}</ol>}
            </DetailSection>
          </div>}
          {ok.distributions.length > 0 && <DetailSection tone="payment" title="Distribution waves and offers">{ok.distributions.map(d => <div key={d.id} className="mt-3 border-t border-ds-green-border pt-3 first:mt-0 first:border-0 first:pt-0"><p className="ds-label">{d.mfn_id} · {words(d.status)}</p>{d.waves.map(w => <p key={w.id} className="ds-support">{w.radius_miles}-mile wave · {fmtDateTime(w.sent_at)}</p>)}{d.offers.map(o => <p key={o.id} className="ds-support">{o.mfn_id} · {words(o.status)} · <span className="portal-money">{Number.isFinite(o.amount_cents) ? money(o.amount_cents) : 'Not Available'}</span></p>)}{d.negotiations.map(n => <p key={n.id} className="ds-support mt-2">{n.side} · {words(n.action)}{n.amount_cents != null ? <> · <span className="portal-money">{money(n.amount_cents)}</span></> : ''} · {fmtDateTime(n.created_at)}</p>)}</div>)}</DetailSection>}
          {isAdmin && requestId && <AdminLifecycle id={requestId} />}
          {isAdmin && target.kind === 'request' && <AdminRequestActions r={ok.request} delivery={delivery} />}
        </div>}
    </DetailOverlayFrame>}
  </RequestDetailContext.Provider>;
}
