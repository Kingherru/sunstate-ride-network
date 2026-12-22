/** One rule for every server boundary that creates Express links or moves provider money. Pure, so it is tested directly. */
export type PayoutEnv = 'sandbox' | 'live';
export type PayoutAction = 'express_onboarding' | 'express_dashboard' | 'cash_out' | 'payout_transfer';
export const PAYOUTS_NOT_ACTIVATED = 'Stripe Express payouts are prepared but not activated. No account or link was created.';
export const MONEY_MOVEMENT_NOT_ACTIVATED = 'Provider cash-out and payout transfers are not activated. No money was moved.';
/** Live Express onboarding, the Express dashboard, cash-out and payout transfers stay closed here until the owner separately approves them. */
const LIVE_PAYOUTS_APPROVED: boolean = false;

export function payoutGate(action: PayoutAction, environment: unknown, vars: { sandboxEnabled?: string | undefined }): { open: true; environment: PayoutEnv } | { open: false; reason: string } {
  const reason = action === 'cash_out' || action === 'payout_transfer' ? MONEY_MOVEMENT_NOT_ACTIVATED : PAYOUTS_NOT_ACTIVATED;
  if (environment !== 'sandbox' && environment !== 'live') return { open: false, reason };
  if (environment === 'live') return LIVE_PAYOUTS_APPROVED ? { open: true, environment } : { open: false, reason };
  return vars.sandboxEnabled === 'true' ? { open: true, environment } : { open: false, reason };
}

/** A signed connected-account event is acted on only when its mode matches the endpoint's environment and it names exactly one account. */
export type ConnectEvent = { type?: string; account?: string | null; livemode?: boolean; data?: { object?: { id?: string | null } | null } };
export function connectEventScope(event: ConnectEvent, environment: PayoutEnv): { ok: true; account: string } | { ok: false; reason: 'wrong_environment' | 'missing_account' | 'account_mismatch' } {
  if (event.livemode !== (environment === 'live')) return { ok: false, reason: 'wrong_environment' };
  const account = typeof event.account === 'string' ? event.account : '';
  if (!account) return { ok: false, reason: 'missing_account' };
  // account.updated carries the account itself: it must be the account the event was delivered for.
  if (event.type === 'account.updated' && event.data?.object?.id !== account) return { ok: false, reason: 'account_mismatch' };
  return { ok: true, account };
}
