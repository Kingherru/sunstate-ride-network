import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { distributionInput } from '@/lib/trip-network-rules';
import { releasedReferralLegs } from './trip-table-legs';
import {assertCheckoutConsent,TERMS_VERSION,PAYMENT_POLICY_VERSION} from './payment-policy';


/** Paid Referral Network add-on (or shared trial) gates live referral activity; Master Admin is exempt. */
async function entitledWorkspaces(supabase: any, userId: string): Promise<{ admin: boolean; ids: Set<string> }> {
  const { data: admin } = await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' });
  const { data: rows } = await supabase.from('workspace_members').select('workspace_id,workspaces!inner(account_type,status)').eq('user_id', userId).is('removed_at', null).eq('workspaces.account_type', 'provider').eq('workspaces.status', 'active');
  const ids = new Set<string>();
  for (const r of rows ?? []) { const { data: ok } = await supabase.rpc('provider_network_entitled', { _ws: r.workspace_id }); if (ok) ids.add(r.workspace_id); }
  return { admin: !!admin, ids };
}
async function requireNetworkAddon(supabase: any, userId: string) {
  const e = await entitledWorkspaces(supabase, userId);
  if (!e.admin && e.ids.size === 0) throw new Error('The Referral Network add-on is required for Network referrals. Activate it under Settings → Membership.');
}

export type ReferralAddress = { street: string | null; city: string | null; state: string | null; zip: string | null; unit: string | null; building: string | null; accessCode: string | null };
export type ReferralLeg = { id: string; key: string; sequence: number; number: number; legCount: number; date: string; pickupTime: string | null; appointmentTime: string | null; estimatedDropoffTime: string | null; estimatedMiles: number | null; pickup: ReferralAddress; dropoff: ReferralAddress };
export type NetworkOffer = { id: string; mfn_id: string; wave_id?: string; distribution_id: string; source_mfn_id: string; sender_mfn_id?: string | null; receiver_business?: string | null; receiver_mfn_id?: string | null; service_type: string; transport_type?: string; pickup_area: string; destination_area: string; pickup_date: string; pickup_time: string; trip_type: string; estimated_miles: number | null; amount_cents: number; original_offer_cents?: number; capability: string; expires_at: string; status: string; provider_workspace_id: string; referral_mode?: 'broad' | 'directed'; referral_legs?: ReferralLeg[] };
export type NetworkActivity = { id: string; request_id?: string; trip_id?: string; mfn_id: string; source_mfn_id: string; source_business: string | null; receiver_business?: string | null; receiver_mfn_id?: string | null; service_type?: string; transport_type?: string; trip_type?: string; estimated_miles?: number | null; referral_mode?: 'broad' | 'directed'; intended_receiver_workspace_id?: string | null; referral_legs?: ReferralLeg[]; pickup_area: string; destination_area: string; pickup_date: string; pickup_time: string; capability: string; amount_cents: number; expires_at: string; status: string; current_radius: number | null; can_manage: boolean; offers: NetworkOffer[]; waves: { id: string; radius_miles: number; sent_at: string }[]; negotiations: { id: string; offer_id: string; side: string; action: string; amount_cents: number | null; business_note: string | null; created_at: string }[]; events: { id: string; event_type: string; created_at: string; actor_mfn_id: string | null }[] };
export const listNetworkOffers = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('network_list_offers');
  if (error) throw new Error('Could not load offers.');
  const e = await entitledWorkspaces(context.supabase, context.userId);
  const {data:explanations}=await context.supabase.from('provider_trip_offers').select('id,match_explanation');
  return ((data ?? []) as unknown as NetworkOffer[]).filter(o => e.admin || e.ids.has(o.provider_workspace_id)).map(o=>({...o,match_explanation:explanations?.find(e=>e.id===o.id)?.match_explanation??[]}));
});
/** Accepted referral leg detail for the receiver's own trip tables: the same authorized offer read, narrowed on the server to accepted offers of the caller's entitled workspaces for the named referrals. Pending offers and other legs never leave the server. */
export const listReleasedReferralLegs = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ distributionIds: z.array(z.string().uuid()).max(1000) }).strict().parse(v))
  .handler(async ({ data, context }) => {
    if (!data.distributionIds.length) return [];
    const { data: offers, error } = await context.supabase.rpc('network_list_offers');
    if (error) return [];
    const e = await entitledWorkspaces(context.supabase, context.userId);
    return releasedReferralLegs((offers ?? []) as unknown as NetworkOffer[], new Set(data.distributionIds), ws => e.ids.has(ws));
  });
