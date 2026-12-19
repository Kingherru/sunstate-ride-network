import { z } from 'zod';

/** Per-trip provider wait terms. Stored in the trip draft and the quote snapshot only; provider defaults are never written. */
export const WAIT_UNITS = { quarter_hour: 15, half_hour: 30, hour: 60 } as const;
export type WaitUnit = keyof typeof WAIT_UNITS;
export const WAIT_UNIT_LABEL: Record<WaitUnit, string> = { quarter_hour: 'per 15 minutes', half_hour: 'per 30 minutes', hour: 'per 1 hour' };
export const tripWaitTerms = z.object({
  minutes: z.number().int().min(0).max(1440),
  /** null = no price entered. A positive wait with no price is refused, never billed as $0. */
  rateCents: z.number().int().min(0).max(1_000_000).nullable(),
  unit: z.enum(['quarter_hour', 'half_hour', 'hour']),
  oneHourMinimum: z.boolean(),
}).strict();
export type TripWaitTerms = z.infer<typeof tripWaitTerms>;
export const WAIT_PRICE_REQUIRED = 'Enter the wait price for this trip.';

export function billedWaitMinutes(terms: TripWaitTerms): number {
  if (terms.minutes <= 0) return 0;
  return terms.oneHourMinimum ? Math.max(60, terms.minutes) : terms.minutes;
}

/** One wait line per booking, prorated by minute, rounded to the nearest cent once in integer arithmetic. */
export function waitLineCents(terms: TripWaitTerms): number {
  const billed = billedWaitMinutes(terms);
  if (billed === 0) return 0;
  if (terms.rateCents == null) throw new Error(WAIT_PRICE_REQUIRED);
  const unit = WAIT_UNITS[terms.unit];
  return Math.floor((2 * billed * terms.rateCents + unit) / (2 * unit));
}

/** Starting value from a saved rate; a legacy per-minute rate is shown as its hourly equivalent. */
export function savedWaitDefault(rate: { wait_cents: number; wait_unit: 'minute' | 'half_hour' | 'hour' }): { rateCents: number | null; unit: WaitUnit } {
  if (!rate.wait_cents) return { rateCents: null, unit: 'hour' };
  return rate.wait_unit === 'minute' ? { rateCents: rate.wait_cents * 60, unit: 'hour' } : { rateCents: rate.wait_cents, unit: rate.wait_unit };
}

/** Confirmed quotes take wait terms from the provider's saved trip, never from the caller. Trips saved without terms keep the original calculation. */
export function savedTripWaitTerms(form: Record<string, unknown>): TripWaitTerms | null {
  if (form['requestCategory'] === 'medical_delivery' || form['waitTerms'] == null) return null;
  return tripWaitTerms.parse(form['waitTerms']);
}

/** Key under the request's immutable submission evidence where an ordinary provider Submit retains its wait terms. */
export const PROVIDER_WAIT_KEY = 'providerWaitTerms';
export type SubmittedWait = TripWaitTerms & { billedMinutes: number; feeCents: number };
/** Read-back of terms saved at submission; older requests without them return null and keep their original calculation. */
export function submittedWaitTerms(evidence: unknown): SubmittedWait | null {
  if (!evidence || typeof evidence !== 'object') return null;
  const p = tripWaitTerms.safeParse((evidence as Record<string, unknown>)[PROVIDER_WAIT_KEY]);
  if (!p.success || (p.data.minutes > 0 && p.data.rateCents == null)) return null;
  return { ...p.data, billedMinutes: billedWaitMinutes(p.data), feeCents: waitLineCents(p.data) };
}
