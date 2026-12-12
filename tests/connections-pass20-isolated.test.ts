import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { adminConnections, adminConnectionChange, adminConnectionSearch } from '../src/lib/admin-connections.server';

const db = new PGlite();
const W = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const I = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const [provider, customer, target, unrelated, contractor] = [1, 2, 3, 4, 5].map(W);
const [admin, driver, owner, targetOwner, stranger] = [11, 12, 13, 14, 15].map(U);

beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;CREATE SCHEMA extensions;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE FUNCTION extensions.gen_random_bytes(n integer) RETURNS bytea LANGUAGE sql AS $$SELECT decode(repeat('ab',n),'hex')$$;
    CREATE FUNCTION extensions.digest(b bytea,kind text) RETURNS bytea LANGUAGE sql AS $$SELECT b$$;
    CREATE TABLE workspaces(id uuid PRIMARY KEY,display_name text,legal_business_name text,mfn_id text,account_type text,status text,is_test_account boolean DEFAULT false,provider_subtype text DEFAULT 'nemt_business');
    CREATE TABLE workspace_members(workspace_id uuid,user_id uuid,role text,is_contractor boolean DEFAULT false,removed_at timestamptz,created_at timestamptz DEFAULT now());
    CREATE TABLE user_profiles(user_id uuid PRIMARY KEY,mfn_id text,status text DEFAULT 'active',is_test_account boolean DEFAULT false,deleted_at timestamptz);
    CREATE TABLE subscriptions(workspace_id uuid,membership_paid_cents integer);
    CREATE TABLE drivers(id uuid PRIMARY KEY,user_id uuid,employment_type text,first_name text DEFAULT 'Test',last_name text DEFAULT 'Driver');
    CREATE TABLE driver_account_links(id uuid PRIMARY KEY,driver_id uuid,workspace_id uuid,user_id uuid,status text,invited_at timestamptz DEFAULT now());
    CREATE FUNCTION driver_verified_identity_matches(d drivers) RETURNS boolean LANGUAGE sql AS $$SELECT d.user_id=auth.uid()$$;
    CREATE TABLE account_connection_invitations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mfn_id text DEFAULT 'MFN-I-TEST',inviter_workspace_id uuid,recipient_workspace_id uuid,recipient_email text,intended_type text,intended_account_type text,status text DEFAULT 'pending',token_hash text,expires_at timestamptz,created_by uuid,person_mfn_id text,workspace_mfn_id text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),generation integer DEFAULT 1,delivery_status text DEFAULT 'not_sent',relationship_kind text DEFAULT 'business');
    CREATE TABLE account_business_connections(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_a uuid,workspace_b uuid,invitation_id uuid,active boolean DEFAULT true,accepted_by uuid,person_mfn_id text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),relationship_kind text DEFAULT 'business',UNIQUE(workspace_a,workspace_b));
    CREATE TABLE account_relationship_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid,record_id uuid,action text,actor_id uuid,person_mfn_id text,workspace_mfn_id text,created_at timestamptz DEFAULT now(),details jsonb DEFAULT '{}');
    CREATE FUNCTION admin_can(_section text,_level text) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.admin',true)='true'$$;
    CREATE FUNCTION admin_can_account(_workspace_id uuid) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.scope',true)=_workspace_id::text$$;
    CREATE FUNCTION network_workspace_access(_ws uuid,_manage boolean) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
    CREATE FUNCTION can_manage_account_connections(_ws uuid) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.manage',true)=_ws::text$$;
    CREATE FUNCTION provider_verification_evidence_internal(_workspace uuid) RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('ok',EXISTS(SELECT 1 FROM subscriptions s WHERE s.workspace_id=_workspace AND s.membership_paid_cents >= 1500))$$;
    CREATE FUNCTION provider_verification_badges(_workspaces uuid[]) RETURNS jsonb LANGUAGE sql AS $$SELECT coalesce(jsonb_agg(w.id),'[]'::jsonb) FROM workspaces w WHERE w.id=ANY(_workspaces) AND public.network_workspace_access(w.id,false)$$;
    CREATE FUNCTION list_network_providers() RETURNS TABLE(workspace_id uuid,business_name text,mfn_id text,cities text[]) LANGUAGE sql AS $$SELECT id,display_name,mfn_id,ARRAY['Orlando'] FROM workspaces WHERE account_type='provider' AND status='active' AND NOT is_test_account$$;
    CREATE FUNCTION search_business_identities(_audience text,_query text) RETURNS TABLE(workspace_id uuid) LANGUAGE sql AS $$SELECT id FROM workspaces WHERE status='active' AND NOT is_test_account$$;
    INSERT INTO workspaces(id,display_name,mfn_id,account_type,status,provider_subtype) VALUES
      ('${provider}','Provider One','MFN-A-1','provider','active','nemt_business'),
      ('${customer}','Customer Two','MFN-A-2','facility','active','nemt_business'),
      ('${target}','Target Three','MFN-A-3','provider','active','nemt_business'),
      ('${unrelated}','Unrelated Four','MFN-A-4','provider','active','nemt_business'),
      ('${contractor}','Contractor Five','MFN-A-5','provider','active','independent_contractor');
    INSERT INTO user_profiles(user_id,mfn_id) VALUES('${admin}','MFN-P-ADMIN'),('${driver}','MFN-P-DRIVER'),('${owner}','MFN-P-OWNER'),('${targetOwner}','MFN-P-TARGET'),('${stranger}','MFN-P-STRANGER');
    INSERT INTO auth.users VALUES('${admin}','admin@example.test',now()),('${driver}','driver@example.test',now()),('${owner}','owner@example.test',now()),('${targetOwner}','target@example.test',now()),('${stranger}','stranger@example.test',now());
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('${customer}','${owner}','owner'),('${target}','${targetOwner}','owner'),('${contractor}','${driver}','owner');
    INSERT INTO drivers VALUES('${W(21)}','${driver}','employee_w2'),('${W(22)}','${driver}','independent_contractor');
    INSERT INTO driver_account_links VALUES('${W(31)}','${W(21)}','${provider}','${driver}','connected'),('${W(32)}','${W(22)}','${target}','${driver}','connected');
    INSERT INTO account_connection_invitations(id,inviter_workspace_id,recipient_workspace_id,recipient_email,intended_type,intended_account_type,status,token_hash,expires_at,created_by,person_mfn_id,workspace_mfn_id)
      VALUES('${I(1)}','${provider}','${customer}','owner@example.test','facility','facility','pending',repeat('1',64),now()+interval '7 days','${owner}','MFN-P-OWNER','MFN-A-1');
    SELECT set_config('test.uid','${admin}',false);SELECT set_config('test.admin','true',false);SELECT set_config('test.scope','${customer}',false);
  `);
  await db.exec(readFileSync('docs/unapplied-migrations/20261212_connections_pass20_v1.sql', 'utf8'));
});
afterAll(() => db.close());

const context: any = { supabase: { rpc: async (name: string, a: any) => {
  try {
    if (name === 'admin_can') return { data: (await db.query<boolean>('SELECT admin_can($1,$2) value', [a._section, a._level])).rows[0]?.value, error: null };
    if (name === 'admin_can_account') return { data: (await db.query<boolean>('SELECT admin_can_account($1) value', [a._workspace_id])).rows[0]?.value, error: null };
    if (name === 'admin_account_connections') return { data: (await db.query('SELECT admin_account_connections($1) value', [a._ws])).rows[0]?.value, error: null };
    if (name === 'admin_search_connection_businesses') return { data: (await db.query('SELECT * FROM admin_search_connection_businesses($1,$2,$3)', [a._ws, a._mode, a._value])).rows, error: null };
    if (name === 'admin_connection_action') return { data: (await db.query('SELECT admin_connection_action($1,$2,$3,$4,$5) value', [a._ws, a._action, a._id, a._target, a._confirmed])).rows[0]?.value, error: null };
    throw new Error(`Unexpected RPC ${name}`);
  } catch (error) { return { data: null, error }; }
} } };

it('uses only the configured $20 and approved grandfathered $15 Base evidence, never $10 or an open-ended amount', async () => {
  const definition = (await db.query<{ def: string }>("SELECT pg_get_functiondef('provider_verification_evidence_internal(uuid)'::regprocedure) def")).rows[0]?.def ?? '';
  expect(definition).toContain('s.membership_paid_cents IN (1500,2000)'); expect(definition).not.toContain('membership_paid_cents >= 1500'); expect(definition).not.toContain('membership_paid_cents=1000');
  await db.exec(`INSERT INTO subscriptions VALUES('${provider}',1600)`);
  expect((await db.query<{ ok: boolean }>('SELECT provider_verification_evidence_internal($1)->>\'ok\' ok', [provider])).rows[0]?.ok).toBe('false');
  for (const cents of [1000, 1500, 2000]) { await db.exec(`UPDATE subscriptions SET membership_paid_cents=${cents}`); expect((await db.query<{ ok: boolean }>('SELECT provider_verification_evidence_internal($1)->>\'ok\' ok', [provider])).rows[0]?.ok).toBe(String(cents !== 1000)); }
});

it('gives W-2 an automatic active employer connection and gates each W-9 provider on its accepted contractor connection', async () => {
  await db.exec(`SELECT set_config('test.uid','${driver}',false)`);
  const before = (await db.query<any>('SELECT * FROM my_driver_connections() ORDER BY provider_workspace_id')).rows;
  expect(before).toHaveLength(2); expect(before.find(r => r.provider_workspace_id === provider)).toMatchObject({ status: 'active', basis: 'W-2 verified employer link' }); expect(before.find(r => r.provider_workspace_id === target)).toMatchObject({ status: 'connection_required', contractor_workspace_id: null });
  await db.exec(`INSERT INTO account_connection_invitations(id,inviter_workspace_id,recipient_workspace_id,recipient_email,intended_type,status,token_hash,expires_at,created_by,person_mfn_id,workspace_mfn_id,relationship_kind) VALUES('${I(2)}','${target}','${contractor}','','provider','accepted',repeat('2',64),now()+interval '7 days','${driver}','MFN-P-DRIVER','MFN-A-3','contractor');
    INSERT INTO account_business_connections(workspace_a,workspace_b,invitation_id,active,accepted_by,person_mfn_id,relationship_kind) VALUES(least('${target}'::uuid,'${contractor}'::uuid),greatest('${target}'::uuid,'${contractor}'::uuid),'${I(2)}',true,'${driver}','MFN-P-DRIVER','contractor')`);
  const after = (await db.query<any>('SELECT * FROM my_driver_connections() WHERE provider_workspace_id=$1', [target])).rows[0];
  expect(after).toMatchObject({ status: 'active', contractor_workspace_id: contractor });
  await db.exec(`SELECT set_config('test.uid','${stranger}',false)`); expect((await db.query('SELECT * FROM my_driver_connections()')).rows).toHaveLength(0);
});

it('returns only the verified driver’s pending connection invitations with the provider identity needed for earned tiers', async () => {
  await db.exec(`SELECT set_config('test.uid','${driver}',false);INSERT INTO drivers VALUES('${W(23)}','${driver}','independent_contractor');INSERT INTO driver_account_links VALUES('${W(33)}','${W(23)}','${unrelated}','${driver}','pending')`);
  const rows = (await db.query<any>('SELECT * FROM my_driver_connection_invitations()')).rows;
  expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ provider_workspace_id: unrelated, employment_type: 'independent_contractor', driver_name: 'Test Driver' });
  await db.exec(`SELECT set_config('test.uid','${stranger}',false)`);
  expect((await db.query('SELECT * FROM my_driver_connection_invitations()')).rows).toHaveLength(0);
});

it('serves the actual Admin helper with safe fields and name-only public directory results', async () => {
  await db.exec(`SELECT set_config('test.uid','${admin}',false);SELECT set_config('test.admin','true',false);SELECT set_config('test.scope','${customer}',false)`);
  const data = await adminConnections(context, customer);
  expect(data.incoming).toHaveLength(1); expect(JSON.stringify(data)).not.toContain('recipient_email'); expect(JSON.stringify(data)).not.toContain('token_hash');
  expect((await adminConnectionSearch(context, customer, 'name', 'Target')).map((r: any) => r.workspace_id)).toEqual([target]);
  expect(await adminConnectionSearch(context, customer, 'name', 'target@example.test')).toEqual([]);
});

let requested = '';
it('runs Admin request twice, accepts, disconnects and audits as Admin without business impersonation', async () => {
  const firstId = (await db.query<{ value: string }>('SELECT admin_connection_action($1,$2,$3,$4,$5) value', [customer, 'request', null, target, true])).rows[0]?.value;
  const second = await adminConnectionChange(context, { workspaceId: customer, action: 'request', targetId: target, confirmed: true });
  requested = firstId ?? ''; expect(second.id).toBe(requested);
  expect((await db.query("SELECT * FROM account_connection_invitations WHERE inviter_workspace_id=$1 AND recipient_workspace_id=$2 AND relationship_kind='business'", [customer, target])).rows).toHaveLength(1);
  await adminConnectionChange(context, { workspaceId: customer, action: 'accept', invitationId: I(1), confirmed: true });
  const connection = (await db.query<any>("SELECT * FROM account_business_connections WHERE relationship_kind='business' AND active AND workspace_a=least($1::uuid,$2::uuid) AND workspace_b=greatest($1::uuid,$2::uuid)", [customer, provider])).rows[0];
  expect(connection.accepted_by).toBe(admin);
  await adminConnectionChange(context, { workspaceId: customer, action: 'disconnect', invitationId: connection.id, confirmed: true });
  expect((await db.query<any>('SELECT active FROM account_business_connections WHERE id=$1', [connection.id])).rows[0]?.active).toBe(false);
  const events = (await db.query<any>("SELECT action,actor_id FROM account_relationship_events WHERE action LIKE 'admin_connection_%' ORDER BY created_at")).rows;
  expect(events.map(e => e.action)).toEqual(['admin_connection_request', 'admin_connection_accept', 'admin_connection_disconnect']); expect(events.every(e => e.actor_id === admin)).toBe(true);
});

it('denies unscoped, read-only and wrong-account server actions without changing relationships', async () => {
  const before = (await db.query('SELECT count(*)::int n FROM account_business_connections')).rows[0];
  await db.exec(`SELECT set_config('test.admin','false',false)`);
  await expect(adminConnectionChange(context, { workspaceId: customer, action: 'cancel', invitationId: requested, confirmed: true })).rejects.toThrow('permission');
  await db.exec(`SELECT set_config('test.admin','true',false);SELECT set_config('test.scope','${target}',false)`);
  await expect(adminConnectionChange(context, { workspaceId: target, action: 'accept', invitationId: I(1), confirmed: true })).rejects.toThrow('Connection update unavailable');
  await expect(adminConnections(context, unrelated)).rejects.toThrow('permission');
  expect((await db.query('SELECT count(*)::int n FROM account_business_connections')).rows[0]).toEqual(before);
});

it('allows an accepted connection and verified driver to read tier visibility, but not an unrelated account', async () => {
  await db.exec(`UPDATE account_business_connections SET active=true WHERE relationship_kind='business';SELECT set_config('test.uid','${admin}',false);SELECT set_config('test.manage','${customer}',false)`);
  expect((await db.query<boolean>('SELECT provider_tier_visible($1) value', [provider])).rows[0]?.value).toBe(true);
  await db.exec(`SELECT set_config('test.uid','${driver}',false);SELECT set_config('test.manage','',false)`);
  expect((await db.query<boolean>('SELECT provider_tier_visible($1) value', [provider])).rows[0]?.value).toBe(true);
  await db.exec(`SELECT set_config('test.uid','${stranger}',false)`);
  expect((await db.query<boolean>('SELECT provider_tier_visible($1) value', [unrelated])).rows[0]?.value).toBe(false);
});
