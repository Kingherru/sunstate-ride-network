// Server-only: the activation gate and verified payout bindings. Never import from client-reachable modules.
import { payoutGate, type PayoutAction, type PayoutEnv } from './payout-activation';
import { requireProviderOwner } from './provider-financial-access.server';

/** The environment money would move in: live once live payments exist, otherwise sandbox. */
export const moneyEnvironment = (): PayoutEnv => (process.env['STRIPE_LIVE_API_KEY'] ? 'live' : 'sandbox');
export const currentPayoutGate = (action: PayoutAction, environment: unknown) => payoutGate(action, environment, { sandboxEnabled: process.env['STRIPE_CONNECT_SANDBOX_ENABLED'] });

const MISMATCH = 'Payout account does not match this business and environment.';
/**
 * The signed-in active owner's stored Express account for exactly this business and environment, read from server state only.
 * Returns null when none is bound yet; a row for another business or environment, or another person's binding for this business, is refused.
 */
export async function ownerPayoutAccount(context: any, workspaceId: string, environment: PayoutEnv): Promise<string | null> {
  await requireProviderOwner(context, workspaceId);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: rows, error } = await supabaseAdmin.from('provider_payout_accounts').select('user_id,stripe_account_id,workspace_id,environment')
    .or(`user_id.eq.${context.userId},and(workspace_id.eq.${workspaceId},environment.eq.${environment})`);
  if (error) throw new Error('Payout account unavailable.');
  const all = rows ?? [], mine = all.find(r => r.user_id === context.userId);
  if (all.some(r => r.user_id !== context.userId)) throw new Error(MISMATCH);
  if (mine && (mine.workspace_id !== workspaceId || mine.environment !== environment)) throw new Error(MISMATCH);
  return mine?.stripe_account_id ?? null;
}

/** The caller's own binding, proven against current ownership before any status read or refresh. Fails closed on missing scope. */
export async function ownBoundPayoutAccount(context: any): Promise<{ account: string; workspaceId: string; environment: PayoutEnv } | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.from('provider_payout_accounts').select('stripe_account_id,workspace_id,environment').eq('user_id', context.userId).maybeSingle();
  if (error) throw new Error('Payout account unavailable.');
  if (!data?.stripe_account_id || !data.workspace_id || (data.environment !== 'sandbox' && data.environment !== 'live')) return null;
  await ownerPayoutAccount(context, data.workspace_id, data.environment);
  return { account: data.stripe_account_id, workspaceId: data.workspace_id, environment: data.environment };
}

/** Destination for money owed to one provider: the single ready binding of a still-valid owner in that environment, else null. */
export async function payoutDestination(userId: string, environment: PayoutEnv): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.rpc('payout_destination', { _user: userId, _environment: environment });
  return error || typeof data !== 'string' || !data ? null : data;
}
