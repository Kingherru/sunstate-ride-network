/** Marketplace posting and discovery. Runs as the signed-in user; the database decides ownership, eligibility and what a prospective provider may see. */
import type { TimeWindow, MilesBand } from './marketplace-ranges';
/** Listing cards carry ranges only: one-hour windows and five-mile bands, never an exact time, leg mileage or base distance. */
export type MarketplaceLeg = { number: number; pickupArea: string; dropoffArea: string; date: string; pickupWindow: TimeWindow | null; appointmentWindow: TimeWindow | null; dropoffWindow: TimeWindow | null; milesBand: MilesBand | null };
export type MarketplaceListing = { id: string; listingCode: string; postedBy: string | null; postedByMfnId: string | null; tripType: string; transportType: string | null; legNumbers: number[]; legCount: number; bookingLegCount: number; distanceBand: MilesBand | null; amountCents: number; expiresAt: string; postedAt: string; legs: MarketplaceLeg[]; mine?: boolean; located?: boolean; current?: boolean };
export type MarketplaceFeed = { radiusMiles: number; base: 'ok' | 'missing' | 'unverified'; entitled: boolean; listings: MarketplaceListing[]; mine: MarketplaceListing[] };
export type MarketplacePost = { id: string; listingCode: string; legNumbers: number[]; legCount: number; amountCents: number; existing: boolean; located: boolean };
export const MARKETPLACE_DEFAULT_RADIUS = 100, MARKETPLACE_MAX_RADIUS = 200;
export const UNLOCATED_MESSAGE = 'Posted, but the first offered pickup address could not be placed on the map, so nearby providers cannot find it yet. Correct that pickup street address, city and state on the booking, then post the same legs again.';

type Point = { lat: number; lng: number };
type Deps = { admin?: any; geocode?: (address: string) => Promise<Point | null> };
const GATEWAY = 'https://connector-gateway.lovable.dev/google_maps';
/** Database messages written for the person start with "Marketplace:"; anything else stays generic. */
const reason = (error: { message?: string } | null, fallback: string) => { const m = error?.message ?? ''; const at = m.indexOf('Marketplace: '); return at >= 0 ? m.slice(at + 13) : fallback; };

/** Existing approved mapping path. Only a full street-level match counts; an approximate or partial match is never used as a pickup. */
async function geocodeAddress(address: string): Promise<Point | null> {
  const lk = process.env['LOVABLE_API_KEY'], gk = process.env['GOOGLE_MAPS_API_KEY'];
  if (!lk || !gk) return null;
  const r = await fetch(`${GATEWAY}/maps/api/geocode/json?address=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${lk}`, 'X-Connection-Api-Key': gk } });
  if (!r.ok) { console.error(`Marketplace pickup lookup failed [${r.status}]`); return null; }
  const top = ((await r.json()) as any)?.results?.[0];
  const loc = top?.geometry?.location;
  if (!top || top.partial_match || top.geometry?.location_type === 'APPROXIMATE' || typeof loc?.lat !== 'number' || typeof loc?.lng !== 'number') return null;
  return { lat: loc.lat, lng: loc.lng };
}

export async function readMarketplace(context: any, workspaceId: string): Promise<MarketplaceFeed> {
  const { data, error } = await context.supabase.rpc('marketplace_feed', { _ws: workspaceId });
  if (error || !data) throw new Error(reason(error, 'Marketplace trips are unavailable right now.'));
  return data as MarketplaceFeed;
}

/** Posts the selected legs once. When the booking has no stored coordinates the first offered pickup is located from its own address; never from another stop, the sender's base or a guess. */
export async function postMarketplaceListing(context: any, input: { tripId: string; legIds: string[]; amountCents: number; expiresAt: string; acknowledged: boolean }, deps: Deps = {}): Promise<MarketplacePost & { message?: string }> {
  const { data, error } = await context.supabase.rpc('post_marketplace_listing', { _trip: input.tripId, _legs: input.legIds, _amount: input.amountCents, _expires: input.expiresAt, _ack: input.acknowledged });
  if (error || !data) throw new Error(reason(error, 'This posting could not be saved. Nothing was posted.'));
  const post = data as MarketplacePost;
  if (post.located) return post;
  try {
    const admin = deps.admin ?? (await import('@/integrations/supabase/client.server')).supabaseAdmin;
    const { data: rows } = await admin.rpc('marketplace_first_pickup', { _listing: post.id });
    const address = (Array.isArray(rows) ? rows[0] : rows)?.address as string | null | undefined;
    const point = address ? await (deps.geocode ?? geocodeAddress)(address) : null;
    if (address && point) { const { data: stored } = await admin.rpc('store_marketplace_pickup_location', { _listing: post.id, _lat: point.lat, _lng: point.lng, _key: address }); if (stored) return { ...post, located: true }; }
  } catch (e) { console.error('Marketplace pickup location failed', e instanceof Error ? e.message : e); }
  return { ...post, located: false, message: UNLOCATED_MESSAGE };
}

export async function withdrawMarketplaceListing(context: any, listingId: string) {
  const { error } = await context.supabase.rpc('withdraw_marketplace_listing', { _listing: listingId });
  if (error) throw new Error(reason(error, 'This posting could not be withdrawn.'));
  return { ok: true as const };
}
export async function saveMarketplaceRadius(context: any, workspaceId: string, miles: number) {
  const { data, error } = await context.supabase.rpc('set_marketplace_radius', { _ws: workspaceId, _miles: miles });
  if (error) throw new Error(reason(error, 'The Marketplace search radius could not be saved.'));
  return { radiusMiles: data as number };
}