export const listNetworkActivity = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc('network_list_activity');
  if (error) throw new Error('Could not load network activity.');
  return (data ?? []) as unknown as NetworkActivity[];
});
export const createNetworkDistribution = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => distributionInput.parse(i))
  .handler(async ({ data, context }) => {
    await requireNetworkAddon(context.supabase, context.userId);
    if(data.trip_id){
      assertCheckoutConsent(data.policyConsent);
      const {data:id,error}=data.referral_mode==='directed'?await (context.supabase as any).rpc('prepare_directed_leg_referral',{_trip:data.trip_id,_legs:data.leg_ids,_receiver:data.intended_receiver_workspace_id,_amount:data.amount_cents,_expires:data.expires_at,_terms:TERMS_VERSION,_refund:PAYMENT_POLICY_VERSION}):data.leg_ids?await (context.supabase as any).rpc('prepare_leg_referral',{_trip:data.trip_id,_legs:data.leg_ids,_amount:data.amount_cents,_expires:data.expires_at,_terms:TERMS_VERSION,_refund:PAYMENT_POLICY_VERSION}):await context.supabase.rpc('prepare_owned_trip_referral',{_trip:data.trip_id,_amount:data.amount_cents,_expires:data.expires_at,_terms:TERMS_VERSION,_refund:PAYMENT_POLICY_VERSION});
      if(error)throw new Error('Referral preparation is off or approved processing recovery / owned invoice linkage is unavailable. No offer was sent or funded.');
      // Authorized by the RPC above; fill per-leg miles so both parties see real values.
      { const { ensureTripLegMiles } = await import('./leg-miles.server'); await ensureTripLegMiles(data.trip_id); }
      return {id:id as string};
    }
    const { data: id, error } = await context.supabase.rpc('network_create_distribution', { _request: data.request_id, _trip: data.trip_id, _amount: data.amount_cents, _expires: data.expires_at });
    if (error) throw new Error(error.message);
    if (data.payment_responsibility_confirmed) await context.supabase.rpc('network_ack_payment_responsibility', { _distribution: id as string });
    return { id: id as string };
  });
export const sendNetworkWave = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ distribution_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await requireNetworkAddon(context.supabase, context.userId);
    const { data: result, error } = await context.supabase.rpc('network_send_wave', { _distribution: data.distribution_id });
    if (error) throw new Error(error.message);
    return result as { radius: number; recipients: number };
  });
export const acceptNetworkOffer = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ offer_id: z.string().uuid(), approve_counter: z.boolean().default(false), amount_cents:z.number().int().positive(), offer_version:z.string().datetime() }).parse(i))
  .handler(async ({ data, context }) => {
    await requireNetworkAddon(context.supabase, context.userId);
    const { data: result, error } = await context.supabase.rpc('pilot_accept_offer', { _offer: data.offer_id, _approve: data.approve_counter, _amount:data.amount_cents,_version:data.offer_version });
    if (error) throw new Error(error.message);
    const r = result as { ok: boolean; error?: string; trip_id?: string; already?: boolean };
    // Retried acceptance: an offer already accepted at the same amount is reported as accepted, never re-applied.
    if (!r.ok) { const { data: prior } = await (context.supabase as any).from('provider_trip_offers').select('status,amount_cents').eq('id', data.offer_id).maybeSingle(); if (prior?.status === 'accepted' && prior.amount_cents === data.amount_cents) return { ok: true, already: true }; }
    return r;
  });
export const respondNetworkOffer = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ offer_id: z.string().uuid(), action: z.enum(['counter','decline','revise','reject_counter']), amount_cents: z.number().int().positive().optional(), business_note: z.string().trim().max(300).optional(), expires_at: z.string().datetime().optional(), reason: z.enum(['no_driver','no_vehicle','schedule','distance','rate','other','no_availability','outside_service_area','payment_too_low']).optional() }).parse(i))
  .handler(async ({ data, context }) => {
    await requireNetworkAddon(context.supabase, context.userId);
    const { data: result, error } = await context.supabase.rpc('network_respond_offer', { _offer: data.offer_id, _action: data.action, _amount: data.amount_cents, _note: data.business_note, _expires: data.expires_at, _reason: data.reason });
    if (error) throw new Error(error.message);
    return result as { ok: boolean; error?: string };
  });
