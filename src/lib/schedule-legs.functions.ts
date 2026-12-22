import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { LegRow, PartnerLegRow } from './schedule-legs';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Persisted legs visible to the caller (RLS: workspace trip viewers). */
export const listScheduleLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripIds: z.array(z.string().uuid()).max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    if (!data.tripIds.length) return [] as LegRow[];
    const { data: rows, error } = await (context.supabase as any).from('trip_schedule_legs').select('id,trip_id,leg_key,sequence,from_address,from_city,to_address,to_city,leg_date,driver_id,vehicle_id,start_time,end_time,status,completed_at,payout_cents,payout_kind,performing_workspace_id,referral_distribution_id,referral_amount_cents,retired_at,booking_date,booking_start,booking_end').in('trip_id', data.tripIds).is('retired_at', null);
    if (error) throw new Error('Leg schedule unavailable');
    return (rows ?? []) as LegRow[];
  });

/** One leg; driver overlaps save and come back as a warning list. */
export const assignScheduleLeg = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid(), leg: z.string().regex(/^(outbound|return|stop-\d{1,2})$/), date: day, driverId: z.string().uuid().nullable(), vehicleId: z.string().uuid().nullable(), start: hhmm.nullable(), end: hhmm.nullable() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { data: res, error } = await (context.supabase as any).rpc('assign_schedule_leg', { _trip: data.tripId, _leg: data.leg, _date: data.date, _driver: data.driverId, _vehicle: data.vehicleId, _start: data.start, _end: data.end });
    if (error) throw new Error(error.message);
    // Outbound mirrors to the trip (trip trigger records its events); other legs return leg-scoped event ids.
    try {
      if (data.leg === 'outbound') { const { notifyDriverAssignment } = await import('./driver-assignment-notify.server'); await notifyDriverAssignment(data.tripId); }
      else { const { notifyScheduleEvent } = await import('./schedule-notices.server'); for (const id of ((res as any)?.events ?? []) as string[]) await notifyScheduleEvent(id); }
    } catch { /* notices never undo a saved leg */ }
    return { overlaps: ((res as any)?.overlaps ?? []) as { trip_id: string; leg: string; start: string; end: string }[] };
  });

/** Partner drivers shared by opt-in; availability only, never trip or patient data. */
export const listSharedPartnerDrivers = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid(), date: day }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).rpc('shared_partner_drivers', { _ws: data.workspaceId, _date: data.date });
    if (error) return [];
    return (rows ?? []).map((r: any) => ({ driver_id: String(r.driver_id), partner_workspace_id: r.partner_workspace_id == null ? null : String(r.partner_workspace_id), display_name: String(r.display_name), city: r.city ?? null, state: r.state ?? null, zip: r.zip ?? null, day_start: r.day_start ?? null, day_end: r.day_end ?? null }));
  });

/** The signed-in provider's business operating location (never a personal address). */
export const getOperatingLocation = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows } = await (context.supabase as any).rpc('my_operating_location', { _ws: data.workspaceId });
    const r = (rows ?? [])[0];
    return { city: r?.city ?? null, state: r?.state ?? null, zip: r?.zip ?? null } as { city: string | null; state: string | null; zip: string | null };
  });

/** Advisory patient preferred drivers for visible saved patients (RLS decides visibility). */
export const listPatientDriverPreferences = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ patientIds: z.array(z.string().uuid()).max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    if (!data.patientIds.length) return {} as Record<string, string>;
    const { data: rows } = await (context.supabase as any).from('saved_patients').select('id,preferred_driver_id').in('id', data.patientIds).not('preferred_driver_id', 'is', null);
    return Object.fromEntries((rows ?? []).map((r: any) => [r.id, r.preferred_driver_id])) as Record<string, string>;
  });

/** Active provider connections and this workspace's availability-sharing choice (default off). */
export const listDriverSharePartners = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).rpc('list_driver_share_partners', { _owner: data.workspaceId });
    if (error) return [] as { partnerId: string; name: string; enabled: boolean }[];
    return (rows ?? []).map((r: any) => ({ partnerId: String(r.partner_workspace_id), name: String(r.partner_name ?? 'Connected provider'), enabled: !!r.enabled }));
  });

