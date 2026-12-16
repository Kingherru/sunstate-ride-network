import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { readConnectionSharing, saveConnectionSharing, saveSharingDefaults } from '../src/lib/connection-sharing.server';

const db = new PGlite();
const W = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const C = (n: number) => `00000000-0000-4000-c000-${String(n).padStart(12, '0')}`;
const [a, b, c, d] = [1, 2, 3, 4].map(W).sort();
const [ua, ub, uc, ud] = [11, 12, 13, 14].map(U);
const pair = (x: string, y: string) => [x, y].sort();

function context(userId: string) {
  return { supabase: { rpc: async (name: string, args: any) => {
    try {
      await db.exec(`SELECT set_config('test.uid','${userId}',false)`);
      if (name === 'connection_sharing_view') return { data: (await db.query<{ v: any }>('SELECT connection_sharing_view($1) v', [args._ws])).rows[0]?.v, error: null };
      if (name === 'set_connection_sharing_defaults') { await db.query('SELECT set_connection_sharing_defaults($1,$2,$3)', [args._ws, args._email, args._phone]); return { data: null, error: null }; }
      if (name === 'set_connection_contact_sharing') { await db.query('SELECT set_connection_contact_sharing($1,$2,$3,$4)', [args._ws, args._connection, args._email, args._phone]); return { data: null, error: null }; }
      throw new Error(`Unexpected RPC ${name}`);
    } catch (error) { return { data: null, error }; }
  } } };
}
const connect = (id: string, x: string, y: string) => db.query(`INSERT INTO account_business_connections(id,workspace_a,workspace_b) VALUES($1,$2,$3) ON CONFLICT(workspace_a,workspace_b) DO UPDATE SET active=true`, [id, ...pair(x, y)]);
const seen = async (user: string, ws: string, connection: string) => (await readConnectionSharing(context(user), ws)).connections.find(x => x.connectionId === connection);

beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text);
    CREATE TABLE workspaces(id uuid PRIMARY KEY,display_name text,business_phone text);
    CREATE TABLE workspace_members(workspace_id uuid,user_id uuid,role text,removed_at timestamptz,created_at timestamptz DEFAULT now());
    CREATE TABLE provider_network_profiles(workspace_id uuid PRIMARY KEY,business_contact_email text,business_contact_phone text);
    CREATE TABLE account_relationship_preferences(workspace_id uuid PRIMARY KEY,preferred_provider_id uuid,source text NOT NULL DEFAULT 'settings',updated_by uuid,updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE account_business_connections(id uuid PRIMARY KEY,workspace_a uuid,workspace_b uuid,active boolean NOT NULL DEFAULT true,relationship_kind text DEFAULT 'business',UNIQUE(workspace_a,workspace_b));
    CREATE FUNCTION can_manage_account_connections(_ws uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=_ws AND m.user_id=auth.uid() AND m.role IN ('owner','admin') AND m.removed_at IS NULL)$$;
    INSERT INTO workspaces VALUES('${a}','A','555-000-0001'),('${b}','B','555-000-0002'),('${c}','C','555-000-0003'),('${d}','D',NULL);
    INSERT INTO auth.users VALUES('${ua}','a@synthetic.test'),('${ub}','b@synthetic.test'),('${uc}','c@synthetic.test'),('${ud}','d@synthetic.test');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('${a}','${ua}','owner'),('${b}','${ub}','owner'),('${c}','${uc}','owner'),('${d}','${ud}','owner');
    INSERT INTO provider_network_profiles VALUES('${a}','office-a@synthetic.test','555-111-0001');
    INSERT INTO account_business_connections(id,workspace_a,workspace_b) VALUES('${C(9)}','${pair(a, d)[0]}','${pair(a, d)[1]}');
  `);
  await db.exec(readFileSync('drizzle/migrations/0182_connection_contact_sharing.sql', 'utf8'));
});
afterAll(() => db.close());

it('starts off/off: a new connection shares nothing in either direction', async () => {
  expect(await readConnectionSharing(context(ua), a)).toMatchObject({ defaultEmail: false, defaultPhone: false });
  await connect(C(1), a, b);
  expect(await seen(ub, b, C(1))).toMatchObject({ theirEmail: null, theirPhone: null, shareEmail: false, sharePhone: false });
  expect(await seen(ua, a, C(1))).toMatchObject({ theirEmail: null, theirPhone: null });
});

it('applies each default switch alone only to connections accepted afterwards', async () => {
  await saveSharingDefaults(context(ua), a, true, false);
  // the connection that existed before the migration and the one accepted before the change stay off
  expect(await seen(ud, d, C(9))).toMatchObject({ theirEmail: null, theirPhone: null });
  expect(await seen(ub, b, C(1))).toMatchObject({ theirEmail: null, theirPhone: null });
  await connect(C(2), a, c);
  expect(await seen(uc, c, C(2))).toMatchObject({ theirEmail: 'office-a@synthetic.test', theirPhone: null });
  expect(await seen(ua, a, C(2))).toMatchObject({ shareEmail: true, sharePhone: false, theirEmail: null, theirPhone: null }); // C's own defaults are still off
  await saveSharingDefaults(context(uc), c, false, true);
  await db.query('UPDATE account_business_connections SET active=false WHERE id=$1', [C(2)]);
  expect(await seen(uc, c, C(2))).toBeUndefined(); // ended connections disclose nothing
  await connect(C(2), a, c); // re-accepted: both sides take their current defaults
  expect(await seen(ua, a, C(2))).toMatchObject({ theirEmail: null, theirPhone: '555-000-0003' });
  expect(await readConnectionSharing(context(ua), a)).toMatchObject({ defaultEmail: true, defaultPhone: false }); // persisted on reload
});

it('keeps an individual override when defaults change or the connection is re-accepted', async () => {
  await saveConnectionSharing(context(ub), b, C(1), false, true);
  expect(await seen(ua, a, C(1))).toMatchObject({ theirEmail: null, theirPhone: '555-000-0002' });
  await saveSharingDefaults(context(ub), b, true, false);
  expect(await seen(ua, a, C(1))).toMatchObject({ theirEmail: null, theirPhone: '555-000-0002' });
  await db.query('UPDATE account_business_connections SET active=false WHERE id=$1', [C(1)]);
  await connect(C(1), a, b);
  expect(await seen(ub, b, C(1))).toMatchObject({ shareEmail: false, sharePhone: true });
  await saveConnectionSharing(context(ub), b, C(1), true, false);
  expect(await seen(ua, a, C(1))).toMatchObject({ theirEmail: 'b@synthetic.test', theirPhone: null }); // falls back to the owner's sign-in email
});

it('refuses unrelated accounts, other people’s workspaces and connections they are not part of', async () => {
  await expect(readConnectionSharing(context(ud), a)).rejects.toThrow('unavailable');
  await expect(saveSharingDefaults(context(ud), a, true, true)).rejects.toThrow();
  await expect(saveConnectionSharing(context(ud), d, C(1), true, true)).rejects.toThrow(); // D is not in A–B
  const dView = await readConnectionSharing(context(ud), d);
  expect(dView.connections.map(x => x.connectionId)).toEqual([C(9)]);
  expect(JSON.stringify(dView)).not.toContain('b@synthetic.test');
  expect((await db.query("SELECT has_function_privilege('anon','connection_sharing_view(uuid)','execute') ok")).rows[0]).toMatchObject({ ok: false });
});
