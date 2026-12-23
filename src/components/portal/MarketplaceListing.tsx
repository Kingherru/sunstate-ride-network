import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsField, DsInput } from '@/components/ds/controls';
import { RecordTable, type RecordColumn } from './RecordTable';
import { SplitView, SplitHead, SplitRoute, SplitFacts, SplitActions, columnFacts } from './SplitView';
import { ReferralLegList } from './ReferralLegs';
import { usePortalPreview } from './preview-data';
import { getMarketplaceListing, getMarketplaceActivity, respondToMarketplace, decideMarketplaceCounter, requestMarketplaceConnection, withdrawFromMarketplace } from '@/lib/marketplace.functions';
import type { MarketplaceListingView, MarketplaceActivity, MarketplaceActivityRow, MarketplaceActionResult, MarketplaceState, MarketplaceConnection, MarketplaceHistory, MarketplaceListing } from '@/lib/marketplace.server';
import { bandLabel, windowLabel } from '@/lib/marketplace-ranges';
import { previewListingView, previewMarketplaceActivity, previewRespond, previewDecide, previewRequestConnection, withdrawPreviewPosting } from './marketplace-preview';

const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const day = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${m}/${dd}/${y.slice(2)}` : d; };
const stamp = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : `${day(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; };
const words = (s: string | null | undefined) => (s ?? '').split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Not recorded';
const legWord = (n: number) => `${n} ${n === 1 ? 'leg' : 'legs'}`;
const legsText = (l: MarketplaceListing) => `${l.legNumbers.length === 1 ? 'Leg' : 'Legs'} ${l.legNumbers.join(', ')} of ${l.bookingLegCount}`;
export const MARKETPLACE_STATE_LABEL: Record<MarketplaceState, string> = { open: 'Open', awarded: 'Awarded', awarded_to_you: 'Awarded to you', awarded_other: 'Awarded to another provider', withdrawn: 'Withdrawn', expired: 'Expired', unavailable: 'Legs no longer available' };
const RESPONSE_LABEL: Record<string, string> = { pending: 'Waiting for the posting provider', awarded: 'Awarded', declined: 'Declined', withdrawn: 'Withdrawn', superseded: 'Replaced', closed: 'Closed' };
const CONNECTION_LABEL: Record<MarketplaceConnection, string> = { connected: 'Already connected', outgoing: 'Connection request sent — waiting for their answer', incoming: 'They asked to connect with you', none: 'Not connected' };
const historyText = (h: MarketplaceHistory) => { const a = h.amountCents != null ? money(h.amountCents) : ''; switch (h.type) {
  case 'posted': return `Posted at ${a} total`;
  case 'counter_submitted': return `Counteroffer of ${a} total submitted`;
  case 'counter_withdrawn': return `Counteroffer of ${a} withdrawn`;
  case 'counter_declined': return `Counteroffer of ${a} declined`;
  case 'counter_confirmed': return `Counteroffer of ${a} confirmed by the posting provider`;
  case 'accepted_as_posted': return `Posted total of ${a} accepted`;
  case 'awarded': return `Awarded at ${a} total`;
  case 'closed_other_awarded': return `Counteroffer of ${a} closed — another provider was awarded`;
  case 'listing_withdrawn': return 'Listing withdrawn';
  case 'closed_listing_withdrawn': return `Counteroffer of ${a} closed — listing withdrawn`;
  default: return words(h.type); } };
const KEYS = ['marketplace-listing', 'marketplace-feed', 'marketplace-activity', 'network-offers', 'network-activity', 'referred-legs', 'network-view-counts', 'account-connections'];

/** One listing by ID for whoever opened it. Every action answers in place and the open page keeps itself current. */
export function useMarketplaceListing(workspaceId: string | undefined, listingId: string) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const get = useServerFn(getMarketplaceListing), respond = useServerFn(respondToMarketplace), decide = useServerFn(decideMarketplaceCounter), connect = useServerFn(requestMarketplaceConnection), withdraw = useServerFn(withdrawFromMarketplace);
  const [busy, setBusy] = useState(false);
  const q = useQuery<MarketplaceListingView>({ queryKey: ['marketplace-listing', workspaceId, listingId, preview.active], queryFn: () => preview.active ? previewListingView(listingId) : get({ data: { workspaceId: workspaceId!, listingId } }), enabled: !!workspaceId, refetchInterval: preview.active ? 3000 : 10000, refetchOnWindowFocus: true, staleTime: 0, retry: false });
  async function run<T>(live: () => Promise<T>, demo: () => T, done: (r: T) => void) {
    if (busy || !workspaceId) return;
    setBusy(true);
    try { const r = preview.active ? demo() : await live(); done(r); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'That could not be saved. Nothing was changed.'); }
    finally { await Promise.all(KEYS.map(k => qc.invalidateQueries({ queryKey: [k] }))); setBusy(false); }
  }
  const outcome = (ok: string) => (r: MarketplaceActionResult) => { if (!r.ok) toast.warning(r.message ?? 'This listing is no longer available.'); else toast.success(`${r.already ? 'Already recorded. ' : ''}${ok}${preview.active ? ' Preview only — nothing was saved.' : ''}`); };
  return {
    view: q.data, loading: q.isLoading, error: q.error as Error | null, busy,
    accept: (amountCents: number) => run(() => respond({ data: { workspaceId: workspaceId!, listingId, action: 'accept', amountCents } }), () => previewRespond(listingId, 'accept', amountCents), outcome(`Awarded to you at ${money(amountCents)} total.`)),
    counter: (amountCents: number) => run(() => respond({ data: { workspaceId: workspaceId!, listingId, action: 'counter', amountCents } }), () => previewRespond(listingId, 'counter', amountCents), outcome(`Counteroffer of ${money(amountCents)} sent. Nothing is awarded until the posting provider confirms it.`)),
    withdrawCounter: (amountCents: number) => run(() => respond({ data: { workspaceId: workspaceId!, listingId, action: 'withdraw_counter', amountCents } }), () => previewRespond(listingId, 'withdraw_counter', amountCents), outcome('Counteroffer withdrawn.')),
    confirm: (responseId: string, amountCents: number) => run(() => decide({ data: { responseId, action: 'confirm', amountCents, confirmed: true } }), () => previewDecide(responseId, 'confirm', amountCents), outcome(`Awarded at ${money(amountCents)} total.`)),
    decline: (responseId: string, amountCents: number) => run(() => decide({ data: { responseId, action: 'decline', amountCents, confirmed: true } }), () => previewDecide(responseId, 'decline', amountCents), outcome('Counteroffer declined.')),
    connect: (responseId?: string) => run(() => connect({ data: { workspaceId: workspaceId!, listingId, responseId: responseId ?? null, confirmed: true } }), () => previewRequestConnection(listingId, responseId), r => toast.success(r.created ? `Connection request sent.${preview.active ? ' Preview only — nothing was saved.' : ''}` : CONNECTION_LABEL[r.status])),
    withdrawListing: () => run(async () => { await withdraw({ data: { listingId } }); return true; }, () => { withdrawPreviewPosting(listingId); return true; }, () => toast.success(`Marketplace posting withdrawn.${preview.active ? ' Preview only — nothing was saved.' : ''}`)),
  };
}

