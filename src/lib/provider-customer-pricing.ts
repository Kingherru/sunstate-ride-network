import { z } from 'zod';
import { tripWaitTerms, waitLineCents, billedWaitMinutes, WAIT_UNITS } from './trip-wait-terms';
import { rateBookV2, mileageCents, savedWaitCents, afterHours, type RateService, type ServiceRatesV2, type RateBookV2 } from './rate-book-v2';

export const CUSTOMER_SERVICES = { ambulatory: 'Ambulatory', wheelchair: 'Wheelchair', stretcher: 'Gurney / Stretcher', medical_delivery: 'Medical Delivery' } as const;
export type CustomerService = keyof typeof CUSTOMER_SERVICES;
const cents = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const customerServiceRate = z.object({
  base_cents: cents, minimum_cents: cents, included_miles: z.number().finite().nonnegative(), per_mile_cents: cents,
  wait_cents: cents, wait_unit: z.enum(['minute', 'half_hour', 'hour']), after_hours_cents: cents, holiday_cents: cents,
  additional_stop_cents: cents, cancellation_cents: cents, no_show_cents: cents, additional_passenger_cents: cents,
  cold_chain_cents: cents, signature_cents: cents, rush_cents: cents, round_trip: z.enum(['per_leg', 'single_pickup']),
  after_hours_start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), after_hours_end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
}).strict();
/** `v2` holds the Settings three-column rates; the four original services stay complete so earlier readers and versions keep working. */
export const customerRateBook = z.object({ ambulatory: customerServiceRate, wheelchair: customerServiceRate, stretcher: customerServiceRate, medical_delivery: customerServiceRate, v2: rateBookV2.optional() }).strict();
export type CustomerRate = z.infer<typeof customerServiceRate>;
export type CustomerRateBook = z.infer<typeof customerRateBook>;
export const customerPricingInput = z.object({ workspaceId: z.string().uuid(), rates: customerRateBook, expectedVersion: z.number().int().nonnegative(), confirmed: z.literal(true) }).strict();
export const customerQuoteInput = z.object({ service: z.enum(['ambulatory', 'wheelchair', 'stretcher', 'medical_delivery', 'child_care']), miles: z.number().finite().nonnegative(), waitMinutes: z.number().finite().nonnegative().default(0), additionalStops: z.number().int().nonnegative().default(0), additionalPassengers: z.number().int().nonnegative().default(0), roundTrip: z.boolean().default(false), pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), outcome: z.enum(['normal','canceled','no_show']).default('normal'), coldChain: z.boolean().default(false), signature: z.boolean().default(false), rush: z.boolean().default(false), waitTerms: tripWaitTerms.optional(), rateColumn: z.enum(['provider','connections','contractor']).optional(), deadMiles: z.number().finite().nonnegative().optional() }).strict();
export type CustomerQuoteInput = z.infer<typeof customerQuoteInput>;

/** Legacy numeric dollar values are read, never modified or adopted as active rates without confirmation. */
export function customerRatesFromLegacy(legacy: Record<string, unknown> | null): CustomerRateBook {
  const money = (key: string) => { const n = Number(legacy?.[key] ?? 0); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0; };
  const common: CustomerRate = { base_cents: money('base_pickup'), minimum_cents: money('minimum_fare'), included_miles: 0, per_mile_cents: money('per_mile'), wait_cents: money('wait_per_min'), wait_unit: ['minute','half_hour','hour'].includes(String(legacy?.wait_unit)) ? legacy?.wait_unit as CustomerRate['wait_unit'] : 'hour', after_hours_cents: money('after_hours_addon'), holiday_cents: money('holiday_surcharge'), additional_stop_cents: 0, cancellation_cents: money('cancellation'), no_show_cents: money('no_show'), additional_passenger_cents: money('additional_passenger'), cold_chain_cents: 0, signature_cents: 0, rush_cents: 0, round_trip: 'per_leg', after_hours_start: String(legacy?.after_hours_start ?? '19:00').slice(0,5), after_hours_end: String(legacy?.after_hours_end ?? '07:00').slice(0,5), holidays: Array.isArray(legacy?.holidays) ? legacy.holidays as string[] : [] };
  return { ambulatory: { ...common }, wheelchair: { ...common, base_cents: common.base_cents + money('wheelchair_addon') }, stretcher: { ...common, base_cents: common.base_cents + money('stretcher_addon') }, medical_delivery: { ...common, base_cents: money('delivery_base'), minimum_cents: money('delivery_min_fee'), per_mile_cents: money('delivery_per_mile'), wait_cents: money('delivery_wait_per_unit'), additional_passenger_cents: 0, cold_chain_cents: money('delivery_cold_chain_surcharge'), signature_cents: money('delivery_signature_surcharge'), rush_cents: money('delivery_rush_surcharge') } };
}

