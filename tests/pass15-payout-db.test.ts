import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// REAL database checks: an isolated in-memory PostgreSQL running the journaled migration verbatim. Synthetic owners, businesses and account ids only; no Stripe.
const migration = readFileSync('drizzle/migrations/0196_payout_accounts_server_managed.sql', 'utf8');
const db = new PGlite(), id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const ownerA = id(1), ownerB = id(2), staffA = id(3), removedA = id(4), admin = id(5), wsA = id(11), wsB = id(12), wsFacility = id(13);
async function as<T = any>(role: 'anon' | 'authenticated' | 'service_role', uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid','${uid ?? ''}',false); SET ROLE ${role};`);
  try { return (await db.query<T>(sql, params)).rows; } finally { await db.exec('RESET ROLE'); }
}
const root = (sql: string) => db.exec(`RESET ROLE; ${sql}`);
const bind = (user: string, ws: string, env: string, account: string) => as<{ r: string }>('service_role', null, 'SELECT public.bind_provider_payout_account($1,$2,$3,$4) AS r', [user, ws, env, account]);

beforeAll(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TYPE payout_account_status AS ENUM('not_connected','pending','active','restricted');
CREATE TYPE workspace_role AS ENUM('owner','admin','member'); CREATE TYPE workspace_type AS ENUM('private_pay','facility','hospital','provider');
CREATE TYPE workspace_status AS ENUM('active','pending','suspended'); CREATE TYPE profile_status AS ENUM('active','suspended');
CREATE TABLE workspaces(id uuid PRIMARY KEY, account_type workspace_type, status workspace_status);
CREATE TABLE workspace_members(workspace_id uuid, user_id uuid, role workspace_role, is_contractor boolean NOT NULL DEFAULT false, removed_at timestamptz);
CREATE TABLE user_profiles(user_id uuid PRIMARY KEY, status profile_status NOT NULL DEFAULT 'active', deleted_at timestamptz, mfn_id text);
CREATE TABLE provider_payout_accounts(user_id uuid PRIMARY KEY, stripe_account_id text UNIQUE, status payout_account_status NOT NULL DEFAULT 'not_connected', payouts_enabled boolean NOT NULL DEFAULT false, charges_enabled boolean NOT NULL DEFAULT false, details_submitted boolean NOT NULL DEFAULT false, requirements_due jsonb, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), workspace_id uuid, environment text, identity_ready boolean NOT NULL DEFAULT false, capability_readiness jsonb, disabled_reason_code text);
GRANT ALL ON provider_payout_accounts TO anon, authenticated, service_role;
ALTER TABLE provider_payout_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner creates their payout account" ON provider_payout_accounts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owner or admin can view payout account" ON provider_payout_accounts FOR SELECT USING (auth.uid() = user_id OR current_setting('test.master',true)='yes');
CREATE FUNCTION admin_can(text,text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT current_setting('test.admin',true)='yes'$$;
CREATE FUNCTION admin_can_account(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT current_setting('test.scope',true)='all' OR $1::text=current_setting('test.scope',true)$$;
CREATE TABLE platform_launch_flags(key text PRIMARY KEY, enabled boolean NOT NULL DEFAULT false, updated_by uuid, updated_at timestamptz);
CREATE TABLE provider_balances(provider_user_id uuid PRIMARY KEY, available_cents bigint NOT NULL, updated_at timestamptz);
CREATE TABLE provider_cashouts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_user_id uuid, amount_cents bigint, status text DEFAULT 'requested');
CREATE TABLE provider_balance_entries(provider_user_id uuid, cashout_id uuid, kind text, amount_cents bigint, state text, note text);
CREATE TABLE network_settlements(id uuid PRIMARY KEY, receiver_workspace_id uuid, stripe_environment text, transfer_status text, payout_ref text, payout_status text, paid_out_at timestamptz, transfer_created_at timestamptz);
CREATE TABLE network_transfers(settlement_id uuid, destination_ref text, stripe_environment text);
CREATE TABLE network_settlement_events(settlement_id uuid, event_type text);
CREATE FUNCTION public.network_claim_transfer(_settlement uuid, _env text, _actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE acct record; s record;
BEGIN
  SELECT * INTO s FROM public.network_settlements WHERE id=_settlement;
  SELECT stripe_account_id, payouts_enabled INTO acct FROM public.provider_payout_accounts WHERE workspace_id=s.receiver_workspace_id AND environment='sandbox' AND stripe_account_id IS NOT NULL ORDER BY updated_at DESC LIMIT 1;
  IF acct.stripe_account_id IS NULL OR NOT acct.payouts_enabled THEN RAISE EXCEPTION 'Receiver Connect account is not ready'; END IF;
  RETURN jsonb_build_object('destination', acct.stripe_account_id);
END $f$;
INSERT INTO workspaces VALUES('${wsA}','provider','active'),('${wsB}','provider','active'),('${wsFacility}','facility','active');
INSERT INTO user_profiles(user_id) VALUES('${ownerA}'),('${ownerB}'),('${staffA}'),('${removedA}'),('${admin}');
INSERT INTO workspace_members(workspace_id,user_id,role,removed_at) VALUES('${wsA}','${ownerA}','owner',NULL),('${wsB}','${ownerB}','owner',NULL),('${wsA}','${staffA}','admin',NULL),('${wsA}','${removedA}','owner',now()),('${wsFacility}','${ownerB}','owner',NULL);`);
  await db.exec('GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; REVOKE ALL ON provider_payout_accounts FROM service_role; GRANT ALL ON provider_payout_accounts TO service_role;');
  await db.exec(migration);
}, 60000);
afterAll(async () => { await db.close(); });

describe('payout account binding is server-managed (real isolated database)', () => {
  it('browser roles cannot run the server-only procedures or write the table', async () => {
    for (const role of ['anon', 'authenticated'] as const) {
      await expect(as(role, ownerA, 'SELECT public.bind_provider_payout_account($1,$2,$3,$4)', [ownerA, wsA, 'sandbox', 'acct_forged'])).rejects.toThrow(/permission denied/);
      await expect(as(role, ownerA, 'SELECT public.payout_destination($1,$2)', [ownerA, 'sandbox'])).rejects.toThrow(/permission denied/);
      await expect(as(role, ownerA, 'SELECT public.payout_binding_valid($1,$2)', [ownerB, wsB])).rejects.toThrow(/permission denied/);
      await expect(as(role, ownerA, `INSERT INTO provider_payout_accounts(user_id,stripe_account_id,workspace_id,environment,payouts_enabled,status) VALUES('${ownerA}','acct_forged','${wsA}','live',true,'active')`)).rejects.toThrow(/permission denied/);
      await expect(as(role, ownerA, `UPDATE provider_payout_accounts SET stripe_account_id='acct_forged'`)).rejects.toThrow(/permission denied/);
      await expect(as(role, ownerA, 'DELETE FROM provider_payout_accounts')).rejects.toThrow(/permission denied/);
    }
    await expect(as('anon', null, 'SELECT status FROM provider_payout_accounts')).rejects.toThrow(/permission denied/);
    await expect(as('anon', null, 'SELECT * FROM public.admin_payout_account_status()')).rejects.toThrow(/permission denied/);
  });

  it('binds only the active owner of an active provider business, and repeats or conflicts never overwrite', async () => {
    expect((await bind(ownerA, wsA, 'sandbox', 'acct_A'))[0]!.r).toBe('created');
    expect((await bind(ownerA, wsA, 'sandbox', 'acct_A'))[0]!.r).toBe('existing'); // duplicate attempt
    await expect(bind(ownerA, wsA, 'sandbox', 'acct_other')).rejects.toThrow(/does not match/);
    await expect(bind(ownerA, wsA, 'live', 'acct_A')).rejects.toThrow(/does not match/); // wrong environment
    await expect(bind(ownerA, wsB, 'sandbox', 'acct_A')).rejects.toThrow(/active provider business owner/); // wrong workspace
    await expect(bind(staffA, wsA, 'sandbox', 'acct_staff')).rejects.toThrow(/active provider business owner/);
    await expect(bind(removedA, wsA, 'sandbox', 'acct_removed')).rejects.toThrow(/active provider business owner/);
    await expect(bind(ownerB, wsFacility, 'sandbox', 'acct_fac')).rejects.toThrow(/active provider business owner/);
    await expect(bind(ownerB, wsB, 'sandbox', 'acct_A')).rejects.toThrow(/already has a payout binding/); // another owner's account
    await expect(bind(ownerB, wsB, 'staging', 'acct_B')).rejects.toThrow(/scope is invalid/);
    expect((await bind(ownerB, wsB, 'sandbox', 'acct_B'))[0]!.r).toBe('created');
    const rows = await as('service_role', null, 'SELECT user_id,stripe_account_id,workspace_id,environment FROM provider_payout_accounts ORDER BY stripe_account_id');
    expect(rows).toEqual([{ user_id: ownerA, stripe_account_id: 'acct_A', workspace_id: wsA, environment: 'sandbox' }, { user_id: ownerB, stripe_account_id: 'acct_B', workspace_id: wsB, environment: 'sandbox' }]);
  });

  it('owner A reads only their own status and never a Stripe account id; B, staff and a removed owner see nothing of A', async () => {
    expect(await as('authenticated', ownerA, 'SELECT user_id,workspace_id,environment,status::text FROM provider_payout_accounts')).toEqual([{ user_id: ownerA, workspace_id: wsA, environment: 'sandbox', status: 'pending' }]);
    await expect(as('authenticated', ownerA, 'SELECT stripe_account_id FROM provider_payout_accounts')).rejects.toThrow(/permission denied/);
    await expect(as('authenticated', ownerA, 'SELECT * FROM provider_payout_accounts')).rejects.toThrow(/permission denied/);
    expect((await as('authenticated', ownerB, 'SELECT user_id FROM provider_payout_accounts')).map(r => r.user_id)).toEqual([ownerB]);
    expect(await as('authenticated', staffA, 'SELECT user_id FROM provider_payout_accounts')).toEqual([]);
    expect(await as('authenticated', removedA, 'SELECT user_id FROM provider_payout_accounts')).toEqual([]);
    // The old broad admin read is gone even for the top admin.
    await root(`SELECT set_config('test.master','yes',false)`);
    expect(await as('authenticated', admin, 'SELECT user_id FROM provider_payout_accounts')).toEqual([]);
  });

  it('admins get sanitized status only, limited by Payouts permission and account scope', async () => {
    await root(`SELECT set_config('test.admin','no',false), set_config('test.scope','all',false)`);
    expect(await as('authenticated', admin, 'SELECT * FROM public.admin_payout_account_status()')).toEqual([]);
    await root(`SELECT set_config('test.admin','yes',false), set_config('test.scope','${wsB}',false)`);
    const scoped = await as('authenticated', admin, 'SELECT * FROM public.admin_payout_account_status()');
    expect(scoped.map(r => r.workspace_id)).toEqual([wsB]);
    expect(Object.keys(scoped[0]!).sort()).toEqual(['charges_enabled', 'details_submitted', 'environment', 'identity_ready', 'payouts_enabled', 'status', 'workspace_id']);
    expect(JSON.stringify(scoped)).not.toMatch(/acct_/);
    await root(`SELECT set_config('test.scope','all',false)`);
    expect((await as('authenticated', admin, 'SELECT workspace_id FROM public.admin_payout_account_status() ORDER BY 1')).length).toBe(2);
  });

  it('a payout destination exists only for a ready binding of a still-valid owner in the right environment', async () => {
    const dest = async (user: string, env: string) => (await as<{ d: string | null }>('service_role', null, 'SELECT public.payout_destination($1,$2) AS d', [user, env]))[0]!.d;
    expect(await dest(ownerA, 'sandbox')).toBeNull(); // not ready yet
    await root(`UPDATE provider_payout_accounts SET status='active', payouts_enabled=true`);
    expect(await dest(ownerA, 'sandbox')).toBe('acct_A');
    expect(await dest(ownerA, 'live')).toBeNull(); // wrong environment
    expect(await dest(staffA, 'sandbox')).toBeNull();
    expect(await dest(ownerB, 'sandbox')).toBe('acct_B'); // B never receives A's destination
    await root(`UPDATE workspace_members SET removed_at=now() WHERE user_id='${ownerA}' AND workspace_id='${wsA}'`);
    expect(await dest(ownerA, 'sandbox')).toBeNull(); // removed owner fails closed
    expect(await as('authenticated', ownerA, 'SELECT user_id FROM provider_payout_accounts')).toEqual([]);
    await expect(as('service_role', null, `SELECT public.network_claim_transfer('${id(31)}','sandbox','${admin}')`)).rejects.toThrow(/not ready/);
    await root(`UPDATE workspace_members SET removed_at=NULL WHERE user_id='${ownerA}' AND workspace_id='${wsA}'; UPDATE workspaces SET status='suspended' WHERE id='${wsA}'`);
    expect(await dest(ownerA, 'sandbox')).toBeNull(); // suspended business fails closed
    await root(`UPDATE workspaces SET status='active' WHERE id='${wsA}'`);
    expect(await dest(ownerA, 'sandbox')).toBe('acct_A');
  });

  it('one binding per business and environment; unknown environments are refused by the table itself', async () => {
    await expect(root(`INSERT INTO provider_payout_accounts(user_id,stripe_account_id,workspace_id,environment) VALUES('${staffA}','acct_dup','${wsA}','sandbox')`)).rejects.toThrow(/unique|duplicate/i);
    await expect(root(`INSERT INTO provider_payout_accounts(user_id,stripe_account_id,workspace_id,environment) VALUES('${staffA}','acct_env','${wsA}','staging')`)).rejects.toThrow(/environment_check/);
  });

  it('cash-out requests are refused and debit nothing until the launch flag is separately turned on', async () => {
    await root(`INSERT INTO provider_balances VALUES('${ownerA}',50000,now())`);
    await expect(as('authenticated', ownerA, 'SELECT public.fin_request_cashout(2500)')).rejects.toThrow(/not available yet/);
    await root(`INSERT INTO platform_launch_flags(key,enabled) VALUES('provider_cash_out',false)`);
    await expect(as('authenticated', ownerA, 'SELECT public.fin_request_cashout(2500)')).rejects.toThrow(/not available yet/);
    const state = await as('service_role', null, `SELECT (SELECT available_cents::int FROM provider_balances WHERE provider_user_id='${ownerA}') AS balance, (SELECT count(*)::int FROM provider_cashouts) AS cashouts, (SELECT count(*)::int FROM provider_balance_entries) AS entries`);
    expect(state[0]).toEqual({ balance: 50000, cashouts: 0, entries: 0 });
  });

  it('a connected-account payout event updates only the settlement transferred to that account in that environment', async () => {
    const sA = id(41), sAOtherDest = id(42), sALive = id(43), sB = id(44);
    await root(`INSERT INTO network_settlements(id,receiver_workspace_id,stripe_environment,transfer_status,transfer_created_at) VALUES
      ('${sA}','${wsA}','sandbox','created',now()-interval '1 day'),('${sAOtherDest}','${wsA}','sandbox','created',now()-interval '1 day'),
      ('${sALive}','${wsA}','live','created',now()-interval '1 day'),('${sB}','${wsB}','sandbox','created',now()-interval '1 day');
      INSERT INTO network_transfers VALUES('${sA}','acct_A','sandbox'),('${sAOtherDest}','acct_old','sandbox'),('${sALive}','acct_A','live'),('${sB}','acct_B','sandbox');`);
    await as('service_role', null, `SELECT public.network_record_payout('acct_A','po_1','paid',now())`);
    await as('service_role', null, `SELECT public.network_record_payout('acct_unknown','po_x','paid',now())`);
    const paid = await as('service_role', null, `SELECT id FROM network_settlements WHERE payout_status='paid' ORDER BY id`);
    expect(paid.map(r => r.id)).toEqual([sA]);
    await as('service_role', null, `SELECT public.network_record_payout('acct_B','po_2','failed',now())`);
    expect((await as('service_role', null, `SELECT id FROM network_settlements WHERE payout_status='failed'`)).map(r => r.id)).toEqual([sB]);
  });
});
