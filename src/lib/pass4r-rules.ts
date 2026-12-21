import { z } from 'zod';
export const serviceRoles = ['nemt_business','independent_contractor','medical_delivery_driver'] as const;
export const HISTORY_COLUMN_IDS = ['date','patient','route','driver','payment','payout','leg_number','leg_pickup_date','leg_pickup_time','leg_pickup_street','leg_pickup_city','leg_pickup_state','leg_pickup_zip','leg_pickup_access','leg_appointment','leg_dropoff_street','leg_dropoff_city','leg_dropoff_state','leg_dropoff_zip','leg_dropoff_access','leg_dropoff_date','leg_dropoff_time'] as const;
export const historyColumnsSchema = z.object({ hidden: z.array(z.enum(HISTORY_COLUMN_IDS)).max(HISTORY_COLUMN_IDS.length), widths: z.record(z.string(), z.number().int().min(100).max(480)) }).strict();
export function historyColumnPatch(hidden: string[], widths: Record<string, number>) {
  const allowed = new Set<string>(HISTORY_COLUMN_IDS);
  return {
    hidden: hidden.filter(id => allowed.has(id)).slice(0, HISTORY_COLUMN_IDS.length) as typeof HISTORY_COLUMN_IDS[number][],
    widths: Object.fromEntries(Object.entries(widths).filter(([id, value]) => allowed.has(id) && Number.isFinite(value)).map(([id, value]) => [id, Math.min(480, Math.max(100, Math.round(value)))])),
  };
}
export function maskVin(vin: string | null | undefined) { return vin ? `•••••••••••••${vin.slice(-4)}` : 'Not recorded'; }
export function chooseDriver(preferred: string | null, lastCompleted: string | null, eligibleIds: string[]) { return preferred && eligibleIds.includes(preferred) ? preferred : lastCompleted && eligibleIds.includes(lastCompleted) ? lastCompleted : null; }
export function connectionEventKey(connectionId: string, recipientId: string) { return `accepted-connection:${connectionId}:${recipientId}`; }