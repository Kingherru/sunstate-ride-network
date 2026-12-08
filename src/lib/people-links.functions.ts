import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const target = z.object({ kind: z.enum(['patient', 'contact']), id: z.string().uuid() }).strict();
/** Moves one payer link (patient default payer or contact payer) as the signed-in user; RLS and scope triggers decide access. */
export const setPayerLink = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ payerId: z.string().uuid(), from: target.nullable(), to: target.nullable() }).strict().parse(i))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: string }> => {
    // One all-or-nothing database step (set_payer_link); row-level rules still decide access.
    const { error } = await context.supabase.rpc('set_payer_link', {
      _payer: data.payerId, _from_kind: data.from?.kind ?? null, _from_id: data.from?.id ?? null, _to_kind: data.to?.kind ?? null, _to_id: data.to?.id ?? null,
    } as any);
    if (error) return { error: /Payer not available/.test(error.message) ? 'Payer not available.' : 'Link not saved. Check your access to this record.' };
    return { ok: true };
  });
