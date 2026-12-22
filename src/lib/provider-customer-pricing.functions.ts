import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { customerPricingInput, customerQuoteInput, customerRateBook, calculateCustomerQuote } from './provider-customer-pricing';
import { serviceRatesV2 } from './rate-book-v2';
const workspaceInput = z.object({ workspaceId: z.string().uuid() }).strict();
/** Unsaved estimate only; uses the same validated formula as immutable new-trip quotes. */
export const previewCustomerPricing = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator((i:unknown)=>workspaceInput.extend({rates:customerRateBook,trip:customerQuoteInput}).strict().parse(i))
  .handler(async({data,context})=>{const {data:allowed}=await context.supabase.rpc('can_manage_provider_customer_pricing',{_workspace:data.workspaceId});if(!allowed)throw new Error('Customer pricing unavailable.');return calculateCustomerQuote(data.rates,data.trip);});
export const getCustomerPricing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => workspaceInput.parse(input))
  .handler(async ({ data, context }) => {
    const { readCustomerPricing } = await import('./provider-customer-pricing.server');
    return readCustomerPricing(context.supabase, data.workspaceId);
  });
export const saveCustomerPricing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => customerPricingInput.parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc('save_provider_customer_pricing', { _workspace: data.workspaceId, _rates: data.rates, _expected_version: data.expectedVersion, _confirmed: data.confirmed });
    if (error) throw new Error('Rates could not be saved. Reload to check current rates and your account access.');
    return { ok: true };
  });
/** Future New Trip funding must call this server-authoritative calculation, then persist its returned snapshot. Never use it to replace an existing invoice. */
export const calculateProviderCustomerQuote = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ workspaceId: z.string().uuid(), trip: customerQuoteInput,payerId:z.string().uuid().nullable().optional() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { quoteNewProviderCustomerTrip } = await import('./provider-customer-pricing.server');
    return quoteNewProviderCustomerTrip(context.supabase, data.workspaceId, data.trip,data.payerId);
  });
export const getTripWaitDefault = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ workspaceId: z.string().uuid(), service: z.enum(['ambulatory','wheelchair','stretcher']), pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), payerId: z.string().uuid().nullable().optional() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { tripWaitDefault } = await import('./provider-customer-pricing.server');
    return tripWaitDefault(context.supabase, data.workspaceId, data.service, data.pickupDate, data.payerId);
  });

/** Settings Rates & Payments: each service is saved on its own; other services keep their saved rates. Future quotes only. */
export const saveServiceRates = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => workspaceInput.extend({ service: z.enum(['ambulatory','wheelchair','stretcher','child_care','medical_delivery']), rates: serviceRatesV2 }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { saveServiceRatesV2 } = await import('./provider-customer-pricing.server');
    return saveServiceRatesV2(context.supabase, data.workspaceId, data.service, data.rates);
  });
/** Reference totals for the same trip under the Connections / out-of-area and Contractor columns. Read-only: nothing is charged, saved or paid. */
export const calculateRateColumnTotals = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ workspaceId: z.string().uuid(), trip: customerQuoteInput, payerId: z.string().uuid().nullable().optional() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { quoteNewProviderCustomerTrip } = await import('./provider-customer-pricing.server');
    const out: { connectionsCents: number | null; contractorCents: number | null } = { connectionsCents: null, contractorCents: null };
    for (const column of ['connections', 'contractor'] as const) {
      try { const q = await quoteNewProviderCustomerTrip(context.supabase, data.workspaceId, { ...data.trip, rateColumn: column }, data.payerId); if (column === 'connections') out.connectionsCents = q.totalCents; else out.contractorCents = q.totalCents; } catch { /* column not saved for this service */ }
    }
    return out;
  });
