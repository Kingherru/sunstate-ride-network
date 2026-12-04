import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { DriverLeg, DriverProfile } from './driver-portal';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), id = z.object({ id: z.string().uuid() }).strict();
const rpc = async (c: any, fn: string, args?: Record<string, unknown>) => { const { data, error } = await c.supabase.rpc(fn, args); if (error) throw new Error(error.message); return data; };

/* Signed-in driver */
export const getMyDriverPortal = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ from: day, to: day }).parse(i))
  .handler(async ({ data, context }) => {
    const [invites, profiles, legs] = await Promise.all([rpc(context, 'my_driver_invitations'), rpc(context, 'my_driver_profiles'), rpc(context, 'my_driver_legs', { _from: data.from, _to: data.to })]);
    return { invites: (invites ?? []) as { id: string; provider_name: string | null; driver_name: string; invited_at: string }[], profiles: (profiles ?? []) as DriverProfile[], legs: (legs ?? []) as DriverLeg[] };
  });
export const acceptDriverInvitation = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => id.parse(i)).handler(async ({ data, context }) => rpc(context, 'accept_driver_invitation', { _link: data.id }) as Promise<{ ok: boolean; already: boolean }>);

/* Provider */
export const listDriverAccountLinks = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).from('driver_account_links').select('id,driver_id,status,invited_at,connected_at,revoked_at').eq('workspace_id', data.workspaceId).order('invited_at', { ascending: false });
    if (error) return [] as { id: string; driver_id: string; status: 'pending' | 'connected' | 'revoked'; invited_at: string; connected_at: string | null; revoked_at: string | null }[];
    return rows as { id: string; driver_id: string; status: 'pending' | 'connected' | 'revoked'; invited_at: string; connected_at: string | null; revoked_at: string | null }[];
  });
export const inviteDriverAccount = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ driverId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => rpc(context, 'invite_driver_account', { _driver: data.driverId }) as Promise<{ id: string; status: string; already: boolean }>);
/** Ends one provider–driver link (provider manager or the driver). History is kept; the driver's upcoming legs are flagged. */
export const revokeDriverAccount = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ id: z.string().uuid(), reason: z.string().trim().max(300).optional() }).strict().parse(i))
  .handler(async ({ data, context }) => rpc(context, 'revoke_driver_account', { _link: data.id, _reason: data.reason ?? null }) as Promise<{ ok: boolean; already: boolean; flagged: number }>);