/** Mirrors a saved provider column into the original service shape. Minimum trip charge and single-pickup behaviour are no longer offered, so they are saved as off. */
export function legacyRateFromV2(service: ServiceRatesV2, previous: CustomerRate | undefined): CustomerRate {
  const p = service.provider;
  return { base_cents: p.base_cents, minimum_cents: 0, included_miles: p.included_miles, per_mile_cents: p.per_mile_cents, wait_cents: p.wait_cents, wait_unit: p.wait_unit, after_hours_cents: p.after_hours_cents, holiday_cents: p.holiday_cents, additional_stop_cents: p.additional_stop_cents, cancellation_cents: p.cancellation_cents, no_show_cents: p.no_show_cents, additional_passenger_cents: p.additional_passenger_cents, cold_chain_cents: previous?.cold_chain_cents ?? 0, signature_cents: previous?.signature_cents ?? 0, rush_cents: previous?.rush_cents ?? 0, round_trip: 'per_leg', after_hours_start: service.after_hours_start, after_hours_end: service.after_hours_end, holidays: service.holidays };
}
/** Returns a new book with one service replaced; every other service and column is carried over untouched. */
export function withServiceRates(book: CustomerRateBook, service: RateService, rates: ServiceRatesV2): CustomerRateBook {
  const v2: RateBookV2 = { ...(book.v2 ?? {}), [service]: rates };
  if (service === 'child_care') return { ...book, v2 };
  return { ...book, [service]: legacyRateFromV2(rates, book[service]), v2 };
}

