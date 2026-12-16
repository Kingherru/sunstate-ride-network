/** Marketplace posting and discovery. Runs as the signed-in user; the database decides ownership, eligibility and what a prospective provider may see. */
import type { TimeWindow, MilesBand } from './marketplace-ranges';
import type { ReferralLeg } from './trip-network.functions';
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

/* ---- Pass 4: responding to a listing, confirming a counteroffer, award and history ---- */
export type MarketplaceState = 'open' | 'awarded' | 'awarded_to_you' | 'awarded_other' | 'withdrawn' | 'expired' | 'unavailable';
export type MarketplaceConnection = 'connected' | 'outgoing' | 'incoming' | 'none';
export type MarketplaceResponse = { id: string; kind: 'accept' | 'counter'; amountCents: number; status: 'pending' | 'awarded' | 'declined' | 'withdrawn' | 'superseded' | 'closed'; at: string };
export type MarketplaceHistory = { at: string; type: string; side: 'poster' | 'provider'; amountCents: number | null; by: string | null; about?: string | null };
/** Exact details exist only inside `awarded`, which the database adds for the posting provider and the awarded provider alone. */
export type MarketplaceAward = { amountCents: number; at: string; provider: string | null; providerMfnId: string | null; distributionId: string; offerId: string | null; pricePath: 'accept' | 'counter' | null; passenger: string | null; legs: ReferralLeg[] };
export type MarketplaceListingView = MarketplaceListing & { role: 'poster' | 'provider'; state: MarketplaceState; canRespond: boolean; canDecide: boolean; history: MarketplaceHistory[]; responses?: (MarketplaceResponse & { provider: string | null; providerMfnId: string | null; connection: MarketplaceConnection })[]; connection?: MarketplaceConnection; myResponse?: MarketplaceResponse | null; awarded?: MarketplaceAward };
export type MarketplaceActivityRow = MarketplaceListing & { role: 'poster' | 'provider'; state: MarketplaceState; pendingCounters?: number; awardedAmountCents?: number | null; awardedTo?: string | null; myResponse?: MarketplaceResponse | null };
export type MarketplaceActivity = { sent: MarketplaceActivityRow[]; received: MarketplaceActivityRow[] };
/** `ok:false` is an understandable outcome (someone else won, expired, withdrawn, changed), not a failure to retry blindly. */
export type MarketplaceActionResult = { ok: boolean; code: string; message?: string; already?: boolean; amountCents?: number; responseId?: string };

export async function readMarketplaceListing(context: any, workspaceId: string, listingId: string): Promise<MarketplaceListingView> {
  const { data, error } = await context.supabase.rpc('marketplace_listing_view', { _listing: listingId, _ws: workspaceId });
  if (error || !data) throw new Error(reason(error, 'This Marketplace listing is unavailable right now.'));
  return data as MarketplaceListingView;
}
export async function readMarketplaceActivity(context: any, workspaceId: string): Promise<MarketplaceActivity> {
  const { data, error } = await context.supabase.rpc('marketplace_activity', { _ws: workspaceId });
  if (error || !data) throw new Error(reason(error, 'Marketplace activity is unavailable right now.'));
  return data as MarketplaceActivity;
}
/** Accept the posted total, propose one alternative total for all offered legs, or withdraw a pending counter. A counter never awards anything. */
export async function respondToMarketplaceListing(context: any, input: { listingId: string; workspaceId: string; action: 'accept' | 'counter' | 'withdraw_counter'; amountCents: number }): Promise<MarketplaceActionResult> {
  const { data, error } = await context.supabase.rpc('marketplace_respond', { _listing: input.listingId, _ws: input.workspaceId, _action: input.action, _amount: input.amountCents });
  if (error || !data) throw new Error(reason(error, 'That response could not be saved. Nothing was changed.'));
  return data as MarketplaceActionResult;
}
/** The posting provider confirms one specific current counteroffer at exactly its proposed total, or declines it. */
export async function decideMarketplaceResponse(context: any, input: { responseId: string; action: 'confirm' | 'decline'; amountCents: number }): Promise<MarketplaceActionResult> {
  const { data, error } = await context.supabase.rpc('marketplace_decide', { _response: input.responseId, _action: input.action, _amount: input.amountCents });
  if (error || !data) throw new Error(reason(error, 'That decision could not be saved. Nothing was changed.'));
  return data as MarketplaceActionResult;
}
/** Existing Connections request, resolved server-side from the listing; independent of accepting and shares no contact details. */
export async function requestMarketplaceConnection(context: any, input: { listingId: string; workspaceId: string; responseId?: string | null }): Promise<{ status: MarketplaceConnection; created: boolean }> {
  const { data, error } = await context.supabase.rpc('marketplace_request_connection', { _listing: input.listingId, _ws: input.workspaceId, _response: input.responseId ?? null });
  if (error || !data) throw new Error(reason(error, 'A connection request could not be sent from here. Use Connections → Add Connection instead.'));
  return data as { status: MarketplaceConnection; created: boolean };
}
