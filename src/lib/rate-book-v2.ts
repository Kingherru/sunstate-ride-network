import { z } from 'zod';

/**
 * Settings "Rates & Payments": five services, each with Provider, Connections / out-of-area and Contractor columns.
 * Stored beside the original four-service rates inside the same append-only version, so earlier versions,
 * quotes and invoices keep the amounts they were created with.
 */
export const RATE_SERVICES = { ambulatory: 'Ambulatory', wheelchair: 'Wheelchair', stretcher: 'Stretcher / Gurney', child_care: 'Child Care', medical_delivery: 'Medical Delivery' } as const;
export type RateService = keyof typeof RATE_SERVICES;
export const RATE_SERVICE_KEYS = Object.keys(RATE_SERVICES) as RateService[];
export const RATE_COLUMNS = { provider: 'Provider Rates', connections: 'Connections / Out-of-Area', contractor: 'Contractor Rates' } as const;
export const RATE_COLUMN_HINT = { provider: 'Your regular rates', connections: 'For partner/out-of-service-area trips', contractor: 'Rates for your contractors' } as const;
export type RateColumnKey = keyof typeof RATE_COLUMNS;
export const RATE_COLUMN_KEYS = Object.keys(RATE_COLUMNS) as RateColumnKey[];

const cents = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const mileageTier = z.object({ above_miles: z.number().finite().nonnegative().max(100000), per_mile_cents: cents, whole_trip: z.boolean() }).strict();
export type MileageTier = z.infer<typeof mileageTier>;
export const rateColumn = z.object({
  base_cents: cents, per_mile_cents: cents, included_miles: z.number().finite().nonnegative(), dead_mile_cents: cents,
  wait_cents: cents, wait_unit: z.enum(['minute', 'half_hour', 'hour']), wait_minimum_hour: z.boolean(),
  after_hours_cents: cents, holiday_cents: cents, additional_stop_cents: cents, cancellation_cents: cents, no_show_cents: cents,
  additional_passenger_cents: cents, tiers: z.array(mileageTier).max(12),
}).strict();
export type RateColumn = z.infer<typeof rateColumn>;
export const serviceRatesV2 = z.object({
  provider: rateColumn, connections: rateColumn, contractor: rateColumn,
  after_hours_start: clock, after_hours_end: clock, holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
}).strict();
export type ServiceRatesV2 = z.infer<typeof serviceRatesV2>;
export const rateBookV2 = z.object({
  ambulatory: serviceRatesV2.optional(), wheelchair: serviceRatesV2.optional(), stretcher: serviceRatesV2.optional(),
  child_care: serviceRatesV2.optional(), medical_delivery: serviceRatesV2.optional(),
}).strict();
export type RateBookV2 = z.infer<typeof rateBookV2>;

/** The eleven amounts shown per column, in the approved order, plus the wait unit. */
export const RATE_FIELDS: { key: Exclude<keyof RateColumn, 'tiers' | 'wait_unit' | 'wait_minimum_hour'>; label: string; kind: 'money' | 'miles' }[] = [
  { key: 'base_cents', label: 'Load Fee', kind: 'money' },
  { key: 'per_mile_cents', label: 'Regular Mileage ($ / mile)', kind: 'money' },
  { key: 'included_miles', label: 'Free Miles', kind: 'miles' },
  { key: 'dead_mile_cents', label: 'Dead Miles ($ / mile)', kind: 'money' },
  { key: 'wait_cents', label: 'Wait Time Fee', kind: 'money' },
  { key: 'after_hours_cents', label: 'After-Hours Fee', kind: 'money' },
  { key: 'holiday_cents', label: 'Holiday Fee', kind: 'money' },
  { key: 'additional_stop_cents', label: 'Additional Leg Fee', kind: 'money' },
  { key: 'cancellation_cents', label: 'Cancellation Fee', kind: 'money' },
  { key: 'no_show_cents', label: 'No-Show Fee', kind: 'money' },
  { key: 'additional_passenger_cents', label: 'Additional Passenger Fee', kind: 'money' },
];

export const EMPTY_COLUMN: RateColumn = { base_cents: 0, per_mile_cents: 0, included_miles: 0, dead_mile_cents: 0, wait_cents: 0, wait_unit: 'hour', wait_minimum_hour: false, after_hours_cents: 0, holiday_cents: 0, additional_stop_cents: 0, cancellation_cents: 0, no_show_cents: 0, additional_passenger_cents: 0, tiers: [] };

