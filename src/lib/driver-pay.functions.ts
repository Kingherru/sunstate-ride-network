import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { ApprovedShift, PayBasis, W2Terms } from './driver-pay';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const ws = z.object({ workspaceId: z.string().uuid() });

export type W2PaySettings = { pay_basis: PayBasis; rate_cents: number; overtime_weekly_hours: number; overtime_multiplier: number };
const DEFAULTS: W2PaySettings = { pay_basis: 'hourly', rate_cents: 0, overtime_weekly_hours: 40, overtime_multiplier: 1.5 };

/** Provider W-2 defaults, per-driver overrides and approved shifts (managers only; row rules decide). */
export const getW2Pay = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ws.extend({ from: day, to: day }).parse(i))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const [s, o, a] = await Promise.all([
      db.from('provider_w2_pay_settings').select('pay_basis,rate_cents,overtime_weekly_hours,overtime_multiplier').eq('workspace_id', data.workspaceId).maybeSingle(),
      db.from('driver_pay_overrides').select('driver_id,pay_basis,rate_cents').eq('workspace_id', data.workspaceId),
      db.from('driver_approved_shifts').select('driver_id,work_date,start_time,end_time').eq('workspace_id', data.workspaceId).gte('work_date', data.from).lte('work_date', data.to).order('work_date'),
    ]);
    if (s.error || o.error || a.error) throw new Error('W-2 pay settings unavailable');
    const settings: W2PaySettings = s.data ? { pay_basis: s.data.pay_basis, rate_cents: s.data.rate_cents, overtime_weekly_hours: Number(s.data.overtime_weekly_hours), overtime_multiplier: Number(s.data.overtime_multiplier) } : DEFAULTS;
    return { saved: !!s.data, settings, overrides: (o.data ?? []) as { driver_id: string; pay_basis: PayBasis | null; rate_cents: number | null }[], shifts: ((a.data ?? []) as ApprovedShift[]).map(x => ({ ...x, start_time: x.start_time.slice(0, 5), end_time: x.end_time.slice(0, 5) })) };
  });

export const saveW2PaySettings = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ws.extend({ pay_basis: z.enum(['hourly', 'per_leg']), rate_cents: z.number().int().min(0).max(1_000_000), overtime_weekly_hours: z.number().gt(0).max(168), overtime_multiplier: z.number().min(1).max(5) }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const { workspaceId, ...rest } = data;
    const { error } = await (context.supabase as any).from('provider_w2_pay_settings').upsert({ workspace_id: workspaceId, ...rest, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error('Only owners and admins can change W-2 pay settings.');
    return { ok: true };
  });

export const saveDriverPayOverride = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ws.extend({ driverId: z.string().uuid(), pay_basis: z.enum(['hourly', 'per_leg']).nullable(), rate_cents: z.number().int().min(0).max(1_000_000).nullable() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const { error } = data.pay_basis == null && data.rate_cents == null
      ? await db.from('driver_pay_overrides').delete().eq('driver_id', data.driverId).eq('workspace_id', data.workspaceId)
      : await db.from('driver_pay_overrides').upsert({ driver_id: data.driverId, workspace_id: data.workspaceId, pay_basis: data.pay_basis, rate_cents: data.rate_cents, updated_by: context.userId, updated_at: new Date().toISOString() });
    if (error) throw new Error('Override not saved.');
    return { ok: true };
  });

/** Approve (or clear with start=null) one driver's actual shift for a day. */
export const approveDriverShift = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => ws.extend({ driverId: z.string().uuid(), date: day, start: hhmm.nullable(), end: hhmm.nullable() }).strict().parse(i))
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    if (!data.start || !data.end) { const { error } = await db.from('driver_approved_shifts').delete().eq('driver_id', data.driverId).eq('work_date', data.date).eq('workspace_id', data.workspaceId); if (error) throw new Error('Not cleared.'); return { ok: true }; }
    if (data.end <= data.start) throw new Error('End must be after start.');
    const { error } = await db.from('driver_approved_shifts').upsert({ workspace_id: data.workspaceId, driver_id: data.driverId, work_date: data.date, start_time: data.start, end_time: data.end, approved_by: context.userId, approved_at: new Date().toISOString() }, { onConflict: 'driver_id,work_date' });
    if (error) throw new Error('Approved hours not saved.');
    return { ok: true };
  });

/** The signed-in driver's own W-2 terms and approved shifts. */
export const getMyW2Pay = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const [t, h] = await Promise.all([db.rpc('my_driver_w2_terms'), db.rpc('my_driver_w2_hours')]);
    const terms = ((t.data ?? []) as any[]).map(r => ({ driver_id: r.driver_id, pay_basis: r.pay_basis, rate_cents: r.rate_cents, overtime_weekly_hours: Number(r.overtime_weekly_hours), overtime_multiplier: Number(r.overtime_multiplier) })) as W2Terms[];
    const shifts = ((h.data ?? []) as any[]).map(r => ({ driver_id: r.driver_id, work_date: r.work_date, start_time: String(r.start_time).slice(0, 5), end_time: String(r.end_time).slice(0, 5) })) as ApprovedShift[];
    return { terms, shifts };
  });
