import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { StatusPill } from '@/components/ds/status';
import { SplitBoard, SplitHead, SplitRoute, SplitFacts, SplitGroup, type CsvRows, type SplitFact } from './SplitView';
import type { ExportColumn } from '@/lib/table-export';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { listReferredLegs } from '@/lib/schedule-legs.functions';
import { completedReferrals, networkReferralRows, tripTypeLabel, type NetworkReferralRow } from '@/lib/network-referrals';
import { listNetworkOffers, listNetworkActivity, type NetworkOffer, type NetworkActivity } from '@/lib/trip-network.functions';
import { getNetworkActivityCounts, markNetworkViewRead } from '@/lib/network-access.functions';
import { OfferResponse, BusinessDirectoryLink } from './TripNetwork';
import { legAddressLine, legDirectionLabel } from './ReferralLegs';
import { legDateText, legTimeText } from '@/lib/leg-columns';
import { useLegClock } from './use-leg-clock';
import { useWorkspaceId } from './NetworkLists';
import { useMarketplace } from './MarketplaceTrips';
import { MarketplaceListingPage, MarketplaceActivitySection } from './MarketplaceListing';
import type { MarketplaceListing } from '@/lib/marketplace.server';
import { bandLabel, windowLabel } from '@/lib/marketplace-ranges';

