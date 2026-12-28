import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { buildEarningsLegs, type RawEarningsLeg } from './earnings-breakdown';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const input = z.object({ start: day.optional(), end: day.optional(), tripRef: z.string().trim().min(1).max(60).optional() }).strict()
  .refine(v => !!v.tripRef || (!!v.start && !!v.end && v.end >= v.start));
const COLUMNS = 'id,trip_id,leg_key,sequence,leg_date,status,completed_at,driver_id,vehicle_id,workspace_id,performing_workspace_id,referral_distribution_id,referral_amount_cents,payout_cents,payout_kind';

/** Leg records read as the signed-in user, so row-level rules decide every leg, driver, vehicle, trip and business; sides come from the caller's own memberships. */
export const listEarningsLegs = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => input.parse(v)).handler(async ({ data, context }) => {
  const db = context.supabase as any;
  const { data: members, error: memberError } = await db.from('workspace_members').select('workspace_id').eq('user_id', context.userId).eq('status', 'active');
  if (memberError) throw new Error('Earnings breakdown unavailable.');
  const mine = new Set<string>((members ?? []).map((m: { workspace_id: string }) => m.workspace_id));
  if (!mine.size) return [];
  let query = db.from('trip_schedule_legs').select(COLUMNS).is('retired_at', null);
  if (data.tripRef) {
    const { data: found, error } = await db.from('trips').select('id').eq('trip_number', data.tripRef).limit(5);
    if (error) throw new Error('Earnings breakdown unavailable.');
    const ids = (found ?? []).map((t: { id: string }) => t.id);
    if (!ids.length) return [];
    query = query.in('trip_id', ids);
  } else query = query.gte('leg_date', data.start).lte('leg_date', data.end);
  const { data: legs, error } = await query.order('leg_date', { ascending: false }).order('id').limit(1000);
  if (error) throw new Error('Earnings breakdown unavailable.');
  const rows = ((legs ?? []) as RawEarningsLeg[]).filter(l => mine.has(l.workspace_id) || (!!l.performing_workspace_id && mine.has(l.performing_workspace_id)));
  const ids = (pick: (l: RawEarningsLeg) => string | null) => [...new Set(rows.map(pick).filter(Boolean) as string[])];
  const driverIds = ids(l => l.driver_id), vehicleIds = ids(l => l.vehicle_id), tripIds = ids(l => l.trip_id), spaceIds = [...new Set(rows.flatMap(l => [l.workspace_id, l.performing_workspace_id]).filter(Boolean) as string[])];
  const [drivers, vehicles, trips, workspaces] = await Promise.all([
    driverIds.length ? db.from('drivers').select('id,first_name,last_name,employment_type').in('id', driverIds) : { data: [] },
    vehicleIds.length ? db.from('vehicles').select('id,name,make,model').in('id', vehicleIds) : { data: [] },
    tripIds.length ? db.from('trips').select('id,trip_number,patient_first_name,patient_last_name,cost_total,status').in('id', tripIds) : { data: [] },
    spaceIds.length ? db.from('workspaces').select('id,display_name,mfn_id').in('id', spaceIds) : { data: [] },
  ]);
  for (const result of [drivers, vehicles, trips, workspaces]) if (result.error) throw new Error('Earnings breakdown unavailable.');
  return buildEarningsLegs(rows, { drivers: drivers.data ?? [], vehicles: vehicles.data ?? [], trips: trips.data ?? [], workspaces: workspaces.data ?? [] }, mine);
});