export const getNetworkSettings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('trip_network_settings').select('*').eq('id', true).maybeSingle();
  if (error) throw new Error('Could not load distribution settings.');
  return data;
});
export const saveNetworkSettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ wave_50_delay_minutes: z.number().int().positive().nullable(), wave_100_delay_minutes: z.number().int().positive().nullable(), wave_200_delay_minutes: z.number().int().positive().nullable(),max_candidates:z.number().int().min(1).max(25).default(5),response_minutes:z.number().int().min(5).max(1440).default(60),max_radius:z.union([z.literal(20),z.literal(50),z.literal(100),z.literal(200)]).default(200) }).parse(i))
  .handler(async ({ data, context }) => {
    const {data:master}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!master)throw new Error('Only the Master Admin may change distribution settings.');
    const { error } = await context.supabase.from('trip_network_settings').upsert({ id: true, ...data, automatic_expansion: false, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error('Only the Master Admin may change distribution settings.');
    return { ok: true };
  });
/** Safe source-only review; no patient fields are returned to this screen. */
export const getDistributionReadiness = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ request_id: z.string().uuid().optional(), trip_id: z.string().uuid().optional() }).refine(i => !!i.request_id !== !!i.trip_id).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = data.request_id
      ? await context.supabase.from('ride_requests').select('id,mfn_id,workspace_id,transport_type,trip_kind,pickup_city,dropoff_city,pickup_date,pickup_time,trip_type,distance_miles,pickup_lat,pickup_lng,is_test,status').eq('id', data.request_id).maybeSingle()
      : await context.supabase.from('trips').select('id,display_id,transport_type,trip_kind,pickup_city,dropoff_city,pickup_date,pickup_time,round_trip,distance_miles,pickup_lat,pickup_lng,status').eq('id', data.trip_id ?? '').maybeSingle();
    if (error || !row) throw new Error('Source not available.');
    const r = row as any;
    const { data: can } = data.request_id ? await context.supabase.rpc('admin_can', { _section: 'requests', _level: 'manage' }) : { data: true };
    let sourceWorkspace = r.workspace_id as string | undefined;
    if (data.trip_id) {
      const { data: trip } = await context.supabase.from('trips').select('ride_request_id,created_by').eq('id',data.trip_id).maybeSingle();
      if (trip?.ride_request_id) { const {data: source} = await context.supabase.from('ride_requests').select('workspace_id').eq('id',trip.ride_request_id).maybeSingle(); sourceWorkspace = source?.workspace_id ?? undefined; }
      else if (trip?.created_by) { const {data: memberships} = await context.supabase.from('workspace_members').select('workspace_id,workspaces!inner(status)').eq('user_id',trip.created_by).is('removed_at',null).eq('workspaces.status','active'); if(memberships?.length===1) sourceWorkspace=memberships[0].workspace_id; }
    }
    const { data: scope } = data.request_id ? await context.supabase.rpc('admin_can_account', { _workspace_id: r.workspace_id }) : sourceWorkspace ? await context.supabase.rpc('network_workspace_access',{_ws:sourceWorkspace,_manage:true}) : {data:false};
    if (!can || !scope) throw new Error('Distribution permission required.');
    const missing = [!r.pickup_city && 'Pickup area', !r.dropoff_city && 'Destination area', !r.pickup_date && 'Date', !r.pickup_time && 'Time', (r.pickup_lat == null || r.pickup_lng == null) && 'Reliable pickup coordinates', r.trip_kind === 'medical_delivery' && 'Medical Delivery offers are not enabled', r.is_test && 'Test sources cannot be distributed'].filter(Boolean) as string[];
    return { source_workspace_id:sourceWorkspace, source_id: r.mfn_id || r.display_id, service_type: r.transport_type, pickup_area: r.pickup_city, destination_area: r.dropoff_city, pickup_date: r.pickup_date, pickup_time: r.pickup_time, trip_type: r.trip_type || (r.round_trip ? 'round_trip' : 'one_way'), estimated_miles: r.distance_miles, missing };
  });