export function calculateCustomerQuote(book: CustomerRateBook, input: CustomerQuoteInput) {
  const parsedBook = customerRateBook.parse(book);
  const trip = customerQuoteInput.parse(input);
  const v2 = parsedBook.v2?.[trip.service];
  const legacy = trip.service === 'child_care' ? undefined : parsedBook[trip.service];
  const lines: { label: string; cents: number; quantity: number; rateCents: number }[] = [];
  const add = (label: string, amount: number, quantity = 1, rateCents = amount) => { const value = Math.round(amount); if (!Number.isSafeInteger(value) || value < 0) throw new Error('Quote exceeds supported currency precision'); if (value) lines.push({ label, cents: value, quantity, rateCents }); };
  const total = () => { const totalCents = lines.reduce((sum, line) => sum + line.cents, 0); if (!Number.isSafeInteger(totalCents)) throw new Error('Quote exceeds supported currency precision'); return { currency: 'usd' as const, lines, totalCents }; };
  if (v2) {
    // Settings three-column rates. A column that was never saved cannot be chosen by mistake: every saved service carries all three.
    const col = v2[trip.rateColumn ?? 'provider'];
    if (trip.outcome === 'canceled') { add('Cancellation', col.cancellation_cents); return total(); }
    if (trip.outcome === 'no_show') { add('No-show', col.no_show_cents); return total(); }
    const pickups = trip.roundTrip ? 2 : 1;
    add('Pickup / loading', col.base_cents * pickups, pickups, col.base_cents);
    const billableMiles = Math.max(0, trip.miles - col.included_miles);
    add('Mileage after included miles', mileageCents(trip.miles, col), billableMiles, col.per_mile_cents);
    if (trip.deadMiles) add('Dead miles', trip.deadMiles * col.dead_mile_cents, trip.deadMiles, col.dead_mile_cents);
    if (trip.waitTerms && trip.service !== 'medical_delivery') add('Wait time', waitLineCents(trip.waitTerms), billedWaitMinutes(trip.waitTerms) / WAIT_UNITS[trip.waitTerms.unit], trip.waitTerms.rateCents ?? 0);
    else { const wait = savedWaitCents(trip.waitMinutes, col); add('Wait time', wait.cents, wait.billedMinutes, col.wait_cents); }
    if (afterHours(trip.pickupTime, v2.after_hours_start, v2.after_hours_end)) add('After-hours', col.after_hours_cents);
    if (v2.holidays.includes(trip.pickupDate)) add('Holiday', col.holiday_cents);
    add('Additional stops', trip.additionalStops * col.additional_stop_cents, trip.additionalStops, col.additional_stop_cents);
    if (trip.service !== 'medical_delivery') add('Additional passengers', trip.additionalPassengers * col.additional_passenger_cents);
    if (trip.service === 'medical_delivery' && legacy) { if (trip.coldChain) add('Cold-chain', legacy.cold_chain_cents); if (trip.signature) add('Signature required', legacy.signature_cents); if (trip.rush) add('Rush / priority', legacy.rush_cents); }
    return total();
  }
  if (!legacy) throw new Error('Pricing setup required for this service.');
  if (trip.rateColumn && trip.rateColumn !== 'provider') throw new Error('Save this service\u2019s rates in Settings before using this rate column.');
  const rates = legacy;
  if (trip.outcome === 'canceled') add('Cancellation', rates.cancellation_cents);
  else if (trip.outcome === 'no_show') add('No-show', rates.no_show_cents);
  else {
    const pickups = trip.roundTrip && rates.round_trip === 'per_leg' ? 2 : 1;
    add('Pickup / loading', rates.base_cents * pickups, pickups, rates.base_cents);
    const billableMiles = Math.max(0, trip.miles - rates.included_miles);
    add('Mileage after included miles', billableMiles * rates.per_mile_cents, billableMiles, rates.per_mile_cents);
    if (trip.waitTerms && trip.service !== 'medical_delivery') {
      // Per-trip provider terms: one prorated line per booking; trips without terms keep the original calculation below.
      add('Wait time', waitLineCents(trip.waitTerms), billedWaitMinutes(trip.waitTerms) / WAIT_UNITS[trip.waitTerms.unit], trip.waitTerms.rateCents ?? 0);
    } else {
      const unit = rates.wait_unit === 'hour' ? 60 : rates.wait_unit === 'half_hour' ? 30 : 1;
      const waitUnits = unit === 1 ? trip.waitMinutes : Math.ceil(trip.waitMinutes / unit);
      add('Wait time', waitUnits * rates.wait_cents, waitUnits, rates.wait_cents);
    }
    const time = trip.pickupTime; const start = rates.after_hours_start; const end = rates.after_hours_end;
    if (start < end ? time >= start && time < end : time >= start || time < end) add('After-hours', rates.after_hours_cents);
    if (rates.holidays.includes(trip.pickupDate)) add('Holiday', rates.holiday_cents);
    add('Additional stops', trip.additionalStops * rates.additional_stop_cents, trip.additionalStops, rates.additional_stop_cents);
    if (trip.service !== 'medical_delivery') add('Additional passengers', trip.additionalPassengers * rates.additional_passenger_cents);
    if (trip.service === 'medical_delivery') { if (trip.coldChain) add('Cold-chain', rates.cold_chain_cents); if (trip.signature) add('Signature required', rates.signature_cents); if (trip.rush) add('Rush / priority', rates.rush_cents); }
    const subtotal = lines.reduce((sum, line) => sum + line.cents, 0);
    if (subtotal < rates.minimum_cents) add('Minimum charge adjustment', rates.minimum_cents - subtotal);
  }
  const totalCents = lines.reduce((sum, line) => sum + line.cents, 0);
  if (!Number.isSafeInteger(totalCents)) throw new Error('Quote exceeds supported currency precision');
  return { currency: 'usd' as const, lines, totalCents };
}