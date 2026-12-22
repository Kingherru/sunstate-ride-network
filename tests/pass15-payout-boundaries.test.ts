import { afterEach, describe, expect, it, vi } from 'vitest';
// MOCKED Stripe, database and Stripe-evidence reads; the webhook signature check and the gate rule are the real code. Synthetic ids and secrets only.
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => { const b: any = { middleware: () => b, inputValidator: () => b, handler: (h: any) => h }; return b; } }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (o: any) => o }));
vi.mock('../src/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
const m = vi.hoisted(() => ({ transfer: vi.fn(), reconcile: vi.fn(), payout: vi.fn(), marked: vi.fn(), rpc: vi.fn(), tables: [] as string[], own: null as any, bound: [] as any[] }));
vi.mock('../src/lib/stripe.server', async (orig) => ({ ...(await orig<any>()), createStripeClient: () => ({ transfers: { create: m.transfer } }) }));
vi.mock('../src/lib/verification-evidence.server', () => ({ reconcileConnectEvidence: m.reconcile }));
vi.mock('../src/lib/network-payments.server', () => ({ alreadyProcessed: async () => false, markProcessed: m.marked, reconcileSettlementPayout: m.payout }));
vi.mock('../src/lib/finance/notify.server', () => ({ sendFinanceEmail: vi.fn(), formatUsd: (n: number) => String(n) }));
vi.mock('../src/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: m.rpc, from: (table: string) => {
  m.tables.push(table); const filters: Record<string, string> = {};
  const q: any = { select: () => q, eq: (k: string, v: string) => { filters[k] = v; return q; }, or: () => Promise.resolve({ data: m.own ? [{ user_id: 'synthetic-owner-a', ...m.own }] : [], error: null }),
    maybeSingle: async () => ({ data: m.own, error: null }), then: (res: any) => res({ data: m.bound.filter(r => r.stripe_account_id === filters['stripe_account_id'] && r.environment === filters['environment']), error: null }) };
  return q; } } }));
import { connectEventScope, payoutGate } from '../src/lib/payout-activation';
import { verifyWebhook } from '../src/lib/stripe.server';
import { refreshPayoutAccount } from '../src/lib/payouts.functions';
import { attemptTripPayoutRelease } from '../src/lib/payouts.server';
import { requestCashout } from '../src/lib/finance/finance.functions';
import { Route as CashoutTick } from '../src/routes/api/public/hooks/fin-cashout-tick';
import { Route as ConnectWebhook } from '../src/routes/api/public/payments/connect-webhook';

const ws = '00000000-0000-4000-8000-000000000001';
const context = (role: string | null = 'owner') => ({ userId: 'synthetic-owner-a', supabase: { rpc: vi.fn(async () => ({ data: role })), from: () => { const q: any = {}; for (const k of ['select', 'eq']) q[k] = () => q; q.maybeSingle = async () => ({ data: { id: ws, account_type: 'provider', status: 'active' } }); return q; } } });
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); m.tables = []; m.own = null; m.bound = []; });

describe('activation gate (real rule)', () => {
  it('live is closed for onboarding, dashboard, cash-out and transfers; sandbox needs its explicit switch; unknown environments are closed', () => {
    for (const action of ['express_onboarding', 'express_dashboard', 'cash_out', 'payout_transfer'] as const) {
      expect(payoutGate(action, 'live', { sandboxEnabled: 'true' }).open).toBe(false);
      expect(payoutGate(action, 'sandbox', {}).open).toBe(false);
      expect(payoutGate(action, 'sandbox', { sandboxEnabled: 'TRUE' }).open).toBe(false);
      expect(payoutGate(action, 'sandbox', { sandboxEnabled: 'true' })).toEqual({ open: true, environment: 'sandbox' });
      expect(payoutGate(action, undefined, { sandboxEnabled: 'true' }).open).toBe(false);
      expect(payoutGate(action, 'production', { sandboxEnabled: 'true' }).open).toBe(false);
    }
  });
});