export const markNetworkAttention = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
  const {data,error}=await context.supabase.rpc('network_mark_attention'); if(error) throw new Error(error.message); return data;
});
export const removeNetworkDistribution = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({distributionId:z.string().uuid()}).strict().parse(i)).handler(async({data,context})=>{
  await requireNetworkAddon(context.supabase,context.userId);
  const {error}=await context.supabase.rpc('withdraw_nearby_distribution',{_distribution:data.distributionId});
  if(error)throw new Error('This referral cannot be removed after it is awarded or completed.');return {ok:true};
 });
export const getOfferHistory = createServerFn({method:'GET'}).middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({offer_id:z.string().uuid()}).parse(i)).handler(async({data,context})=>{
  const {data:history,error}=await context.supabase.rpc('network_offer_safe_history',{_offer:data.offer_id});
  if(error) throw new Error('Could not load history.'); return (history??[]) as unknown as {id:string;side:string;action:string;amount_cents:number|null;business_note:string|null;created_at:string;actor_mfn_id?:string|null;actor_business?:string|null;reason?:string|null}[];
 });
export const listNetworkEligibility = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data,error}=await context.supabase.rpc('network_list_eligibility'); if(error)throw new Error('Master Admin required.');
 return (data??[]) as unknown as {workspace_id:string;business_name:string;mfn_id:string;address:string|null;lat:number|null;lng:number|null;services:string[];verified_at:string|null}[];
});
export const verifyNetworkBase = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
 .inputValidator((i:unknown)=>z.object({workspace_id:z.string().uuid(),address:z.string().trim().min(1).max(300),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),services:z.array(z.enum(['ambulatory','wheelchair','stretcher'])).min(1)}).parse(i))
 .handler(async({data,context})=>{const {error}=await context.supabase.rpc('network_set_service_base',{_workspace:data.workspace_id,_address:data.address,_lat:data.lat,_lng:data.lng,_services:data.services});if(error)throw new Error(error.message);return {ok:true};});
export type OfferSafeDetail = {
  offer_version?:string;pilot_reason?:string;match_explanation?:string[];sender_business?:string;sender_mfn_id?:string|null;activity_revision?:number;can_message?:boolean;pickup_timezone?:string;
  offer_mfn_id: string; status: string; viewer: 'sender' | 'receiver'; distribution_stage_miles: number | null; distribution_status: string; referral_mode?: 'broad' | 'directed'; trip_type?: string; transport_type?: string; original_offer_cents?: number; decline_reason?: string | null; receiver_business?: string | null; receiver_mfn_id?: string | null; referral_legs?: ReferralLeg[];
  stages: { radius_miles: number; sent_at: string }[]; versions: { side: string; action: string; amount_cents: number | null; created_at: string }[];
  events: { event_type: string; created_at: string }[]; latest_negotiation: { side: string; action: string; amount_cents: number | null; created_at: string } | null;
  verification_tier: string | null; receiver_payout_cents: number; network_fee_cents: number; processing_fee_rule: string; sender_total_before_processing_cents: number;
  payment_ack_at: string | null; accepted: boolean; actions: { accept: boolean; counter: boolean; decline: boolean };
};
/** Safe pre-acceptance fields plus the exact actions the server allows this viewer right now. */
export const getOfferSafeDetail = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ offer_id: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { data: d, error } = await context.supabase.rpc('network_offer_safe_detail', { _offer: data.offer_id });
    if (error || !d) throw new Error('Offer details are not available.');
    return d as unknown as OfferSafeDetail;
  });
export const readOfferWatermarks=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({ids:z.array(z.string().uuid()).max(500)}).strict().parse(i)).handler(async({data,context})=>{const {data:rows,error}=await context.supabase.rpc('offer_read_state',{_ids:data.ids});if(error)throw new Error('Offer read state unavailable.');return rows as unknown as {id:string;revision:number;unread:boolean}[];});
export const markOffersRead=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({items:z.array(z.object({id:z.string().uuid(),revision:z.number().int().positive()})).max(500)}).strict().parse(i)).handler(async({data,context})=>{const {error}=await context.supabase.rpc('mark_offers_read',{_items:data.items});if(error)throw new Error('Offer read markers were not saved.');return {ok:true};});
export const openOfferConversation=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((i:unknown)=>z.object({offerId:z.string().uuid()}).strict().parse(i)).handler(async({data,context})=>{const {data:r,error}=await context.supabase.rpc('open_addressed_offer_conversation',{_offer:data.offerId});if(error)throw new Error('Workspace messaging permission or retained conversation required.');return r as unknown as {conversationId:string;workspaceId:string};});
