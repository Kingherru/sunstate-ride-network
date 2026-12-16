import type { MarketplaceFeed, MarketplaceListing, MarketplaceListingView, MarketplaceActivity, MarketplaceActivityRow, MarketplaceActionResult, MarketplaceResponse, MarketplaceHistory, MarketplaceState, MarketplaceConnection } from '@/lib/marketplace.server';
import type { ReferralLeg } from '@/lib/trip-network.functions';
import { milesBand, timeWindow } from '@/lib/marketplace-ranges';

/** Preview-only Marketplace data: synthetic, kept in memory, never saved or sent. Other open preview tabs learn of a demo posting through the page's own refresh. */
const leg = (number: number, pickupArea: string, dropoffArea: string, date: string, pickupTime: string, estimatedDropoffTime: string, estimatedMiles: number | null, appointmentTime: string | null = null) => ({ number, pickupArea, dropoffArea, date, pickupWindow: timeWindow(pickupTime), appointmentWindow: timeWindow(appointmentTime), dropoffWindow: timeWindow(estimatedDropoffTime, pickupTime), milesBand: milesBand(estimatedMiles) });
/** Synthetic base-to-first-pickup miles, used only to apply the preview radius; the listing itself carries a five-mile band. */
const DEMO_MILES: Record<string, number> = { 'demo-mkt-1': 12.4, 'demo-mkt-2': 64, 'demo-mkt-3': 140 };
const DEMO: MarketplaceListing[] = [
  { id: 'demo-mkt-1', listingCode: 'MKT-DEMO-01', postedBy: 'Gulfside Rides (Demo)', postedByMfnId: 'MFN-A-DEMO1', tripType: 'round_trip', transportType: 'wheelchair', legNumbers: [2], legCount: 1, bookingLegCount: 2, distanceBand: milesBand(12.4), amountCents: 12400, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-16T14:00:00Z', legs: [leg(2, 'Kissimmee, FL', 'Orlando, FL', '2026-12-22', '08:18:00', '08:47:00', 12.4)] },
  { id: 'demo-mkt-2', listingCode: 'MKT-DEMO-02', postedBy: 'Bayline Transport (Demo)', postedByMfnId: 'MFN-A-DEMO2', tripType: 'multi_trip', transportType: 'ambulatory', legNumbers: [2, 4], legCount: 2, bookingLegCount: 4, distanceBand: milesBand(64), amountCents: 24000, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-16T13:00:00Z', legs: [leg(2, 'Lakeland, FL', 'Tampa, FL', '2026-12-23', '10:00:00', '10:50:00', 35.1), leg(4, 'St. Petersburg, FL', 'Clearwater, FL', '2026-12-23', '23:40:00', '00:10:00', null)] },
  { id: 'demo-mkt-3', listingCode: 'MKT-DEMO-03', postedBy: 'First Coast Mobility (Demo)', postedByMfnId: 'MFN-A-DEMO3', tripType: 'one_way', transportType: 'stretcher', legNumbers: [1], legCount: 1, bookingLegCount: 1, distanceBand: milesBand(140), amountCents: 16000, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-16T12:00:00Z', legs: [leg(1, 'Jacksonville, FL', 'St. Augustine, FL', '2026-12-24', '08:30:00', '09:25:00', 41.2, '09:30:00')] },
];
const state = { radius: 100, posted: [] as MarketplaceListing[] };
let channel: BroadcastChannel | null = null;
function tabs() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!channel) { channel = new BroadcastChannel('mfn-preview-marketplace'); channel.onmessage = e => { const d = e.data as { posted?: MarketplaceListing[]; radius?: number }; if (Array.isArray(d?.posted)) state.posted = d.posted; if (typeof d?.radius === 'number') state.radius = d.radius; }; }
  return channel;
}
export function previewMarketplaceFeed(): MarketplaceFeed {
  tabs();
  return { radiusMiles: state.radius, base: 'ok', entitled: true, listings: DEMO.filter(l => (DEMO_MILES[l.id] ?? 0) <= state.radius && stateOf(l.id) === 'open'), mine: [OWN, ...state.posted].filter(l => stateOf(l.id) === 'open') };
}
export function setPreviewMarketplaceRadius(miles: number) { state.radius = miles; tabs()?.postMessage({ radius: miles }); }
export function withdrawPreviewPosting(id: string) { const n = negotiation(id); if (n.state !== 'open') return; n.state = 'withdrawn'; note(n, 'listing_withdrawn', 'poster', null, YOU); for (const r of n.responses) if (r.status === 'pending') { r.status = 'closed'; note(n, 'closed_listing_withdrawn', 'poster', r.amountCents, YOU, r.provider); } }
export function addPreviewPosting(p: { legs: MarketplaceListing['legs']; amountCents: number; expiresAt: string; bookingLegCount: number; tripType: string; transportType: string | null }) {
  const same = state.posted.find(x => x.legNumbers.join() === p.legs.map(l => l.number).join() && x.amountCents === p.amountCents);
  if (same) return { id: same.id, listingCode: same.listingCode, legNumbers: same.legNumbers, legCount: same.legCount, amountCents: same.amountCents, existing: true, located: true };
  const n = state.posted.length + 1, legs = [...p.legs].sort((a, b) => a.number - b.number);
  const listing: MarketplaceListing = { id: `demo-posted-${n}`, listingCode: `MKT-DEMO-P${n}`, postedBy: 'Your business (Demo)', postedByMfnId: null, tripType: p.tripType, transportType: p.transportType, legNumbers: legs.map(l => l.number), legCount: legs.length, bookingLegCount: p.bookingLegCount, distanceBand: null, amountCents: p.amountCents, expiresAt: p.expiresAt, postedAt: new Date().toISOString(), legs, mine: true, located: true, current: true };
  state.posted = [listing, ...state.posted]; tabs()?.postMessage({ posted: state.posted });
  return { id: listing.id, listingCode: listing.listingCode, legNumbers: listing.legNumbers, legCount: listing.legCount, amountCents: listing.amountCents, existing: false, located: true };
}

/* ---- Pass 4 preview: responses, award and history. Synthetic and in memory only; nothing is saved, sent or charged. ---- */
const YOU = 'Your business (Demo)';
type DemoResponse = MarketplaceResponse & { provider: string; providerMfnId: string | null; connection: MarketplaceConnection; mine: boolean };
type Negotiation = { state: MarketplaceState; responses: DemoResponse[]; history: MarketplaceHistory[]; connection: MarketplaceConnection; awarded?: { amountCents: number; at: string; provider: string; providerMfnId: string | null; pricePath: 'accept' | 'counter' } };
/** A demo posting of your own with two counteroffers waiting, and one listing another provider already won. */
const OWN: MarketplaceListing = { id: 'demo-own-1', listingCode: 'MKT-DEMO-10', postedBy: YOU, postedByMfnId: null, tripType: 'multi_trip', transportType: 'ambulatory', legNumbers: [2, 4], legCount: 2, bookingLegCount: 4, distanceBand: null, amountCents: 15000, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-16T11:00:00Z', legs: [leg(2, 'Winter Park, FL', 'Sanford, FL', '2026-12-28', '10:20:00', '11:05:00', 17.3), leg(4, 'Orlando, FL', 'Kissimmee, FL', '2026-12-28', '14:10:00', '14:55:00', 21.8)], mine: true, located: true, current: true };
const CLOSED: MarketplaceListing = { id: 'demo-mkt-4', listingCode: 'MKT-DEMO-04', postedBy: 'Suncoast Medical Rides (Demo)', postedByMfnId: 'MFN-A-DEMO4', tripType: 'one_way', transportType: 'ambulatory', legNumbers: [1], legCount: 1, bookingLegCount: 1, distanceBand: milesBand(22), amountCents: 9000, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-15T15:00:00Z', legs: [leg(1, 'Sarasota, FL', 'Bradenton, FL', '2026-12-20', '13:00:00', '13:35:00', 14.2)] };
const negotiations: Record<string, Negotiation> = {
  'demo-own-1': { state: 'open', connection: 'none', history: [{ at: '2026-12-16T11:00:00Z', type: 'posted', side: 'poster', amountCents: 15000, by: YOU }, { at: '2026-12-16T12:10:00Z', type: 'counter_submitted', side: 'provider', amountCents: 13800, by: 'Bayline Transport (Demo)' }, { at: '2026-12-16T12:40:00Z', type: 'counter_submitted', side: 'provider', amountCents: 14400, by: 'First Coast Mobility (Demo)' }],
    responses: [{ id: 'demo-resp-2', kind: 'counter', amountCents: 14400, status: 'pending', at: '2026-12-16T12:40:00Z', provider: 'First Coast Mobility (Demo)', providerMfnId: 'MFN-A-DEMO3', connection: 'connected', mine: false }, { id: 'demo-resp-1', kind: 'counter', amountCents: 13800, status: 'pending', at: '2026-12-16T12:10:00Z', provider: 'Bayline Transport (Demo)', providerMfnId: 'MFN-A-DEMO2', connection: 'none', mine: false }] },
  'demo-mkt-4': { state: 'awarded_other', connection: 'incoming', history: [{ at: '2026-12-15T15:00:00Z', type: 'posted', side: 'poster', amountCents: 9000, by: CLOSED.postedBy }, { at: '2026-12-15T16:00:00Z', type: 'counter_submitted', side: 'provider', amountCents: 9800, by: YOU }, { at: '2026-12-15T17:30:00Z', type: 'closed_other_awarded', side: 'poster', amountCents: 9800, by: CLOSED.postedBy }],
    responses: [{ id: 'demo-resp-3', kind: 'counter', amountCents: 9800, status: 'closed', at: '2026-12-15T16:00:00Z', provider: YOU, providerMfnId: null, connection: 'none', mine: true }] },
};
const everyListing = () => [...DEMO, CLOSED, OWN, ...state.posted];
const find = (id: string) => everyListing().find(l => l.id === id);
const mineOf = (l: MarketplaceListing) => !!l.mine;
function negotiation(id: string): Negotiation { const l = find(id); return negotiations[id] ??= { state: 'open', connection: 'none', responses: [], history: l ? [{ at: l.postedAt, type: 'posted', side: 'poster', amountCents: l.amountCents, by: l.postedBy }] : [] }; }
const stateOf = (id: string): MarketplaceState => negotiations[id]?.state ?? 'open';
const note = (n: Negotiation, type: string, side: 'poster' | 'provider', amountCents: number | null, by: string | null, about?: string) => { n.history.push({ at: new Date().toISOString(), type, side, amountCents, by, ...(about ? { about } : {}) }); };
let seq = 10;
/** Synthetic exact details, shown only after a demo award. */
const exactLegs = (l: MarketplaceListing): ReferralLeg[] => l.legs.map((x, i) => ({ id: `${l.id}-leg-${x.number}`, key: `leg-${x.number}`, sequence: x.number - 1, number: x.number, legCount: l.bookingLegCount, date: x.date, pickupTime: x.pickupWindow ? `${x.pickupWindow.start.slice(0, 3)}${i ? '10' : '18'}:00` : null, appointmentTime: null, estimatedDropoffTime: x.dropoffWindow ? `${x.dropoffWindow.start.slice(0, 3)}${i ? '55' : '47'}:00` : null, estimatedMiles: x.milesBand ? x.milesBand.min + 2.4 : null,
  pickup: { street: `${100 + x.number} Demo Pickup St`, city: x.pickupArea.split(',')[0] ?? null, state: 'FL', zip: '32801', unit: null, building: null, accessCode: null }, dropoff: { street: `${200 + x.number} Demo Clinic Ave`, city: x.dropoffArea.split(',')[0] ?? null, state: 'FL', zip: '32803', unit: 'Suite 2', building: null, accessCode: null } }) as ReferralLeg);
export function previewListingView(id: string): MarketplaceListingView {
  const l = find(id); if (!l) throw new Error('This listing is not available to your account');
  const n = negotiation(id), poster = mineOf(l), own = n.responses.filter(r => r.mine)[0] ?? null;
  const entitled = !!n.awarded && (poster || n.state === 'awarded_to_you');
  return { ...l, role: poster ? 'poster' : 'provider', state: n.state, canRespond: !poster && n.state === 'open', canDecide: poster,
    history: n.history.filter(h => poster || h.side === 'poster' || h.by === YOU).map(h => ({ ...h })),
    ...(poster ? { responses: n.responses.filter(r => r.status !== 'superseded').map(r => ({ ...r })) } : { connection: n.connection, myResponse: own ? { id: own.id, kind: own.kind, amountCents: own.amountCents, status: own.status, at: own.at } : null }),
    ...(entitled && n.awarded ? { awarded: { ...n.awarded, distributionId: `${id}-referral`, offerId: null, passenger: 'Demo P', legs: exactLegs(l) } } : {}) };
}
export function previewMarketplaceActivity(): MarketplaceActivity {
  const row = (l: MarketplaceListing): MarketplaceActivityRow => { const n = negotiation(l.id), own = n.responses.find(r => r.mine); return mineOf(l)
    ? { ...l, role: 'poster', state: n.state, pendingCounters: n.responses.filter(r => r.status === 'pending' && r.kind === 'counter').length, awardedAmountCents: n.awarded?.amountCents ?? null, awardedTo: n.awarded?.provider ?? null }
    : { ...l, role: 'provider', state: n.state, awardedAmountCents: n.state === 'awarded_to_you' ? n.awarded?.amountCents ?? null : null, myResponse: own ? { id: own.id, kind: own.kind, amountCents: own.amountCents, status: own.status, at: own.at } : null }; };
  return { sent: [...state.posted, OWN].map(row), received: [...DEMO, CLOSED].filter(l => negotiations[l.id]?.responses.some(r => r.mine)).map(row) };
}
const closedResult = (n: Negotiation): MarketplaceActionResult | null => n.state === 'open' ? null : { ok: false, code: n.state === 'withdrawn' ? 'withdrawn' : n.state === 'expired' ? 'expired' : 'taken', message: n.state === 'withdrawn' ? 'The posting provider withdrew this listing.' : n.state === 'awarded_other' ? 'Another provider was awarded this listing first. Nothing changed for you.' : 'This listing has already been awarded.' };
function award(l: MarketplaceListing, n: Negotiation, r: DemoResponse) {
  r.status = 'awarded'; n.state = mineOf(l) ? 'awarded' : 'awarded_to_you';
  n.awarded = { amountCents: r.amountCents, at: new Date().toISOString(), provider: r.provider, providerMfnId: r.providerMfnId, pricePath: r.kind };
  for (const o of n.responses) if (o !== r && o.status === 'pending') { o.status = 'closed'; note(n, 'closed_other_awarded', 'poster', o.amountCents, l.postedBy, o.provider); }
  note(n, 'awarded', r.kind === 'counter' ? 'poster' : 'provider', r.amountCents, r.kind === 'counter' ? l.postedBy : r.provider, r.provider);
}
export function previewRespond(id: string, action: 'accept' | 'counter' | 'withdraw_counter', amountCents: number): MarketplaceActionResult {
  const l = find(id); if (!l || mineOf(l)) throw new Error('You posted this listing');
  const n = negotiation(id), pending = n.responses.find(r => r.mine && r.status === 'pending');
  if (action === 'withdraw_counter') { if (pending) { pending.status = 'withdrawn'; note(n, 'counter_withdrawn', 'provider', pending.amountCents, YOU); } return { ok: true, code: 'counter_withdrawn' }; }
  if (n.state === 'awarded_to_you') return { ok: true, code: 'awarded', already: true, amountCents: n.awarded?.amountCents ?? amountCents };
  const closed = closedResult(n); if (closed) return closed;
  if (action === 'counter' && amountCents === l.amountCents) throw new Error('That is the posted total — use Accept instead of a counteroffer');
  if (action === 'counter' && pending?.amountCents === amountCents) return { ok: true, code: 'counter_pending', already: true, responseId: pending.id, amountCents };
  if (pending) pending.status = 'superseded';
  const r: DemoResponse = { id: `demo-resp-${++seq}`, kind: action === 'accept' ? 'accept' : 'counter', amountCents: action === 'accept' ? l.amountCents : amountCents, status: 'pending', at: new Date().toISOString(), provider: YOU, providerMfnId: null, connection: 'none', mine: true };
  n.responses.unshift(r);
  if (action === 'accept') { note(n, 'accepted_as_posted', 'provider', r.amountCents, YOU); award(l, n, r); return { ok: true, code: 'awarded', already: false, amountCents: r.amountCents }; }
  note(n, 'counter_submitted', 'provider', amountCents, YOU);
  return { ok: true, code: 'counter_pending', already: false, responseId: r.id, amountCents };
}
export function previewDecide(responseId: string, action: 'confirm' | 'decline', amountCents: number): MarketplaceActionResult {
  const l = everyListing().find(x => negotiations[x.id]?.responses.some(r => r.id === responseId)); if (!l || !mineOf(l)) throw new Error('Only the posting provider can decide this counteroffer');
  const n = negotiation(l.id), r = n.responses.find(x => x.id === responseId)!;
  if (action === 'decline') { if (r.status !== 'pending') return { ok: false, code: 'changed', message: 'This counteroffer is no longer pending.' }; r.status = 'declined'; note(n, 'counter_declined', 'poster', r.amountCents, l.postedBy, r.provider); return { ok: true, code: 'declined' }; }
  if (n.awarded && r.status === 'awarded') return { ok: true, code: 'awarded', already: true, amountCents: r.amountCents };
  const closed = closedResult(n); if (closed) return closed;
  if (r.status !== 'pending' || r.amountCents !== amountCents) return { ok: false, code: 'changed', message: "This counteroffer was changed or withdrawn. Review the provider's latest total before confirming." };
  note(n, 'counter_confirmed', 'poster', r.amountCents, l.postedBy, r.provider); award(l, n, r);
  return { ok: true, code: 'awarded', already: false, amountCents: r.amountCents };
}
export function previewRequestConnection(id: string, responseId?: string | null): { status: MarketplaceConnection; created: boolean } {
  const n = negotiation(id), target = responseId ? n.responses.find(r => r.id === responseId) : null, current = target ? target.connection : n.connection;
  if (current !== 'none') return { status: current, created: false };
  if (target) target.connection = 'outgoing'; else n.connection = 'outgoing';
  return { status: 'outgoing', created: true };
}
