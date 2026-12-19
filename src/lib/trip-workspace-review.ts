import { customerQuoteInput } from './provider-customer-pricing';
import type { TripWaitTerms } from './trip-wait-terms';
import type { RideRequestInput, DeliveryRequestInput } from './request-schemas';

export function workspaceQuoteInput(form: RideRequestInput | DeliveryRequestInput | null, miles: string, wait: string, waitTerms?: TripWaitTerms | null) {
  if (!form) return null;
  const delivery = 'requestedDate' in form;
  const parsed = customerQuoteInput.safeParse({
    service: delivery ? 'medical_delivery' : form.transportType === 'gurney' ? 'stretcher' : form.transportType,
    miles: miles.trim() ? Number(miles) : NaN,
    waitMinutes: wait.trim() ? Number(wait) : NaN,
    pickupDate: delivery ? form.requestedDate : form.pickupDate,
    pickupTime: delivery ? form.requestedTime : form.pickupTime,
    roundTrip: !delivery && form.tripType === 'round_trip',
    additionalStops: delivery ? 0 : form.additionalStops.length,
    additionalPassengers: delivery ? 0 : Math.max(0,form.passengerCount-1),
    signature: delivery && form.signatureRequired,
    outcome: 'normal',
    ...(!delivery && waitTerms ? { waitMinutes: waitTerms.minutes, waitTerms } : {}),
  });
  return parsed.success ? parsed.data : null;
}

/** In-memory review identity only. No trip information is persisted in the browser. */
export function tripReviewKey(form: unknown, pricingInputs?: unknown): string | null {
  if (!form) return null;
  // JSONB may reorder object keys; equivalent server-returned payloads still match.
  return JSON.stringify({ form, pricingInputs: pricingInputs ?? null }, (_key, value: unknown) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
    }
    return value;
  });
}

export function canAttachTripQuote(input: { currentKey: string | null; confirmedKey: string | null; quoteId: string | null; draftId: string | null; referral: boolean }): boolean {
  return !input.referral && !!input.quoteId && !!input.draftId && !!input.currentKey && input.currentKey === input.confirmedKey;
}