import type { MarketplaceFeed, MarketplaceListing } from '@/lib/marketplace.server';
import { milesBand, timeWindow } from '@/lib/marketplace-ranges';

/** Preview-only Marketplace data: synthetic, kept in memory, never saved or sent. Other open preview tabs learn of a demo posting through the page's own refresh. */
const leg = (number: number, pickupArea: string, dropoffArea: string, date: string, pickupTime: string, estimatedDropoffTime: string, estimatedMiles: number | null, appointmentTime: string | null = null) => ({ number, pickupArea, dropoffArea, date, pickupWindow: timeWindow(pickupTime), appointmentWindow: timeWindow(appointmentTime), dropoffWindow: timeWindow(estimatedDropoffTime, pickupTime), milesBand: milesBand(estimatedMiles) });
/** Synthetic base-to-first-pickup miles, used only to apply the preview radius; the listing itself carries a five-mile band. */
const DEMO_MILES: Record<string, number> = { 'demo-mkt-1': 12.4, 'demo-mkt-2': 64, 'demo-mkt-3': 140 };
const DEMO: MarketplaceListing[] = [
  { id: 'demo-mkt-1', listingCode: 'MKT-DEMO-01', postedBy: 'Gulfside Rides (Demo)', postedByMfnId: 'MFN-A-DEMO1', tripType: 'round_trip', transportType: 'wheelchair', legNumbers: [2], legCount: 1, bookingLegCount: 2, distanceBand: milesBand(12.4), amountCents: 8500, expiresAt: '2027-01-15T22:00:00Z', postedAt: '2026-12-16T14:00:00Z', legs: [leg(2, 'Kissimmee, FL', 'Orlando, FL', '2026-12-22', '08:18:00', '08:47:00', 12.4)] },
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
  return { radiusMiles: state.radius, base: 'ok', entitled: true, listings: DEMO.filter(l => (DEMO_MILES[l.id] ?? 0) <= state.radius), mine: [...state.posted] };
}
export function setPreviewMarketplaceRadius(miles: number) { state.radius = miles; tabs()?.postMessage({ radius: miles }); }
export function withdrawPreviewPosting(id: string) { state.posted = state.posted.filter(p => p.id !== id); tabs()?.postMessage({ posted: state.posted }); }
export function addPreviewPosting(p: { legs: MarketplaceListing['legs']; amountCents: number; expiresAt: string; bookingLegCount: number; tripType: string; transportType: string | null }) {
  const same = state.posted.find(x => x.legNumbers.join() === p.legs.map(l => l.number).join() && x.amountCents === p.amountCents);
  if (same) return { id: same.id, listingCode: same.listingCode, legNumbers: same.legNumbers, legCount: same.legCount, amountCents: same.amountCents, existing: true, located: true };
  const n = state.posted.length + 1, legs = [...p.legs].sort((a, b) => a.number - b.number);
  const listing: MarketplaceListing = { id: `demo-posted-${n}`, listingCode: `MKT-DEMO-P${n}`, postedBy: 'Your business (Demo)', postedByMfnId: null, tripType: p.tripType, transportType: p.transportType, legNumbers: legs.map(l => l.number), legCount: legs.length, bookingLegCount: p.bookingLegCount, distanceBand: null, amountCents: p.amountCents, expiresAt: p.expiresAt, postedAt: new Date().toISOString(), legs, mine: true, located: true, current: true };
  state.posted = [listing, ...state.posted]; tabs()?.postMessage({ posted: state.posted });
  return { id: listing.id, listingCode: listing.listingCode, legNumbers: listing.legNumbers, legCount: listing.legCount, amountCents: listing.amountCents, existing: false, located: true };
}
