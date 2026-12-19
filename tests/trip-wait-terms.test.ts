import { describe, it, expect } from 'vitest';
import { waitLineCents, savedWaitDefault, savedTripWaitTerms, WAIT_PRICE_REQUIRED, type TripWaitTerms } from '@/lib/trip-wait-terms';
import { calculateCustomerQuote, customerRatesFromLegacy } from '@/lib/provider-customer-pricing';
import { workspaceQuoteInput } from '@/lib/trip-workspace-review';

const t = (minutes: number, rateCents: number | null, unit: TripWaitTerms['unit'] = 'hour', oneHourMinimum = false): TripWaitTerms => ({ minutes, rateCents, unit, oneHourMinimum });
const book = () => { const b = customerRatesFromLegacy(null); b.ambulatory.base_cents = 10000; b.ambulatory.round_trip = 'single_pickup'; b.ambulatory.wait_cents = 2500; b.ambulatory.wait_unit = 'hour'; return b; };
const trip = { service: 'ambulatory' as const, miles: 0, waitMinutes: 90, additionalStops: 0, additionalPassengers: 0, roundTrip: false, pickupDate: '2026-12-18', pickupTime: '08:00', outcome: 'normal' as const, coldChain: false, signature: false, rush: false };

describe('per-trip provider wait terms', () => {
  it('prorates $40/hour without a minimum', () => { expect([10, 30, 60, 90].map(m => waitLineCents(t(m, 4000)))).toEqual([667, 2000, 4000, 6000]); });
  it('bills at least one hour when the minimum is checked', () => { expect([10, 30, 60, 90].map(m => waitLineCents(t(m, 4000, 'hour', true)))).toEqual([4000, 4000, 4000, 6000]); });
  it('charges $0 for no wait, even with the minimum or no price', () => { expect(waitLineCents(t(0, 4000, 'hour', true))).toBe(0); expect(waitLineCents(t(0, null))).toBe(0); });
  it('matches the 15- and 30-minute unit examples', () => { expect(waitLineCents(t(90, 2500))).toBe(3750); expect(waitLineCents(t(30, 1000, 'quarter_hour'))).toBe(2000); expect(waitLineCents(t(45, 1250, 'half_hour'))).toBe(1875); });
  it('refuses a positive wait with an unknown price', () => { expect(() => waitLineCents(t(15, null))).toThrow(WAIT_PRICE_REQUIRED); });
  it('converts a legacy per-minute rate to its hourly equivalent and leaves unset rates unknown', () => {
    expect(savedWaitDefault({ wait_cents: 50, wait_unit: 'minute' })).toEqual({ rateCents: 3000, unit: 'hour' });
    expect(savedWaitDefault({ wait_cents: 1250, wait_unit: 'half_hour' })).toEqual({ rateCents: 1250, unit: 'half_hour' });
    expect(savedWaitDefault({ wait_cents: 0, wait_unit: 'hour' }).rateCents).toBeNull();
  });
  it('adds exactly one wait line for one-way and round trip: $100 + $37.50 = $137.50', () => {
    for (const roundTrip of [false, true]) {
      const q = calculateCustomerQuote(book(), { ...trip, roundTrip, waitTerms: t(90, 2500) });
      expect(q.lines.filter(l => l.label === 'Wait time').map(l => l.cents)).toEqual([3750]); expect(q.totalCents).toBe(13750);
    }
    const none = calculateCustomerQuote(book(), { ...trip, waitMinutes: 0, waitTerms: t(0, 2500, 'hour', true) });
    expect(none.lines.some(l => l.label === 'Wait time')).toBe(false); expect(none.totalCents).toBe(10000);
  });
  it('keeps the original whole-unit amount for trips saved without terms, and for delivery', () => {
    expect(calculateCustomerQuote(book(), trip).totalCents).toBe(15000);
    const b = book(); b.medical_delivery.wait_cents = 1000; b.medical_delivery.wait_unit = 'hour';
    expect(calculateCustomerQuote(b, { ...trip, service: 'medical_delivery', waitTerms: t(90, 2500) }).lines.find(l => l.label === 'Wait time')?.cents).toBe(2000);
  });
  it('derives confirmed terms from the saved trip only', () => {
    expect(savedTripWaitTerms({ waitTerms: t(90, 2500) })).toEqual(t(90, 2500));
    expect(savedTripWaitTerms({ pickupDate: '2026-12-18' })).toBeNull();
    expect(savedTripWaitTerms({ requestCategory: 'medical_delivery', waitTerms: t(90, 2500) })).toBeNull();
    expect(() => savedTripWaitTerms({ waitTerms: { minutes: 90, rateCents: -1, unit: 'hour', oneHourMinimum: false } })).toThrow();
  });
  it('sends the same terms to the live estimate, never for delivery', () => {
    const form = { transportType: 'ambulatory', pickupDate: '2026-12-18', pickupTime: '08:00', tripType: 'round_trip', additionalStops: [], passengerCount: 1 } as never;
    expect(workspaceQuoteInput(form, '12', '90', t(90, 2500))).toMatchObject({ waitMinutes: 90, waitTerms: t(90, 2500), roundTrip: true });
    const delivery = { requestedDate: '2026-12-18', requestedTime: '08:00', signatureRequired: false } as never;
    expect(workspaceQuoteInput(delivery, '12', '30', t(90, 2500))?.waitTerms).toBeUndefined();
  });
});