function Connection({ status, busy, onRequest, who }: { status: MarketplaceConnection; busy: boolean; onRequest: () => void; who: string }) {
  return <div className="grid min-w-0 gap-1" data-marketplace-connection={status}>
    <span className="ds-caption" data-text-wrap>Connection with {who}: <strong>{CONNECTION_LABEL[status]}</strong>.{status === 'incoming' ? <> Answer it in <Link to="/portal/connections" search={{ view: 'connections' } as any} className="font-semibold text-ds-link underline">Connections</Link>.</> : null}</span>
    {status === 'none' && <div><DsButton size="sm" variant="ghost" disabled={busy} onClick={onRequest}>Request Connection</DsButton></div>}
  </div>;
}

/** The same page from Trips, Network Overview, Marketplace Received and Marketplace Sent; what it offers depends on the viewer's role. */
export function MarketplaceListingPage({ workspaceId, listingId, back }: { workspaceId: string | undefined; listingId: string; back: ReactNode }) {
  const m = useMarketplaceListing(workspaceId, listingId), v = m.view;
  const [step, setStep] = useState<{ kind: 'accept' } | { kind: 'confirm'; id: string } | null>(null), [amount, setAmount] = useState('');
  if (m.loading) return <div className="grid gap-3">{back}<p role="status" className="ds-support">Loading Marketplace listing…</p></div>;
  if (!v) return <div className="grid gap-3">{back}<p role="alert" className="ds-body border-l-2 border-ds-error bg-ds-surface-muted px-3 py-2">{m.error?.message || 'This Marketplace listing is unavailable right now.'}</p></div>;
  const poster = v.role === 'poster', mine = v.myResponse, pendingCounter = mine?.status === 'pending' && mine.kind === 'counter' ? mine : null;
  const cents = Math.round(Number(amount) * 100), counterValid = Number.isFinite(cents) && cents > 0 && cents <= 10000000 && cents !== v.amountCents;
  const counters = (v.responses ?? []);
  const banner = v.state === 'open' ? (poster ? `Open until ${day(v.expiresAt)}. ${counters.filter(r => r.status === 'pending').length ? 'Counteroffers are waiting for your decision below.' : 'No counteroffers yet. An eligible provider can also accept your posted total, which awards it straight away.'}` : pendingCounter ? `Your counteroffer of ${money(pendingCounter.amountCents)} is waiting for the posting provider. It awards nothing until they confirm it.` : `Open until ${day(v.expiresAt)}. Accept the posted total or propose one total for all offered legs.`)
    : v.state === 'awarded' ? `Awarded to ${v.awarded?.provider ?? 'the selected provider'} at ${v.awarded ? money(v.awarded.amountCents) : 'the agreed total'}. Only the offered legs moved to their Schedule; your other legs and the booking are unchanged.`
    : v.state === 'awarded_to_you' ? `Awarded to you at ${v.awarded ? money(v.awarded.amountCents) : 'the agreed total'}. The offered legs are now on your Schedule and one settlement is recorded at that total.`
    : v.state === 'awarded_other' ? 'Another provider was awarded this listing. Nothing changed for you and no trip details were shared.'
    : v.state === 'withdrawn' ? 'The posting provider withdrew this listing. It can no longer be accepted or countered.'
    : v.state === 'expired' ? 'This listing expired before it was awarded. It can no longer be accepted or countered.'
    : 'These legs are no longer available to offer, so this listing can no longer be accepted or countered.';
  return <div className="grid min-w-0 gap-4" data-marketplace-listing={v.listingCode} data-marketplace-state={v.state}>
    {back}
    <section className="portal-business-section min-w-0" aria-label={`Marketplace listing ${v.listingCode}`}>
      <div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase text-ds-primary"><span className="font-mono">{v.listingCode}</span> · {words(v.tripType)} · {words(v.transportType)}</h2><span className="ds-caption font-semibold" data-marketplace-status>{MARKETPLACE_STATE_LABEL[v.state]}</span></div>
      <div className="portal-business-body grid min-w-0 gap-3">
        <p role="status" className="ds-body border-l-2 border-ds-primary bg-ds-sky px-3 py-2" data-text-wrap>{banner}</p>
        <p className="ds-support" data-text-wrap>{poster ? 'Posted by your business' : `Posted by ${v.postedBy || 'Provider unavailable'}${v.postedByMfnId ? ` (${v.postedByMfnId})` : ''}`} on {stamp(v.postedAt)}.{!poster && !v.awarded ? ` From your operating base to the first offered pickup: ${bandLabel(v.distanceBand, 'not available')}.` : ''}</p>
        {v.awarded ? <div className="grid min-w-0 gap-2" data-marketplace-awarded>
          <p className="ds-body"><strong>Agreed total: <span className="portal-money">{money(v.awarded.amountCents)}</span></strong> for {legsText(v)} ({v.awarded.pricePath === 'counter' ? 'counteroffer confirmed by the posting provider' : 'posted total accepted'}; posted at {money(v.amountCents)}).{v.awarded.passenger ? ` Passenger: ${v.awarded.passenger}.` : ''}</p>
          <ReferralLegList legs={v.awarded.legs} />
          <p className="ds-caption" data-text-wrap>{poster ? <>This referral is also listed under Referrals Sent, and its settlement under <Link to="/portal/earnings" search={{ view: 'provider' } as any} className="font-semibold text-ds-link underline">Earnings &amp; Payments</Link>.</> : <>These legs are on your <Link to="/portal/schedule" className="font-semibold text-ds-link underline">Schedule</Link> with their original leg numbers, and the referral is also listed under Referrals Received.</>} No payment was captured.</p>
        </div> : <>
          <ul className="divide-y divide-ds-border">{v.legs.map(l => <li key={l.number} className="grid min-w-0 gap-0.5 py-2"><span className="ds-label">Pick Up {l.number} / Drop Off {l.number}</span><span className="ds-body" data-text-wrap>{l.pickupArea || 'Area not recorded'} → {l.dropoffArea || 'Area not recorded'}</span><span className="ds-caption" data-text-wrap>{day(l.date)} · Pickup {windowLabel(l.pickupWindow)}{l.appointmentWindow ? ` · Appointment ${windowLabel(l.appointmentWindow)}` : ''} · Estimated drop-off {windowLabel(l.dropoffWindow)} · {bandLabel(l.milesBand, 'Leg mileage not recorded')}</span></li>)}</ul>
          <p className="ds-body"><strong>Posted total: <span className="portal-money">{money(v.amountCents)}</span></strong> for {legsText(v)} ({legWord(v.legCount)}). One price for the whole selection, not per leg.</p>
          <p className="ds-caption" data-text-wrap>Only general areas, one-hour time windows and five-mile distance ranges are shown before an award. Exact times, addresses and passenger details are shown only to the posting provider and the awarded provider, and only for the awarded legs.</p>
        </>}
      </div>
    </section>

    {!poster && v.state === 'open' && <section className="portal-business-section min-w-0" aria-label="Respond to this listing">
      <h2 className="portal-business-heading ds-label uppercase">Respond</h2>
      <div className="portal-business-body grid min-w-0 gap-4">
        {!v.canRespond ? <p className="ds-support">Your account cannot respond to this listing right now. An active Network membership, a verified operating base, a first pickup inside your Marketplace radius and permission to manage trips are required.</p> : <>
          {step?.kind === 'accept' ? <div className="grid min-w-0 gap-2 border-l-2 border-ds-primary bg-ds-sky px-3 py-2" role="group" aria-label="Confirm acceptance"><p className="ds-body" data-text-wrap>Accept <span className="font-mono">{v.listingCode}</span> at <strong>{money(v.amountCents)} total</strong> for {legWord(v.legCount)}? It is awarded to you straight away: those legs move to your Schedule and one settlement is recorded at this total. Nothing is charged.</p><div className="flex flex-wrap gap-2"><DsButton disabled={m.busy} onClick={() => { setStep(null); void m.accept(v.amountCents); }}>Confirm acceptance</DsButton><DsButton variant="ghost" onClick={() => setStep(null)}>Cancel</DsButton></div></div>
            : <div><DsButton disabled={m.busy} onClick={() => setStep({ kind: 'accept' })}>Accept {legsText(v)} — {money(v.amountCents)}</DsButton></div>}
          <form className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,16rem)_auto] sm:justify-start" onSubmit={e => { e.preventDefault(); if (counterValid) { void m.counter(cents); setAmount(''); } }}>
            <DsField label={`Your total for all ${legWord(v.legCount)} ($)`} hint={pendingCounter ? `Replaces your counteroffer of ${money(pendingCounter.amountCents)}.` : 'One total for every offered leg, not per leg.'} error={amount && !counterValid ? (cents === v.amountCents ? 'That is the posted total — use Accept instead.' : 'Enter a total greater than zero.') : undefined}>{p => <DsInput {...p} type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />}</DsField>
            <DsButton type="submit" variant="secondary" disabled={m.busy || !counterValid}>Submit counteroffer</DsButton>
          </form>
          {pendingCounter && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2" data-marketplace-my-counter><span className="ds-body" data-text-wrap>Your counteroffer: <strong className="portal-money">{money(pendingCounter.amountCents)}</strong> total, sent {stamp(pendingCounter.at)}. Not awarded.</span><DsButton size="sm" variant="ghost" disabled={m.busy} onClick={() => void m.withdrawCounter(pendingCounter.amountCents)}>Withdraw counteroffer</DsButton></div>}
        </>}
      </div>
    </section>}

    {poster && <section className="portal-business-section min-w-0" aria-label="Counteroffers">
      <div className="portal-business-heading grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="ds-label uppercase">Responses from providers</h2>{v.state === 'open' && v.canDecide && <DsButton size="sm" variant="ghost" disabled={m.busy} onClick={() => void m.withdrawListing()}>Withdraw listing</DsButton>}</div>
      <div className="portal-business-body min-w-0">
        {counters.length === 0 ? <p className="ds-support">No provider has responded yet.</p> : <ul className="divide-y divide-ds-border">{counters.map(r => <li key={r.id} className="grid min-w-0 gap-2 py-3" data-marketplace-response={r.status}>
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2"><div className="min-w-0"><span className="ds-label block" data-text-wrap>{r.provider || 'Provider unavailable'}{r.providerMfnId ? <span className="ds-caption font-mono"> · {r.providerMfnId}</span> : null}</span><span className="ds-caption block" data-text-wrap>{r.kind === 'counter' ? 'Counteroffer' : 'Accepted the posted total'} · {stamp(r.at)} · {r.status === 'pending' ? 'Waiting for your decision' : RESPONSE_LABEL[r.status] ?? words(r.status)}</span></div><strong className="portal-money">{money(r.amountCents)}</strong></div>
          {r.status === 'pending' && v.state === 'open' && v.canDecide && (step?.kind === 'confirm' && step.id === r.id
            ? <div className="grid min-w-0 gap-2 border-l-2 border-ds-primary bg-ds-sky px-3 py-2" role="group" aria-label="Confirm award"><p className="ds-body" data-text-wrap>Award <span className="font-mono">{v.listingCode}</span> to <strong>{r.provider}</strong> at <strong>{money(r.amountCents)} total</strong> for {legsText(v)}? Those legs move to their Schedule, one settlement is recorded at this total and every other response is closed. You remain responsible for paying this provider. Nothing is charged now.</p><div className="flex flex-wrap gap-2"><DsButton disabled={m.busy} onClick={() => { setStep(null); void m.confirm(r.id, r.amountCents); }}>Confirm award at {money(r.amountCents)}</DsButton><DsButton variant="ghost" onClick={() => setStep(null)}>Cancel</DsButton></div></div>
            : <div className="flex flex-wrap gap-2"><DsButton size="sm" disabled={m.busy} aria-label={`Review counteroffer of ${money(r.amountCents)} from ${r.provider}`} onClick={() => setStep({ kind: 'confirm', id: r.id })}>Review and confirm {money(r.amountCents)}</DsButton><DsButton size="sm" variant="ghost" disabled={m.busy} aria-label={`Decline counteroffer of ${money(r.amountCents)} from ${r.provider}`} onClick={() => void m.decline(r.id, r.amountCents)}>Decline</DsButton></div>)}
          <Connection status={r.connection} busy={m.busy} who={r.provider || 'this provider'} onRequest={() => void m.connect(r.id)} />
        </li>)}</ul>}
      </div>
    </section>}

    {!poster && v.connection && <section className="portal-business-section min-w-0" aria-label="Connection"><h2 className="portal-business-heading ds-label uppercase">Connection</h2><div className="portal-business-body grid min-w-0 gap-1"><Connection status={v.connection} busy={m.busy} who={v.postedBy || 'the posting provider'} onRequest={() => void m.connect()} /><p className="ds-caption" data-text-wrap>A connection is separate from this listing: it is not needed to accept or counter, and it shares no contact details by itself.</p></div></section>}

    <section className="portal-business-section min-w-0" aria-label="Negotiation history"><h2 className="portal-business-heading ds-label uppercase">History</h2><div className="portal-business-body min-w-0"><ol className="divide-y divide-ds-border" data-marketplace-history>{v.history.map((h, i) => <li key={i} className="grid min-w-0 gap-0.5 py-2 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:gap-3"><span className="ds-caption">{stamp(h.at)}</span><span className="ds-body" data-text-wrap>{historyText(h)}{h.by ? <span className="ds-caption"> — {h.by}{h.about && h.about !== h.by ? ` · ${h.about}` : ''}</span> : null}</span></li>)}</ol></div></section>
  </div>;
}

