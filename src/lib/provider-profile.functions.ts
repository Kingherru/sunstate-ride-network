import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { profileInput, additionalFee } from './provider-profile';

const scope = z.object({ workspaceId: z.string().uuid() }).strict();
const form = (v: unknown) => { if (!(v instanceof FormData)) throw new Error('Choose a file.'); return v; };

export const getOwnProviderProfile = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => scope.parse(i))
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).readOwnProfile(context, data.workspaceId));
export const saveOwnProviderProfile = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => profileInput.parse(i))
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).saveOwnProfile(context, data));
export const saveAdditionalFees = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => scope.extend({ fees: z.array(additionalFee).max(10) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).saveFees(context, data.workspaceId, data.fees));
export const uploadProviderProfileImage = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(form)
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).uploadProfileImage(context, data));
export const resetProviderProfileImage = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => scope.extend({ kind: z.enum(['logo', 'banner']) }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).resetProfileImage(context, data.workspaceId, data.kind));
export const uploadProviderIdentifierDocument = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(form)
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).uploadIdentifierDocument(context, data));
/** Visitor view of a provider. Returns only fields the provider chose to show; refuses when the viewer has no connection and the provider is not listed. */
export const getProviderProfile = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => z.object({ providerId: z.string().uuid(), viewerWorkspaceId: z.string().uuid().nullable() }).strict().parse(i))
  .handler(async ({ data, context }) => (await import('./provider-profile.server')).readProviderProfile(context, data.providerId, data.viewerWorkspaceId));
