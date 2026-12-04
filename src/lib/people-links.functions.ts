import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const target = z.object({ kind: z.enum(['patient', 'contact']), id: z.string().uuid() }).strict();
/** Moves one payer link (patient default payer or contact payer) as the signed-in user; RLS and scope triggers decide access. */
export const setPayerLink = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ payerId: z.string().uuid(), from: target.nullable(), to: target.nullable() }).strict().parse(i))
  .handler(async ({ data, context }): Promise<{ ok: true } | { error: string }> => {
    const sb = context.supabase;
    const { data: payer } = await sb.from('payers').select('id,linked_contact_id').eq('id', data.payerId).eq('active', true).maybeSingle();
    if (!payer) return { error: 'Payer not available.' };
    if (data.from && data.to && data.from.kind === data.to.kind && data.from.id === data.to.id) return { ok: true };
    const one = async (q: PromiseLike<{ data: unknown[] | null; error: unknown }>) => { const r = await q; if (r.error || !r.data?.length) throw new Error('Link not saved. Check your access to this record.'); };
    try {
      if (data.to?.kind === 'patient') await one(sb.from('saved_patients').update({ default_payer_id: data.payerId }).eq('id', data.to.id).eq('active', true).select('id'));
      if (data.to?.kind === 'contact') {
        await one(sb.from('provider_contacts').update({ payer_id: data.payerId }).eq('id', data.to.id).eq('active', true).select('id'));
        await one(sb.from('payers').update({ linked_contact_id: data.to.id }).eq('id', data.payerId).select('id'));
      }
      if (data.from?.kind === 'patient') await one(sb.from('saved_patients').update({ default_payer_id: null }).eq('id', data.from.id).eq('default_payer_id', data.payerId).select('id'));
      if (data.from?.kind === 'contact') {
        await sb.from('provider_contacts').update({ payer_id: null }).eq('id', data.from.id).eq('payer_id', data.payerId);
        if (payer.linked_contact_id === data.from.id) await sb.from('payers').update({ linked_contact_id: null }).eq('id', data.payerId).eq('linked_contact_id', data.from.id);
      }
      return { ok: true };
    } catch (e) { return { error: e instanceof Error ? e.message : 'Link not saved.' }; }
  });
