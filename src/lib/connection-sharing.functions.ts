import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const scope = z.object({ workspaceId: z.string().uuid() }).strict();
export const getConnectionSharing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.parse(i))
  .handler(async ({ data, context }) => (await import('./connection-sharing.server')).readConnectionSharing(context, data.workspaceId));

export const setConnectionSharingDefaults = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.extend({ email: z.boolean(), phone: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => (await import('./connection-sharing.server')).saveSharingDefaults(context, data.workspaceId, data.email, data.phone));

export const setConnectionContactSharing = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => scope.extend({ connectionId: z.string().uuid(), email: z.boolean(), phone: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => (await import('./connection-sharing.server')).saveConnectionSharing(context, data.workspaceId, data.connectionId, data.email, data.phone));
