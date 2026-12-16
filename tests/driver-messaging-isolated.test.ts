import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { driverInbox, driverThread, openDriver, sendDriver, markDriverRead } from '../src/lib/driver-messaging.server';

const db = new PGlite();
const W = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const U = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
const D = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
const L = (n: number) => `00000000-0000-4000-b000-${String(n).padStart(12, '0')}`;
const C = (n: number) => `00000000-0000-4000-c000-${String(n).padStart(12, '0')}`;
const [provider, otherProvider, contractor] = [1, 2, 3].map(W);
const [providerUser, otherUser, driverUser, stranger] = [11, 12, 13, 14].map(U);
const [w2Driver, w9Driver] = [21, 22].map(D);
const [w2Link, w9Link] = [31, 32].map(L);
const clientId = '00000000-0000-4000-d000-000000000001';

function context(userId: string) {
  return { supabase: { rpc: async (name: string, args: any) => {
    try {
      await db.exec(`SELECT set_config('test.uid','${userId}',false)`);
      if (name === 'driver_messaging_inbox') return { data: (await db.query('SELECT * FROM driver_messaging_inbox($1)', [args._ws])).rows, error: null };
      if (name === 'open_driver_conversation') return { data: (await db.query<{ id: string }>('SELECT open_driver_conversation($1,$2) id', [args._ws, args._driver])).rows[0]?.id, error: null };
      if (name === 'driver_conversation_messages') return { data: (await db.query('SELECT * FROM driver_conversation_messages($1)', [args._conversation])).rows, error: null };
      if (name === 'send_driver_message') return { data: (await db.query<{ id: string }>('SELECT send_driver_message($1,$2,$3,$4) id', [args._conversation, args._body, args._client_id, args._sender_side])).rows[0]?.id, error: null };
      if (name === 'mark_driver_conversation_read') { await db.query('SELECT mark_driver_conversation_read($1)', [args._conversation]); return { data: null, error: null }; }
      throw new Error(`Unexpected RPC ${name}`);
    } catch (error) { return { data: null, error }; }
  } } };
}

beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE TABLE workspaces(id uuid PRIMARY KEY,display_name text,legal_business_name text,account_type text,status text,is_test_account boolean DEFAULT false,provider_subtype text DEFAULT 'nemt_business');
    CREATE TABLE workspace_members(workspace_id uuid,user_id uuid,role text,is_contractor boolean DEFAULT false,removed_at timestamptz,can_message_for_workspace boolean DEFAULT false);
    CREATE TABLE user_profiles(user_id uuid PRIMARY KEY,display_name text,status text DEFAULT 'active',is_test_account boolean DEFAULT false,deleted_at timestamptz);
    CREATE TABLE drivers(id uuid PRIMARY KEY,first_name text,last_name text,employment_type text,status text DEFAULT 'active');
    CREATE TABLE driver_account_links(id uuid PRIMARY KEY,driver_id uuid,workspace_id uuid,user_id uuid,status text);
    CREATE TABLE account_business_connections(id uuid PRIMARY KEY,workspace_a uuid,workspace_b uuid,active boolean DEFAULT true,relationship_kind text DEFAULT 'business',created_at timestamptz DEFAULT now());
    CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,title text,body text,link text,communication jsonb);
    CREATE UNIQUE INDEX notification_communication_dedupe ON public.notifications((communication->>'dedupeKey')) WHERE communication IS NOT NULL;
    CREATE FUNCTION can_access_workspace_messages(ws uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM workspace_members m JOIN workspaces w ON w.id=m.workspace_id WHERE m.workspace_id=ws AND m.user_id=auth.uid() AND m.removed_at IS NULL AND w.status='active' AND(m.role IN('owner','admin') OR m.can_message_for_workspace))$$;
    INSERT INTO workspaces VALUES('${provider}','Provider One','Provider One','provider','active',false,'nemt_business'),('${otherProvider}','Other Provider','Other Provider','provider','active',false,'nemt_business'),('${contractor}','Contractor Three','Contractor Three','provider','active',false,'independent_contractor');
    INSERT INTO user_profiles(user_id,display_name) VALUES('${providerUser}','Provider User'),('${otherUser}','Other User'),('${driverUser}','Driver User'),('${stranger}','Stranger');
    INSERT INTO workspace_members(workspace_id,user_id,role) VALUES('${provider}','${providerUser}','owner'),('${otherProvider}','${otherUser}','owner'),('${contractor}','${driverUser}','owner');
    INSERT INTO drivers VALUES('${w2Driver}','W2','Driver','employee_w2','active'),('${w9Driver}','W9','Driver','independent_contractor','active');
    INSERT INTO driver_account_links VALUES('${w2Link}','${w2Driver}','${provider}','${driverUser}','connected'),('${w9Link}','${w9Driver}','${provider}','${driverUser}','connected');
    CREATE FUNCTION accepted_connection_notices() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW;END$$;
    CREATE TRIGGER accepted_connection_notices AFTER INSERT OR UPDATE OF active ON account_business_connections FOR EACH ROW EXECUTE FUNCTION accepted_connection_notices();
  `);
  await db.exec(readFileSync('drizzle/migrations/0181_driver_provider_messaging.sql', 'utf8'));
  // New-connection notices are still staged, not applied: only their own tests below use this part.
  const staged = readFileSync('docs/unapplied-migrations/20261212_connections_pass20_messaging_v2.sql', 'utf8');
  await db.exec(staged.slice(staged.indexOf('CREATE FUNCTION public.notify_driver_connection')));
});
afterAll(() => db.close());

it('auto-lists active W2 recipients, opens twice, dedupes retry and persists send/read for both participants', async () => {
  const providerRows = await driverInbox(context(providerUser), provider), driverRows = await driverInbox(context(driverUser), null);
  expect(providerRows.find(r => r.driver_id === w2Driver)).toMatchObject({ category: 'employees_w2', can_send: true, conversation_id: null });
  expect(driverRows.find(r => r.driver_id === w2Driver)).toMatchObject({ category: 'providers', can_send: true, conversation_id: null });
  const first = await openDriver(context(driverUser), provider, w2Driver), second = await openDriver(context(providerUser), provider, w2Driver);
  expect(second.conversationId).toBe(first.conversationId);
  expect((await db.query('SELECT count(*)::int n FROM driver_conversations')).rows[0]?.n).toBe(1);
  const sent = await sendDriver(context(driverUser), first.conversationId, 'Synthetic hello', clientId);
  expect((await sendDriver(context(driverUser), first.conversationId, 'Synthetic hello', clientId)).id).toBe(sent.id);
  expect((await db.query('SELECT count(*)::int n FROM driver_messages')).rows[0]?.n).toBe(1);
  expect((await driverThread(context(providerUser), provider, first.conversationId)).messages[0]).toMatchObject({ body: 'Synthetic hello' });
  expect((await driverInbox(context(providerUser), provider)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(1);
  // unread rises for the recipient only, and another provider or stranger sees nothing of it
  expect((await driverInbox(context(driverUser), null)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(0);
  expect((await driverInbox(context(otherUser), otherProvider)).some(r => r.driver_id === w2Driver)).toBe(false);
  await expect(driverInbox(context(stranger), provider)).rejects.toThrow('unavailable');
  await expect(markDriverRead(context(stranger), first.conversationId)).rejects.toThrow();
  await markDriverRead(context(providerUser), first.conversationId);
  expect((await driverInbox(context(providerUser), provider)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(0);
  // a reply raises the driver's unread, and the driver's own read clears only the driver's count, persisting across reloads
  await sendDriver(context(providerUser), first.conversationId, 'Synthetic reply', '00000000-0000-4000-d000-00000000000a', provider);
  expect((await driverInbox(context(driverUser), null)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(1);
  expect((await driverInbox(context(providerUser), provider)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(0);
  await markDriverRead(context(driverUser), first.conversationId);
  expect((await driverInbox(context(driverUser), null)).find(r => r.conversation_id === first.conversationId)?.unread_count).toBe(0);
  expect((await driverThread(context(driverUser), null, first.conversationId)).messages.map((m: any) => m.body)).toEqual(['Synthetic hello', 'Synthetic reply']);
});

it('creates exactly one New connection notice per recipient, separate from chat unread counts', async () => {
  await db.query('SELECT notify_driver_connection($1)', [w2Link]); await db.query('SELECT notify_driver_connection($1)', [w2Link]);
  const rows = (await db.query(`SELECT user_id FROM notifications WHERE type='driver_connection' AND communication->>'dedupeKey' LIKE 'driver-connection:${w2Link}:%'`)).rows;
  expect(rows).toHaveLength(2); expect(new Set(rows.map(r => r.user_id))).toEqual(new Set([providerUser, driverUser]));
  expect((await db.query("SELECT count(*)::int n FROM notifications WHERE type='driver_connection'")).rows[0]?.n).toBe(2);
});

it('deduplicates business New connection notices and deep-links them to the same connection chat', async () => {
  await db.query('INSERT INTO account_business_connections VALUES($1,$2,$3,true,\'business\')', [C(2), provider, otherProvider]);
  await db.query('UPDATE account_business_connections SET active=false WHERE id=$1', [C(2)]);
  await db.query('UPDATE account_business_connections SET active=true WHERE id=$1', [C(2)]);
  const rows = (await db.query<any>("SELECT user_id,link,communication FROM notifications WHERE type='accepted_connection' AND communication->>'connectionId'=$1", [C(2)])).rows;
  expect(rows).toHaveLength(2); expect(new Set(rows.map(r => r.user_id))).toEqual(new Set([providerUser, otherUser]));
  expect(rows.every(r => r.link === `/portal/messaging?to=${provider}` || r.link === `/portal/messaging?to=${otherProvider}`)).toBe(true);
});

it('blocks W9 until its contractor relationship is accepted, then allows it and blocks both senders after it ends', async () => {
  expect((await driverInbox(context(driverUser), null)).some(r => r.driver_id === w9Driver)).toBe(false);
  await expect(openDriver(context(driverUser), provider, w9Driver)).rejects.toThrow('active authorized');
  await db.query('INSERT INTO account_business_connections VALUES($1,$2,$3,true,\'contractor\')', [C(1), provider, contractor]);
  const opened = await openDriver(context(driverUser), provider, w9Driver);
  expect((await driverInbox(context(providerUser), provider)).find(r => r.driver_id === w9Driver)).toMatchObject({ category: 'contractors', can_send: true });
  await sendDriver(context(providerUser), opened.conversationId, 'Provider to W9', '00000000-0000-4000-d000-000000000002', provider);
  await db.query('UPDATE account_business_connections SET active=false WHERE id=$1', [C(1)]);
  await expect(sendDriver(context(providerUser), opened.conversationId, 'Stale provider send', '00000000-0000-4000-d000-000000000003', provider)).rejects.toThrow('ended');
  await expect(sendDriver(context(driverUser), opened.conversationId, 'Stale driver send', '00000000-0000-4000-d000-000000000004')).rejects.toThrow('ended');
  expect((await driverThread(context(driverUser), null, opened.conversationId)).messages).toHaveLength(1);
  expect((await driverInbox(context(driverUser), null)).find(r => r.driver_id === w9Driver)).toMatchObject({ can_send: false });
});

it('keeps W2 history readable after employment revocation but rejects both senders and unrelated users', async () => {
  await db.exec(`SELECT set_config('test.uid','${providerUser}',false)`);
  const id = (await db.query<{ conversation_id: string }>('SELECT conversation_id FROM driver_messaging_inbox($1) WHERE driver_id=$2', [provider, w2Driver])).rows[0]?.conversation_id!;
  await db.query("UPDATE driver_account_links SET status='revoked' WHERE id=$1", [w2Link]);
  await expect(sendDriver(context(driverUser), id, 'After revocation', '00000000-0000-4000-d000-000000000005')).rejects.toThrow('ended');
  await expect(sendDriver(context(providerUser), id, 'After revocation', '00000000-0000-4000-d000-000000000006', provider)).rejects.toThrow('ended');
  expect((await driverThread(context(driverUser), null, id)).messages).toHaveLength(2);
  expect((await driverThread(context(providerUser), provider, id)).messages).toHaveLength(2);
  expect((await driverThread(context(stranger), null, id)).ok).toBe(false);
  await expect(driverInbox(context(otherUser), provider)).rejects.toThrow('unavailable');
  await expect(sendDriver(context(otherUser), id, 'Cross provider', '00000000-0000-4000-d000-000000000007')).rejects.toThrow('Could not send');
});