export const setDriverSharePartner = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid(), partnerId: z.string().uuid(), enabled: z.boolean() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any).rpc('set_driver_availability_share', { _owner: data.workspaceId, _partner: data.partnerId, _enabled: data.enabled });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Driver payout for one leg (cents, separate from the fare). */
export const setScheduleLegPayout = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ legId: z.string().uuid(), cents: z.number().int().min(0).max(10_000_000), kind: z.enum(['w2', 'w9']) }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { data: res, error } = await (context.supabase as any).rpc('set_schedule_leg_payout', { _leg: data.legId, _cents: data.cents, _kind: data.kind });
    if (error) throw new Error(error.message);
    return res as { ok: boolean; unchanged: boolean };
  });

/** Complete one leg as its performing provider; retries return `already: true`. */
export const completeScheduleLeg = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ legId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { data: res, error } = await (context.supabase as any).rpc('complete_schedule_leg', { _leg: data.legId });
    if (error) throw new Error(error.message);
    return res as { ok: boolean; already: boolean; remaining?: number };
  });

/** Legs a source manager can choose when referring a booking (general route only). */
export const listTripReferralLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).rpc('trip_referral_legs', { _trip: data.tripId });
    if (error) return [] as { id: string; key: string; seq: number; from: string; to: string; date: string; start: string | null; status: string; held: boolean }[];
    return (rows ?? []).map((r: any) => ({ id: String(r.id), key: String(r.leg_key), seq: Number(r.seq ?? 0), from: r.from_city ?? '', to: r.to_city ?? '', date: String(r.leg_date), start: r.start_time ? String(r.start_time).slice(0, 5) : null, status: String(r.status), held: !!r.held }));
  });

/** Legs referred to this provider on their own (only those legs). */
export const listPartnerReferralLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid(), from: day, to: day }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).rpc('partner_referral_legs', { _ws: data.workspaceId, _from: data.from, _to: data.to });
    if (error) return [] as PartnerLegRow[];
    return (rows ?? []) as PartnerLegRow[];
  });

/** Full booking row for the edit window opened from Schedule (row-level rules decide visibility). */
export const getTripForEdit = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await (context.supabase as any).from('trips').select('*').eq('id', data.tripId).maybeSingle();
    if (error || !row) throw new Error('Booking not available');
    return { ...row, assigned_driver_id: row.driver_id } as any as { id: string; status: string; [k: string]: any };
  });

/** W-9/referral payout for one leg, set from the booking (before or after placement); null clears it. Separate from the customer fare. */
export const setBookingLegPayout = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ legId: z.string().uuid(), cents: z.number().int().min(0).max(10_000_000).nullable(), kind: z.enum(['w9', 'referral']) }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { data: res, error } = await (context.supabase as any).rpc('set_booking_leg_payout', { _leg: data.legId, _cents: data.cents, _kind: data.kind });
    if (error) throw new Error(error.message);
    return res as { ok: boolean; unchanged: boolean };
  });

/** Referred legs this workspace sent or performs (row rules decide), for the Completed referrals list. */
export const listReferredLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).from('trip_schedule_legs').select('id,trip_id,leg_key,leg_date,start_time,referral_distribution_id,status,completed_at,referral_amount_cents,workspace_id,performing_workspace_id,retired_at')
      .not('referral_distribution_id', 'is', null).is('retired_at', null).or(`workspace_id.eq.${data.workspaceId},performing_workspace_id.eq.${data.workspaceId}`).order('completed_at', { ascending: false }).limit(1000);
    if (error) return [];
    return (rows ?? []) as import('./network-referrals').ReferredLegRow[];
  });

/** Applies payouts chosen in New Booking to the freshly created legs by leg key; idempotent so a retry never double-writes. */
export const setBookingLegPayoutsByKey = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid(), items: z.array(z.object({ key: z.string().regex(/^(outbound|return|stop-\d{1,2})$/), cents: z.number().int().min(0).max(10_000_000), kind: z.enum(['w9', 'referral']) })).max(30) }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { data: legs, error } = await db.from('trip_schedule_legs').select('id,leg_key').eq('trip_id', data.tripId).is('retired_at', null);
    if (error) throw new Error('Legs unavailable');
    let saved = 0;
    for (const it of data.items) {
      const l = (legs ?? []).find((x: any) => x.leg_key === it.key); if (!l) continue;
      const { error: e } = await db.rpc('set_booking_leg_payout', { _leg: l.id, _cents: it.cents, _kind: it.kind });
      if (e) throw new Error(e.message); saved++;
    }
    return { saved, expected: data.items.length };
  });
