/** Business rules shared by controlled distribution and its narrow tests. */
import { z } from 'zod';
import {scheduleInterval} from './regional-projections';
export const PAYMENT_RESPONSIBILITY_WARNING = 'Warning: You are responsible for paying for trips you send to other providers. Failure to pay may result in the loss of your verification status, account suspension, or removal from the platform.';
export const distributionInput = z.object({ request_id: z.string().uuid().optional(), trip_id: z.string().uuid().optional(), amount_cents: z.number().int().positive(), expires_at: z.string().datetime(), payment_responsibility_confirmed: z.boolean().optional(), policyConsent:z.object({accepted:z.boolean(),termsVersion:z.string(),refundVersion:z.string()}).optional(), referral_mode: z.enum(['broad','directed']).default('broad'), intended_receiver_workspace_id: z.string().uuid().optional(), leg_ids: z.array(z.string().uuid()).min(1).max(40).optional() }).refine(i => !!i.request_id !== !!i.trip_id).refine(i => !i.trip_id || i.payment_responsibility_confirmed === true, 'Confirm payment responsibility before sharing a trip.').refine(i => !i.leg_ids || !!i.trip_id, 'Legs can only be chosen for a booked trip.').refine(i => i.referral_mode === 'directed' ? !!i.intended_receiver_workspace_id && !!i.trip_id && i.leg_ids?.length === 1 : !i.intended_receiver_workspace_id, 'Directed referrals require exactly one leg and a selected provider.');
export const DISTRIBUTION_RADII = [20, 50, 100, 200] as const;
export const ATTENTION_AFTER_HOURS = 24;
export function nextRadius(current: number | null): number | null {
  return DISTRIBUTION_RADII.find((radius) => radius > (current ?? 0)) ?? null;
}
export function needsDistributionAttention(createdAt: string, selected: boolean, now = Date.now()) {
  return !selected && now - Date.parse(createdAt) >= ATTENTION_AFTER_HOURS * 60 * 60 * 1000;
}
export type ScheduleSlot = { id: string; pickup_date: string; pickup_time?: string | null; scheduled_start_time?: string | null; estimated_duration_seconds?: number | null; estimated_pickup_at?: string | null; estimated_dropoff_at?: string | null; driver_id?: string | null; assigned_driver_id?: string | null; vehicle_id?: string | null; assignment_end_time?: string | null;pickup_timezone?:string|null;dropoff_timezone?:string|null;regional_time_events?:unknown };
export function conflictingSlots(rows: ScheduleSlot[]): Set<string> {
  const conflicts = new Set<string>();
  rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => {
    const x = scheduleInterval(a), y = scheduleInterval(b);
    if(!x||!y)return;
    const driverA = a.driver_id || a.assigned_driver_id, driverB = b.driver_id || b.assigned_driver_id;
    const resource = (driverA && driverA === driverB) || (a.vehicle_id && a.vehicle_id === b.vehicle_id) || a.id === b.id;
    const overlaps = x.start === y.start || (x.start < y.end && y.start < x.end);
    if (resource && overlaps) { conflicts.add(a.id); conflicts.add(b.id); }
  }));
  return conflicts;
}