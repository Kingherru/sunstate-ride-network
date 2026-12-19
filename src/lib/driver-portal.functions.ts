import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { DriverLeg, DriverProfile, DriverSettings, DriverEarning, DriverConnection, DriverAdjustment, DriverFleet } from './driver-portal';
import { readDriverPages } from './driver-read';
import { openOwnLicense } from './driver-license';
import { withLegWaits, withLegEndpoints, type LegEndpoint } from './driver-portal';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), id = z.object({ id: z.string().uuid() }).strict();
const rpc = async (c: any, fn: string, args?: Record<string, unknown>) => { const { data, error } = await c.supabase.rpc(fn, args); if (error) throw new Error(error.message); return data; };
const paged = <T,>(c: any, fn: string, order: string, args?: Record<string, unknown>) => readDriverPages<T>(async (from, to) => {
  const { data, error } = await c.supabase.rpc(fn, args).order(order).order('id').range(from, to);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
});

/* Signed-in driver */
export const getMyDriverPortal = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ from: day, to: day }).parse(i))
  .handler(async ({ data, context }) => {
    const [invites, profiles, legs, settings, waits, endpoints] = await Promise.all([rpc(context, 'my_driver_invitations'), rpc(context, 'my_driver_profiles'), paged<DriverLeg>(context, 'my_driver_schedule_responses', 'leg_date', { _from: data.from, _to: data.to }), rpc(context, 'my_driver_settings'), rpc(context, 'my_driver_leg_wait_requests', { _from: data.from, _to: data.to }), rpc(context, 'my_driver_leg_endpoints', { _from: data.from, _to: data.to })]);
    return { invites: (invites ?? []) as { id: string; provider_name: string | null; driver_name: string; invited_at: string }[], profiles: (profiles ?? []) as DriverProfile[], legs: withLegEndpoints(withLegWaits((legs ?? []) as DriverLeg[], (waits ?? []) as { leg_id: string; requested_wait_minutes: number }[]), (endpoints ?? []) as { leg_id: string; pickup: LegEndpoint | null; dropoff: LegEndpoint | null }[]), settings: settings as DriverSettings };
  });
/** The driver's own licence summary and assigned vehicles. A failed read is reported as a failure, never as "no vehicle". */
export const getMyDriverFleet = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [fleet, license] = await Promise.all([rpc(context, 'my_driver_fleet'), rpc(context, 'my_driver_license')]);
    const own = new Map(((license ?? []) as { driver_id: string; license_state: string | null; license_file_id: string | null; license_file_name: string | null }[]).map(l => [l.driver_id, l]));
    return ((fleet ?? []) as DriverFleet[]).map(f => { const l = own.get(f.driver_id); return { ...f, license_state: l?.license_state ?? null, license_file_id: l?.license_file_id ?? null, license_file_name: l?.license_file_name ?? null }; });
  });
/** Short-lived private access to the signed-in driver's own current licence file. The server resolves identity, active connection, provider and exact document; the browser never names a path. */
export const openMyDriverLicense = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ driverId: z.string().uuid(), documentId: z.string().uuid() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    return openOwnLicense({
      lookup: async (user, driver, document) => { const { data: rows, error } = await (supabaseAdmin as any).rpc('driver_own_license_file', { _user: user, _driver: driver, _document: document }); return error ? null : ((rows ?? [])[0] ?? null); },
      sign: async path => { const { data: signed, error } = await supabaseAdmin.storage.from('driver-employee-docs').createSignedUrl(path, 60); return error ? null : signed?.signedUrl ?? null; },
      dropbox: async (file, driver) => { const { readDropboxEmployeeDocumentVerified } = await import('./dropbox-documents.server'); return readDropboxEmployeeDocumentVerified(file.workspace_id, driver, file); },
    }, { userId: context.userId, driverId: data.driverId, documentId: data.documentId });
  });
export const getMyDriverConnections = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ((await rpc(context, 'my_driver_connections')) ?? []) as DriverConnection[]);
export const getMyDriverConnectionInvitations = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ((await rpc(context, 'my_driver_connection_invitations')) ?? []) as { id: string; provider_workspace_id: string; provider_name: string | null; driver_name: string; invited_at: string; employment_type: string | null }[]);
export const getMyDriverEarnings = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => paged<DriverEarning>(context, 'my_driver_earnings_detail', 'completed_at'));
/** The signed-in driver's own recorded adjustments (date and amount only). */
export const getMyDriverAdjustments = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => paged<DriverAdjustment>(context, 'my_driver_adjustments', 'applied_on'));
export const respondToDriverLeg = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ offerId: z.string().uuid(), accept: z.boolean() }).strict().parse(i))
  .handler(async ({ data, context }) => rpc(context, 'respond_to_driver_leg', { _offer: data.offerId, _accept: data.accept }) as Promise<{ ok: boolean; already: boolean; status: 'accepted' | 'declined' }>);
const shift = z.object({ off: z.boolean(), start: z.string(), end: z.string() }).strict();
export const driverSettingsInput = z.object({
  first: z.string().trim().min(1).max(80), last: z.string().trim().min(1).max(80), phone: z.string().trim().max(32), clock: z.enum(['12', '24']),
  home: z.object({ address: z.string().trim().max(300), city: z.string().trim().max(100), state: z.string().regex(/^([A-Z]{2})?$/), zip: z.string().regex(/^([0-9]{5}(-[0-9]{4})?)?$/) }).strict(),
  availability: z.array(z.object({ driver_id: z.string().uuid(), availability: z.object({ mode: z.enum(['weekly', 'flexible']), days: z.record(z.string().regex(/^[0-6]$/), shift) }).strict() }).strict()),
}).strict();
export type DriverSettingsInput = z.infer<typeof driverSettingsInput>;
export const saveMyDriverSettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => driverSettingsInput.parse(i))
  .handler(async ({ data, context }) => { await rpc(context, 'save_my_driver_settings', { _first: data.first, _last: data.last, _phone: data.phone, _clock: data.clock, _home: data.home, _availability: data.availability }); return { ok: true }; });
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