export const NETWORK_TABS = ['received', 'sent', 'marketplace', 'postings', 'history'] as const;
export type NetworkTab = typeof NETWORK_TABS[number];
type Row = { key: string; r?: NetworkReferralRow; l?: MarketplaceListing; mine?: boolean };
const money = (c: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(c / 100);
const day = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-'); return y && m && dd ? `${m}/${dd}/${y.slice(2)}` : d; };
const words = (s: string | null | undefined) => (s ?? '').split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Not recorded';
const legsText = (l: MarketplaceListing) => `${l.legNumbers.length === 1 ? 'Leg' : 'Legs'} ${l.legNumbers.join(', ')} of ${l.bookingLegCount}`;
const counterpart = (r: NetworkReferralRow) => { const sent = r.direction === 'sent'; return { name: sent ? r.activity?.receiver_business ?? r.offer.receiver_business : r.offer.sender_mfn_id ?? r.offer.source_mfn_id, mfn: sent ? r.activity?.receiver_mfn_id ?? r.offer.receiver_mfn_id : r.offer.sender_mfn_id ?? r.offer.source_mfn_id }; };
const who = (x: Row) => x.l ? (x.mine ? 'Your business' : x.l.postedBy || 'Provider unavailable') : counterpart(x.r!).name || 'Provider unavailable';
const status = (x: Row) => x.l ? 'Open' : x.r!.status.replaceAll('_', ' ');
const tripId = (x: Row) => x.l ? x.l.listingCode : x.r!.offer.source_mfn_id || x.r!.offer.mfn_id;

/** Network: referrals received and sent, Marketplace trips, this provider's postings and completed history in one split view. */
export function NetworkBoard({ tab, onTab, onListing }: { tab: NetworkTab; onTab: (t: NetworkTab) => void; onListing: (id: string) => void }) {
  const ws = useWorkspaceId(), clock = useLegClock(), preview = usePortalPreview();
  const lo = useServerFn(listNetworkOffers), la = useServerFn(listNetworkActivity), ll = useServerFn(listReferredLegs);
  const offers = usePortalQuery({ queryKey: ['network-offers'], queryFn: () => lo() });
  const acts = usePortalQuery({ queryKey: ['network-activity'], queryFn: () => la() });
  const legs = usePortalQuery({ queryKey: ['referred-legs', ws], queryFn: () => ll({ data: { workspaceId: ws! } }), enabled: !!ws });
  const m = useMarketplace(ws), feed = m.feed;
  const getCounts = useServerFn(getNetworkActivityCounts), markRead = useServerFn(markNetworkViewRead);
  const counts = usePortalQuery({ queryKey: ['network-view-counts'], queryFn: () => getCounts() });
  // A referral is marked read only after the provider picks it, never because it is listed first.
  const [touched, setTouched] = useState<string | null>(null), [radiusOpen, setRadiusOpen] = useState(false), [radius, setRadius] = useState(''), [readError, setReadError] = useState('');
  const all = networkReferralRows((offers.data ?? []) as NetworkOffer[], (acts.data ?? []) as NetworkActivity[]);
  const done = ws ? completedReferrals((legs.data ?? []) as never, ws) : [];
  const history: Row[] = done.flatMap(c => { const matches = all.filter(x => (x.direction === 'sent' ? x.activity?.id : x.offer.distribution_id) === c.distributionId && x.direction === c.direction); const r = matches.find(x => x.offer.status === 'accepted') ?? matches[0]; return r ? [{ key: `done:${c.direction}:${c.distributionId}`, r: { ...r, status: 'completed' } }] : []; });
  const open = feed?.entitled && feed.base === 'ok' ? feed.listings : [];
  const sets: Record<NetworkTab, Row[]> = {
    received: all.filter(r => r.direction === 'received').map(r => ({ key: r.key, r })), sent: all.filter(r => r.direction === 'sent').map(r => ({ key: r.key, r })),
    marketplace: open.map(l => ({ key: `mkt:${l.id}`, l })), postings: (feed?.mine ?? []).map(l => ({ key: `mine:${l.id}`, l, mine: true })), history,
  };
  const readView = tab === 'sent' ? 'activity' : 'offers', unread = (counts.data as Record<string, number> | undefined)?.[readView];
  const n = Number(radius), radiusValid = Number.isInteger(n) && n >= 1 && n <= 200;

  const item = (x: Row) => { if (x.l) { const l = x.l, f = l.legs[0], t = l.legs[l.legs.length - 1]; return { title: `${f?.pickupArea || 'Not recorded'} → ${t?.dropoffArea || 'Not recorded'}`, pill: <strong className="portal-money">{money(l.amountCents)}</strong>, sub: `${f ? day(f.date) : 'Date not recorded'} · ${words(l.tripType)} · ${words(l.transportType)}`, sub2: `${l.listingCode} · ${legsText(l)}${x.mine ? '' : ` · ${l.distanceBand ? `${bandLabel(l.distanceBand, 'Not available')} to pickup` : 'Distance not available'}`}` }; }
    const r = x.r!, ls = r.offer.referral_legs ?? [], l = ls[0];
    return { title: `${r.offer.pickup_area} → ${r.offer.destination_area}`, pill: <strong className="portal-money">{money(r.offer.amount_cents)}</strong>, sub: `${legDateText(l?.date ?? r.offer.pickup_date)} · ${legTimeText(l?.pickupTime ?? r.offer.pickup_time, clock)} · ${tripTypeLabel(r.offer.transport_type ?? r.offer.service_type)} · ${who(x)}`, sub2: <><StatusPill status={r.status} /> {tripId(x)} · {ls.length ? ls.map(g => `Leg ${g.number} of ${g.legCount}`).join(', ') : tripTypeLabel(r.offer.trip_type)}</> }; };

  const detail = (x: Row) => { if (x.l) { const l = x.l, f = l.legs[0]; return <>
      <SplitHead eyebrow={<><span className="font-mono">{l.listingCode}</span> / {legsText(l)}</>} pill={<StatusPill status="Open" />} title={x.mine ? 'Your Marketplace posting' : l.postedBy || 'Provider unavailable'} sub={<>{f ? day(f.date) : 'Date not recorded'} · {words(l.tripType)} · {words(l.transportType)}{!x.mine && <> · <span className="font-mono">{l.postedByMfnId || 'Provider ID unavailable'}</span></>}</>} />
      {l.legs.length ? l.legs.map(g => <SplitRoute key={g.number} title={`Leg ${g.number} of ${l.bookingLegCount} · ${day(g.date)}`} stops={[{ label: <>Pickup · {windowLabel(g.pickupWindow)}</>, value: g.pickupArea || 'Not recorded' }, { label: <>Drop-off · {windowLabel(g.dropoffWindow)}</>, value: g.dropoffArea || 'Not recorded' }]} note={<>Leg mileage {bandLabel(g.milesBand, 'not available')} · Street addresses are shared after acceptance.</>} />) : <SplitGroup><p className="ds-support">Offered legs not recorded.</p></SplitGroup>}
      <SplitFacts offers items={[['Current offer', <span className="portal-money">{money(l.amountCents)}</span>], ...(x.mine ? [] : [['To first pickup', bandLabel(l.distanceBand, 'Not available')] as SplitFact]), ['Offered legs', legsText(l)]]} />
      {x.mine && <SplitGroup title="Visibility"><p className={`ds-body ${l.located === false ? 'text-ds-error' : ''}`} data-text-wrap>{l.located === false ? 'Not visible yet: the first offered pickup address could not be placed on the map. Correct that address on the booking, then post the same legs again.' : l.current === false ? 'Not visible right now: these legs are no longer available to offer.' : `Visible to eligible providers near ${f?.pickupArea || 'the first pickup'} until ${day(l.expiresAt)}.`}</p></SplitGroup>}
      <SplitGroup title={x.mine ? 'Responses and actions' : 'Respond to this listing'}><MarketplaceListingPage key={l.id} workspaceId={ws} listingId={l.id} back={null} /></SplitGroup>
    </>; }
    const r = x.r!, c = counterpart(r), ls = r.offer.referral_legs ?? [], o = r.offer;
    return <>
      <SplitHead eyebrow={<><span className="font-mono">{tripId(x)}</span> / {ls.length ? ls.map(legDirectionLabel).join('; ') : 'Selected-leg detail not recorded'}</>} pill={<StatusPill status={r.status} />} title={c.name || 'Provider unavailable'}
        sub={<>{legDateText(ls[0]?.date ?? o.pickup_date)} · {tripTypeLabel(o.trip_type)} · {tripTypeLabel(o.transport_type ?? o.service_type)}{c.mfn && <> · <span className="font-mono">{c.mfn}</span> <BusinessDirectoryLink name="Directory" mfn={c.mfn} /></>}</>} />
      {ls.length ? ls.map(l => <SplitRoute key={l.id} title={legDirectionLabel(l)} stops={[
        { label: <>Pickup · {legDateText(l.date)} · {legTimeText(l.pickupTime, clock)}</>, value: legAddressLine(l.pickup) },
        { label: <>Drop-off · Appointment at {legTimeText(l.appointmentTime, clock)} · Estimated drop-off {legTimeText(l.estimatedDropoffTime, clock)}</>, value: legAddressLine(l.dropoff) },
      ]} note={<>{l.estimatedMiles == null ? 'Leg mileage not recorded' : `Leg mileage ${l.estimatedMiles} mi`}{!(l.pickup?.street && l.dropoff?.street) && ' · Street addresses are shared after acceptance.'}</>} />)
        : <SplitRoute stops={[{ label: <>Pickup · {legDateText(o.pickup_date)} · {legTimeText(o.pickup_time, clock)}</>, value: o.pickup_area }, { label: 'Drop-off', value: o.destination_area }]} note="Selected-leg detail not recorded." />}
      <SplitFacts offers items={[['Current offer', <span className="portal-money">{money(o.amount_cents)}</span>], ['Original offer', <span className="portal-money">{money(o.original_offer_cents ?? o.amount_cents)}</span>], ['Trip mileage', o.estimated_miles == null ? 'Not recorded' : `${o.estimated_miles} mi`]]} />
      <OfferResponse inline key={x.key} offer={o} source={r.direction === 'sent'} onClose={() => undefined} backLabel="" markRead={touched === x.key} />
    </>; };

  const columns: ExportColumn<Row>[] = [
    { label: 'Trip ID', value: tripId }, { label: 'Record', value: x => x.l ? (x.mine ? 'My Marketplace posting' : 'Marketplace trip') : x.r!.direction === 'sent' ? 'Referral sent' : 'Referral received' },
    { label: 'Provider', value: who }, { label: 'Status', value: status },
    { label: 'Date', value: x => x.l ? (x.l.legs[0] ? day(x.l.legs[0].date) : '') : legDateText(x.r!.offer.referral_legs?.[0]?.date ?? x.r!.offer.pickup_date) },
    { label: 'Pickup time', value: x => x.l ? (x.l.legs[0] ? windowLabel(x.l.legs[0].pickupWindow) : '') : legTimeText(x.r!.offer.referral_legs?.[0]?.pickupTime ?? x.r!.offer.pickup_time, clock) },
    { label: 'Offered legs', value: x => x.l ? legsText(x.l) : (x.r!.offer.referral_legs ?? []).map(g => `Leg ${g.number} of ${g.legCount}`).join('; ') },
    { label: 'Pickup area', value: x => x.l ? x.l.legs[0]?.pickupArea : x.r!.offer.pickup_area }, { label: 'Drop-off area', value: x => x.l ? x.l.legs[x.l.legs.length - 1]?.dropoffArea : x.r!.offer.destination_area },
    { label: 'Trip type', value: x => x.l ? words(x.l.tripType) : tripTypeLabel(x.r!.offer.trip_type) }, { label: 'Service', value: x => x.l ? words(x.l.transportType) : tripTypeLabel(x.r!.offer.transport_type ?? x.r!.offer.service_type) },
    { label: 'Current offer', value: x => money(x.l ? x.l.amountCents : x.r!.offer.amount_cents) }, { label: 'Original offer', value: x => x.l ? '' : money(x.r!.offer.original_offer_cents ?? x.r!.offer.amount_cents) },
    { label: 'Trip mileage', value: x => x.l ? '' : x.r!.offer.estimated_miles }, { label: 'To first pickup', value: x => x.l && !x.mine ? bandLabel(x.l.distanceBand, 'Not available') : '' },
  ];
  // Legs carry only what the list already shows this provider: street lines appear after acceptance, never before.
  const record = (x: Row): CsvRows => x.l
    ? [[], ['Leg', 'Date', 'Pickup window', 'Pickup area', 'Drop-off window', 'Drop-off area', 'Leg mileage'], ...x.l.legs.map(g => [`${g.number} of ${x.l!.bookingLegCount}`, day(g.date), windowLabel(g.pickupWindow), g.pickupArea, windowLabel(g.dropoffWindow), g.dropoffArea, bandLabel(g.milesBand, 'Not available')])]
    : [[], ['Leg', 'Date', 'Pickup time', 'Appointment', 'Estimated drop-off', 'Pickup', 'Drop-off', 'Leg mileage'], ...(x.r!.offer.referral_legs ?? []).map(l => [legDirectionLabel(l), legDateText(l.date), legTimeText(l.pickupTime, clock), legTimeText(l.appointmentTime, clock), legTimeText(l.estimatedDropoffTime, clock), legAddressLine(l.pickup), legAddressLine(l.dropoff), l.estimatedMiles ?? 'Not recorded'])];

  const loading = offers.isLoading || acts.isLoading || (tab === 'marketplace' || tab === 'postings' ? m.loading : false);
  const marketNote = tab === 'marketplace' && feed && (!feed.entitled ? 'Marketplace trips from other providers are shown with an active Network membership.' : feed.base !== 'ok' ? `${feed.base === 'missing' ? 'Your operating base has not been added yet' : 'Your operating base has not been verified yet'}, so distance to a pickup cannot be measured and no Marketplace trips are listed.` : null);
  return <div className="min-w-0 space-y-5">
    <SplitBoard<Row> title="Network" sub="Review referrals and find trips near your operating base." label={`Network ${tab}`}
      actions={<>
        {(tab === 'received' || tab === 'sent') && <button type="button" className="psv-link" disabled={preview.active || !unread} onClick={async () => { setReadError(''); try { await markRead({ data: { view: readView } }); await counts.refetch(); } catch { setReadError('Network activity could not be marked read.'); } }}>{unread ? 'Mark activity as read' : 'Activity read ✓'}</button>}
        <button type="button" className="psv-btn" aria-expanded={radiusOpen} disabled={!feed} onClick={() => { setRadius(String(feed?.radiusMiles ?? '')); setRadiusOpen(!radiusOpen); }}>Radius · {feed?.radiusMiles ?? '—'} mi</button>
      </>}
      banner={<>{readError && <p role="alert" className="text-ds-error">{readError}</p>}{radiusOpen && <form className="psv-banner psv-bar" aria-label="Marketplace radius" onSubmit={async e => { e.preventDefault(); if (radiusValid && await m.setRadius(n)) setRadiusOpen(false); }}><label className="psv-grow">Miles from operating base (1 to 200) <input className="psv-btn" type="number" min={1} max={200} step={1} required value={radius} onChange={e => setRadius(e.target.value)} /></label><button type="submit" className="psv-btn psv-btn-primary" disabled={!radiusValid || m.busy}>Show marketplace</button><button type="button" className="psv-btn" onClick={() => setRadiusOpen(false)}>Close</button></form>}</>}
      tabs={[{ id: 'received', label: 'Received', count: sets.received.length }, { id: 'sent', label: 'Sent', count: sets.sent.length }, { id: 'marketplace', label: 'Marketplace', count: sets.marketplace.length }, { id: 'postings', label: 'My postings', count: sets.postings.length }, { id: 'history', label: 'History', count: sets.history.length }]}
      tab={tab} onTab={t => onTab(t as NetworkTab)} rows={sets[tab]} rowKey={x => x.key} item={item} detail={detail} onSelect={x => setTouched(x.key)}
      searchPlaceholder="Search provider, city or trip ID" searchText={x => [who(x), tripId(x), status(x), ...(x.l ? x.l.legs.flatMap(g => [g.pickupArea, g.dropoffArea]) : [x.r!.offer.pickup_area, x.r!.offer.destination_area])].join(' ')}
      filterLabel={tab === 'marketplace' || tab === 'postings' ? 'All trip types' : 'All statuses'} filterOf={x => x.l ? words(x.l.tripType) : status(x)}
      note={tab === 'marketplace' ? `Within ${feed?.radiusMiles ?? '—'} miles of your base` : tab === 'history' ? 'Completed referrals' : tab === 'postings' ? 'Your open postings' : 'One row per referral'}
      empty={marketNote || (tab === 'marketplace' ? 'No open Marketplace trips within your radius right now.' : tab === 'postings' ? 'You have no open Marketplace postings.' : tab === 'history' ? 'No completed referrals yet.' : `No referrals ${tab} yet.`)}
      body={loading ? <p role="status" className="ds-support">Loading…</p> : offers.error && acts.error && tab !== 'marketplace' && tab !== 'postings' ? <p role="alert" className="ds-support text-ds-error">Referrals couldn't load.</p> : (tab === 'marketplace' || tab === 'postings') && m.error ? <p role="alert" className="ds-support text-ds-error">Marketplace trips couldn't load. This list keeps trying on its own.</p> : undefined}
      csv={{ file: 'network', columns, record }} />
    {(tab === 'received' || tab === 'sent') && <MarketplaceActivitySection workspaceId={ws} direction={tab} onOpen={onListing} />}
  </div>;
}
