import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { LegRow } from './schedule-legs';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** Persisted legs visible to the caller (RLS: workspace trip viewers). */
export const listScheduleLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripIds: z.array(z.string().uuid()).max(500) }).parse(i))
  .handler(async ({ data, context }) => {
    if (!data.tripIds.length) return [] as LegRow[];
    const { data: rows, error } = await (context.supabase as any).from('trip_schedule_legs').select('trip_id,leg_key,leg_date,driver_id,vehicle_id,start_time,end_time').in('trip_id', data.tripIds);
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
    return (rows ?? []).map((r: any) => ({ driver_id: String(r.driver_id), display_name: String(r.display_name), city: r.city ?? null, day_start: r.day_start ?? null, day_end: r.day_end ?? null }));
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