describe('money movement is closed at the server boundaries (mocked Stripe and database)', () => {
  it('scheduled cash-out job: wrong secret is refused; with live payments configured it stops before reading the queue or calling Stripe', async () => {
    const post = (CashoutTick as any).server.handlers.POST;
    vi.stubEnv('FIN_CRON_SECRET', 'synthetic-cron-secret'); vi.stubEnv('STRIPE_LIVE_API_KEY', 'synthetic-live'); vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED', 'true');
    expect((await post({ request: new Request('http://localhost/api/public/hooks/fin-cashout-tick', { method: 'POST', headers: { 'x-cron-secret': 'wrong' } }) })).status).toBe(401);
    const res = await post({ request: new Request('http://localhost/api/public/hooks/fin-cashout-tick', { method: 'POST', headers: { 'x-cron-secret': 'synthetic-cron-secret' } }) });
    expect(await res.json()).toMatchObject({ disabled: true, processed: 0 });
    expect(m.tables).toEqual([]); expect(m.rpc).not.toHaveBeenCalled(); expect(m.transfer).not.toHaveBeenCalled();
  });
  it('trip payout release (admin action and its scheduled job) is skipped before any read, write or transfer, in live and in un-switched sandbox', async () => {
    vi.stubEnv('STRIPE_LIVE_API_KEY', 'synthetic-live');
    expect(await attemptTripPayoutRelease({ tripId: 'trip-synthetic', actorUserId: 'admin-synthetic', overrideWait: true })).toMatchObject({ ok: false, status: 'skipped', reason: 'payout_transfers_not_activated' });
    vi.stubEnv('STRIPE_LIVE_API_KEY', '');
    expect((await attemptTripPayoutRelease({ tripId: 'trip-synthetic', actorUserId: null })).reason).toBe('payout_transfers_not_activated');
    expect(m.tables).toEqual([]); expect(m.transfer).not.toHaveBeenCalled();
  });
  it('a cash-out request is refused before the balance procedure is called', async () => {
    const ctx = context(); vi.stubEnv('STRIPE_LIVE_API_KEY', 'synthetic-live');
    await expect((requestCashout as any)({ context: ctx, data: { amount_cents: 2500 } })).rejects.toThrow(/not available yet/);
    expect(ctx.supabase.rpc).not.toHaveBeenCalled();
  });
});

describe('status refresh uses the verified server binding (mocked Stripe and database)', () => {
  const run = (ctx: any) => (refreshPayoutAccount as any)({ context: ctx });
  it('no binding, or a binding without business or environment, never reaches Stripe', async () => {
    expect(await run(context())).toMatchObject({ ok: false, error: 'No connected account' });
    m.own = { stripe_account_id: 'acct-synthetic', workspace_id: null, environment: 'sandbox' }; expect((await run(context())).ok).toBe(false);
    m.own = { stripe_account_id: 'acct-synthetic', workspace_id: ws, environment: null }; expect((await run(context())).ok).toBe(false);
    expect(m.reconcile).not.toHaveBeenCalled();
  });
  it('staff and a removed owner are refused; the active owner refreshes the stored account in its stored environment', async () => {
    m.own = { stripe_account_id: 'acct-synthetic', workspace_id: ws, environment: 'sandbox' };
    expect((await run(context('admin'))).error).toContain('owner'); expect((await run(context(null))).error).toContain('owner');
    expect(m.reconcile).not.toHaveBeenCalled();
    vi.stubEnv('STRIPE_LIVE_API_KEY', 'synthetic-live'); // the live key being present must not change which environment is read
    expect((await run(context())).ok).toBe(true);
    expect(m.reconcile).toHaveBeenCalledTimes(1); expect(m.reconcile).toHaveBeenCalledWith({ id: 'acct-synthetic' }, 'sandbox');
  });
});