type LegacyRate = { base_cents: number; per_mile_cents: number; included_miles: number; wait_cents: number; wait_unit: 'minute' | 'half_hour' | 'hour'; after_hours_cents: number; holiday_cents: number; additional_stop_cents: number; cancellation_cents: number; no_show_cents: number; additional_passenger_cents: number; after_hours_start: string; after_hours_end: string; holidays: string[] };

/** Starting values for a service that has no three-column rates yet: the saved provider rate in every column, nothing invented. */
export function serviceRatesFromLegacy(legacy: LegacyRate | undefined): ServiceRatesV2 {
  const col: RateColumn = legacy ? { ...EMPTY_COLUMN, base_cents: legacy.base_cents, per_mile_cents: legacy.per_mile_cents, included_miles: legacy.included_miles, wait_cents: legacy.wait_cents, wait_unit: legacy.wait_unit, after_hours_cents: legacy.after_hours_cents, holiday_cents: legacy.holiday_cents, additional_stop_cents: legacy.additional_stop_cents, cancellation_cents: legacy.cancellation_cents, no_show_cents: legacy.no_show_cents, additional_passenger_cents: legacy.additional_passenger_cents } : { ...EMPTY_COLUMN };
  return { provider: { ...col, tiers: [] }, connections: { ...col, tiers: [] }, contractor: { ...col, tiers: [] }, after_hours_start: legacy?.after_hours_start ?? '19:00', after_hours_end: legacy?.after_hours_end ?? '07:00', holidays: legacy?.holidays ?? [] };
}

/**
 * Mileage in cents, rounded once. Free miles come off first. Tiers apply in threshold order once the trip is longer
 * than the threshold: a whole-trip tier reprices every billable mile; otherwise only the miles beyond the threshold
 * (and beyond the free miles) move to the tier's rate.
 */
export function mileageCents(miles: number, col: Pick<RateColumn, 'included_miles' | 'per_mile_cents' | 'tiers'>): number {
  const trip = Math.max(0, miles), free = Math.max(0, col.included_miles), billable = Math.max(0, trip - free);
  let rate = col.per_mile_cents, total = billable * rate;
  for (const tier of [...col.tiers].sort((a, b) => a.above_miles - b.above_miles)) {
    if (trip <= tier.above_miles) break;
    const next = tier.per_mile_cents;
    total = tier.whole_trip ? billable * next : total + Math.max(0, trip - Math.max(free, tier.above_miles)) * (next - rate);
    rate = next;
  }
  return Math.max(0, Math.round(total));
}

/** Saved wait rate, prorated by the minute and rounded once; the optional one-hour minimum bills a positive wait as at least 60 minutes. Zero minutes is always $0. */
export function savedWaitCents(minutes: number, col: Pick<RateColumn, 'wait_cents' | 'wait_unit' | 'wait_minimum_hour'>): { cents: number; billedMinutes: number } {
  if (!(minutes > 0)) return { cents: 0, billedMinutes: 0 };
  const billedMinutes = col.wait_minimum_hour ? Math.max(60, minutes) : minutes;
  const unit = col.wait_unit === 'hour' ? 60 : col.wait_unit === 'half_hour' ? 30 : 1;
  return { cents: Math.round((billedMinutes * col.wait_cents) / unit), billedMinutes };
}

export function afterHours(time: string, start: string, end: string): boolean {
  return start < end ? time >= start && time < end : start === end ? false : time >= start || time < end;
}

export const dollars = (cents: number) => (cents / 100).toFixed(2);
/** "30", "30.5", "2.00" → integer cents; anything else is refused rather than read as zero. */
export function centsFromInput(value: string): number | null {
  const t = value.trim(); if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
/** Comma-separated YYYY-MM-DD holiday list → sorted unique dates, or null when any entry is not a date. */
export function parseHolidayList(value: string): string[] | null {
  const parts = value.split(',').map(p => p.trim()).filter(Boolean);
  if (parts.some(p => !/^\d{4}-\d{2}-\d{2}$/.test(p) || Number.isNaN(Date.parse(`${p}T00:00:00Z`)))) return null;
  return [...new Set(parts)].sort();
}
