import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const scope = z.object({ workspaceId: z.string().uuid() }).strict();
export const getMarketplaceFeed = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).readMarketplace(context, data.workspaceId));
export const postToMarketplace = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ tripId: z.string().uuid(), legIds: z.array(z.string().uuid()).min(1).max(12), amountCents: z.number().int().positive().max(10000000), expiresAt: z.string().datetime(), acknowledged: z.literal(true) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).postMarketplaceListing(context, data));
export const withdrawFromMarketplace = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ listingId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).withdrawMarketplaceListing(context, data.listingId));
export const setMarketplaceRadius = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.extend({ miles: z.number().int().min(1).max(200) }).parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).saveMarketplaceRadius(context, data.workspaceId, data.miles));
const listingScope = scope.extend({ listingId: z.string().uuid() }).strict();
export const getMarketplaceListing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => listingScope.parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).readMarketplaceListing(context, data.workspaceId, data.listingId));
export const getMarketplaceActivity = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).readMarketplaceActivity(context, data.workspaceId));
export const respondToMarketplace = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => listingScope.extend({ action: z.enum(['accept', 'counter', 'withdraw_counter']), amountCents: z.number().int().positive().max(10000000) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).respondToMarketplaceListing(context, data));
export const decideMarketplaceCounter = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ responseId: z.string().uuid(), action: z.enum(['confirm', 'decline']), amountCents: z.number().int().positive().max(10000000), confirmed: z.literal(true) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).decideMarketplaceResponse(context, data));
export const requestMarketplaceConnection = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => listingScope.extend({ responseId: z.string().uuid().nullable().optional(), confirmed: z.literal(true) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./marketplace.server')).requestMarketplaceConnection(context, { listingId: data.listingId, workspaceId: data.workspaceId, responseId: data.responseId ?? null }));
