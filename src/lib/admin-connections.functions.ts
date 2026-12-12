import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { adminConnections, adminConnectionSearch, adminConnectionChange } from './admin-connections.server';

const scope = z.object({ workspaceId: z.string().uuid() }).strict();
export const getAdminAccountConnections = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((i: unknown) => scope.parse(i))
  .handler(async ({ data, context }) => adminConnections(context, data.workspaceId));
export const searchAdminConnectionBusinesses = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid(), mode: z.literal('name'), value: z.string().trim().min(2).max(254) }).strict().parse(i))
  .handler(async ({ data, context }) => adminConnectionSearch(context, data.workspaceId, data.mode, data.value));
export const adminConnectionAction = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid(), action: z.enum(['request', 'accept', 'decline', 'cancel', 'disconnect']), invitationId: z.string().uuid().optional(), targetId: z.string().uuid().optional(), confirmed: z.literal(true) }).strict().superRefine((v, ctx) => { if (v.action === 'request' ? !v.targetId : !v.invitationId) ctx.addIssue({ code: 'custom', message: 'Connection record required.' }); }).parse(i))
  .handler(async ({ data, context }) => adminConnectionChange(context, data));
