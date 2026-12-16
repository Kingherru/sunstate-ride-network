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