async function signed(body: string, secret: string, time = String(Math.floor(Date.now() / 1000))) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${time}.${body}`));
  return `t=${time},v1=${Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')}`;
}
describe('connected-account webhook (real signature check; mocked database and Stripe reads)', () => {
  const post = (ConnectWebhook as any).server.handlers.POST;
  const secrets = () => { vi.stubEnv('STRIPE_CONNECT_SANDBOX_WEBHOOK_SECRET', 'synthetic-connect-sandbox'); vi.stubEnv('STRIPE_CONNECT_LIVE_WEBHOOK_SECRET', 'synthetic-connect-live'); vi.stubEnv('PAYMENTS_LIVE_WEBHOOK_SECRET', 'synthetic-platform-live'); };
  const event = (extra: any = {}) => JSON.stringify({ id: 'evt_synthetic', type: 'account.updated', livemode: true, account: 'acct_A', data: { object: { id: 'acct_A' } }, ...extra });
  const send = async (env: string, body: string, secret: string, tamper = false) => post({ request: new Request(`http://localhost/api/public/payments/connect-webhook?env=${env}`, { method: 'POST', headers: { 'stripe-signature': await signed(body, secret) }, body: tamper ? body.replace('acct_A', 'acct_B') : body }) });

  it('each environment only accepts its own connected-account secret; tampered bodies and the platform secret fail', async () => {
    secrets(); const body = event();
    const req = async (secret: string, text = body) => new Request('http://localhost/x', { method: 'POST', headers: { 'stripe-signature': await signed(body, secret) }, body: text });
    expect((await verifyWebhook(await req('synthetic-connect-live'), 'live', 'connect')).type).toBe('account.updated');
    await expect(verifyWebhook(await req('synthetic-connect-sandbox'), 'live', 'connect')).rejects.toThrow();
    await expect(verifyWebhook(await req('synthetic-connect-live'), 'sandbox', 'connect')).rejects.toThrow();
    await expect(verifyWebhook(await req('synthetic-platform-live'), 'live', 'connect')).rejects.toThrow();
    await expect(verifyWebhook(await req('synthetic-connect-live', body.replace('acct_A', 'acct_B')), 'live', 'connect')).rejects.toThrow();
    expect((await send('live', body, 'synthetic-connect-sandbox')).status).toBe(400);
    expect((await send('live', body, 'synthetic-connect-live', true)).status).toBe(400);
    expect((await post({ request: new Request('http://localhost/api/public/payments/connect-webhook?env=live', { method: 'POST', body }) })).status).toBe(400);
    expect(m.reconcile).not.toHaveBeenCalled(); expect(m.payout).not.toHaveBeenCalled();
  });
  it('a correctly signed event still changes nothing for the wrong mode, a mismatched account or an account not bound in that environment', async () => {
    secrets(); m.bound = [{ stripe_account_id: 'acct_A', environment: 'sandbox', user_id: 'synthetic-owner-a' }];
    expect(await (await send('live', event({ livemode: false }), 'synthetic-connect-live')).json()).toMatchObject({ ignored: 'wrong_environment' });
    expect(await (await send('live', event({ data: { object: { id: 'acct_B' } } }), 'synthetic-connect-live')).json()).toMatchObject({ ignored: 'account_mismatch' });
    expect(await (await send('live', event({ account: undefined }), 'synthetic-connect-live')).json()).toMatchObject({ ignored: 'missing_account' });
    expect(await (await send('live', event(), 'synthetic-connect-live')).json()).toMatchObject({ ignored: 'unbound_account' }); // bound in sandbox only
    expect(await (await send('live', event({ type: 'payout.paid', data: { object: { id: 'po_synthetic' } } }), 'synthetic-connect-live')).json()).toMatchObject({ ignored: 'unbound_account' });
    expect(m.reconcile).not.toHaveBeenCalled(); expect(m.payout).not.toHaveBeenCalled(); expect(m.marked).not.toHaveBeenCalled();
  });
  it('an account bound in that environment is reconciled as itself only', async () => {
    secrets(); m.bound = [{ stripe_account_id: 'acct_A', environment: 'live', user_id: 'synthetic-owner-a' }];
    expect((await send('live', event(), 'synthetic-connect-live')).status).toBe(200);
    expect(m.reconcile).toHaveBeenCalledWith({ id: 'acct_A' }, 'live');
    await send('live', event({ id: 'evt_2', type: 'payout.failed', data: { object: { id: 'po_synthetic' } } }), 'synthetic-connect-live');
    expect(m.payout).toHaveBeenCalledWith({ id: 'po_synthetic' }, 'payout.failed', 'acct_A');
  });
  it('scope rule', () => {
    expect(connectEventScope({ type: 'payout.paid', account: 'acct_A', livemode: false }, 'sandbox')).toEqual({ ok: true, account: 'acct_A' });
    expect(connectEventScope({ type: 'payout.paid', account: 'acct_A', livemode: true }, 'sandbox')).toEqual({ ok: false, reason: 'wrong_environment' });
    expect(connectEventScope({ type: 'payout.paid', account: 'acct_A' }, 'live')).toEqual({ ok: false, reason: 'wrong_environment' });
  });
});
