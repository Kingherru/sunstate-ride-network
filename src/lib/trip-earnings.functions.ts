import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { buildTripEarnings, type TripEarningDriver, type TripEarningLeg } from './trip-earnings';

const input = z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict().refine(v => v.end >= v.start);

/** Stored per-leg entitlements only; RLS decides every visible leg, driver, trip and business. */
export const listTripEarnings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator((v: unknown) => input.parse(v)).handler(async ({ data, context }) => {
  const db = context.supabase as any;
  const { data: legs, error } = await db.from('trip_schedule_legs').select('id,trip_id,leg_key,leg_date,completed_at,status,driver_id,payout_cents,payout_kind,referral_distribution_id,referral_amount_cents,performing_workspace_id')
    .gte('leg_date', data.start).lte('leg_date', data.end).is('retired_at', null).or('payout_cents.not.is.null,referral_amount_cents.not.is.null').order('leg_date', { ascending: false }).limit(1000);
  if (error) throw new Error('Trip earnings unavailable.');
  const rows = (legs ?? []) as TripEarningLeg[];
  const driverIds = [...new Set(rows.map(r => r.driver_id).filter(Boolean) as string[])];
  const tripIds = [...new Set(rows.map(r => r.trip_id))];
  const businessIds = [...new Set(rows.map(r => r.performing_workspace_id).filter(Boolean) as string[])];
  const [drivers, trips, businesses] = await Promise.all([
    driverIds.length ? db.from('drivers').select('id,first_name,last_name,employment_type').in('id', driverIds) : { data: [] },
    tripIds.length ? db.from('trips').select('id,trip_number').in('id', tripIds) : { data: [] },
    businessIds.length ? db.from('workspaces').select('id,display_name,mfn_id').in('id', businessIds) : { data: [] },
  ]);
  for (const result of [drivers, trips, businesses]) if (result.error) throw new Error('Trip earnings unavailable.');
  return buildTripEarnings(rows, (drivers.data ?? []) as TripEarningDriver[], ((trips.data ?? []) as { id: string; trip_number: string | null }[]).map(t => ({ id: t.id, mfn_id: t.trip_number })), businesses.data ?? []);
});