/** Marketplace Received (listings this provider responded to or was awarded) or Marketplace Sent (this provider's postings), inside the matching referral tab. */
export function MarketplaceActivitySection({ workspaceId, direction, onOpen }: { workspaceId: string | undefined; direction: 'received' | 'sent'; onOpen: (listingId: string) => void }) {
  const preview = usePortalPreview(), get = useServerFn(getMarketplaceActivity);
  const q = useQuery<MarketplaceActivity>({ queryKey: ['marketplace-activity', workspaceId, preview.active], queryFn: () => preview.active ? previewMarketplaceActivity() : get({ data: { workspaceId: workspaceId! } }), enabled: !!workspaceId, refetchInterval: preview.active ? 3000 : 20000, refetchOnWindowFocus: true, staleTime: 0 });
  const rows = (direction === 'sent' ? q.data?.sent : q.data?.received) ?? [], sent = direction === 'sent';
  const who = (r: MarketplaceActivityRow) => sent ? (r.awardedTo ?? (r.pendingCounters ? `${r.pendingCounters} ${r.pendingCounters === 1 ? 'counteroffer' : 'counteroffers'} waiting` : 'No responses yet')) : r.postedBy || 'Provider unavailable';
  const response = (r: MarketplaceActivityRow) => sent ? (r.awardedAmountCents != null ? `Agreed ${money(r.awardedAmountCents)}` : '—') : r.awardedAmountCents != null ? `Agreed ${money(r.awardedAmountCents)}` : r.myResponse ? `${r.myResponse.kind === 'counter' ? 'Counter' : 'Accepted'} ${money(r.myResponse.amountCents)} · ${RESPONSE_LABEL[r.myResponse.status] ?? words(r.myResponse.status)}` : '—';
  const label = (r: MarketplaceActivityRow) => `Open Marketplace listing ${r.listingCode}`;
  const columns: RecordColumn<MarketplaceActivityRow>[] = [
    { id: 'listing', label: 'Listing ID', width: 110, minWidth: 95, sortValue: r => r.listingCode, render: r => <span className="font-mono">{r.listingCode}</span> },
    { id: 'who', label: sent ? 'Awarded to / responses' : 'Posting provider', width: 170, minWidth: 130, wrap: true, sortValue: who, render: who },
    { id: 'legs', label: 'Offered legs', width: 170, minWidth: 130, wrap: true, sortValue: r => r.legs[0]?.date, render: r => <div><span className="block">{legsText(r)}</span><span className="ds-caption block">{r.legs[0]?.pickupArea} → {r.legs[r.legs.length - 1]?.dropoffArea} · {r.legs[0] ? day(r.legs[0].date) : ''}</span></div> },
    { id: 'posted', label: 'Posted total', width: 100, minWidth: 90, sortValue: r => r.amountCents, render: r => <span className="portal-money font-semibold">{money(r.amountCents)}</span> },
    { id: 'response', label: sent ? 'Agreed total' : 'Your response', width: 190, minWidth: 140, wrap: true, sortValue: response, render: response },
    { id: 'status', label: 'Status', width: 130, minWidth: 100, wrap: true, sortValue: r => r.state, render: r => <span className="ds-caption font-semibold">{MARKETPLACE_STATE_LABEL[r.state]}</span> },
    { id: 'open', label: 'Open', width: 70, minWidth: 65, render: r => <DsButton size="sm" variant="ghost" onClick={() => onOpen(r.id)}>Open</DsButton> },
  ];
  const facts = columns.filter(c => c.id !== 'open');
  return <section className="portal-business-section min-w-0" aria-label={`Marketplace ${sent ? 'Sent' : 'Received'}`} data-marketplace-activity={direction}>
    <h2 className="portal-business-heading ds-label uppercase">Marketplace {sent ? 'Sent' : 'Received'}</h2>
    <div className="portal-business-body min-w-0">{q.isLoading ? <p role="status" className="ds-support">Loading Marketplace activity…</p> : q.isError && !q.data ? <p role="alert" className="ds-support text-ds-error">Marketplace activity couldn't load. This list keeps trying on its own.</p>
      : rows.length ? <SplitView<MarketplaceActivityRow> label={`Marketplace ${sent ? 'sent' : 'received'}`} rows={rows} rowKey={r => r.id}
        item={r => ({ title: <><span className="font-mono">{r.listingCode}</span> · {who(r)}</>, pill: <span className="ds-caption font-semibold">{MARKETPLACE_STATE_LABEL[r.state]}</span>, sub: `${r.legs[0] ? day(r.legs[0].date) : 'Date not recorded'} · ${legsText(r)}`, sub2: `${r.legs[0]?.pickupArea ?? 'Not recorded'} → ${r.legs[r.legs.length - 1]?.dropoffArea ?? 'Not recorded'} · ${money(r.amountCents)}` })}
        detail={r => <>
          <SplitHead eyebrow={<><span className="font-mono">{r.listingCode}</span> / {legsText(r)}</>} pill={<span className="ds-caption font-semibold">{MARKETPLACE_STATE_LABEL[r.state]}</span>} title={sent ? 'Your Marketplace posting' : who(r)} sub={r.legs[0] ? day(r.legs[0].date) : undefined} />
          {r.legs.map(g => <SplitRoute key={g.number} title={`Leg ${g.number}`} stops={[{ label: 'Pickup area', value: g.pickupArea || 'Not recorded' }, { label: 'Drop-off area', value: g.dropoffArea || 'Not recorded' }]} />)}
          <SplitFacts offers items={columnFacts(facts, r, ['posted', 'response', 'who'])} />
          <SplitActions><DsButton size="sm" aria-label={label(r)} onClick={() => onOpen(r.id)}>Open listing</DsButton></SplitActions>
        </>} />
      : <p className="ds-support">{sent ? 'You have not posted anything to the Marketplace yet. Post legs from a booked trip with Share with network → Marketplace.' : 'You have not responded to a Marketplace listing yet. Open listings near you are on the Overview tab.'}</p>}</div>
  </section>;
}
