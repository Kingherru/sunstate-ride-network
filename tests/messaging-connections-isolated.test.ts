import { PGlite } from '@electric-sql/pglite';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { findRecipients, startConnected, sendInConversation } from '../src/lib/messaging-connections.server';
// Real Postgres (PGlite) with the production find_or_create_workspace_conversation body and a thin query adapter.
const db = new PGlite();
const W = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [me, conn, pending, revoked, unrelated, inactive] = [1, 2, 3, 4, 5, 6].map(W);
const U = (n: number) => `00000000-0000-4000-8000-0000000001${n}0`.slice(0, 36);
beforeAll(async () => {
  await db.exec(`CREATE TABLE workspaces(id uuid PRIMARY KEY,display_name text,legal_business_name text,business_phone text,dispatch_phone text,mfn_id text,status text);
  CREATE TABLE workspace_members(workspace_id uuid,user_id uuid,role text,removed_at timestamptz);
  CREATE TABLE user_profiles(user_id uuid,display_name text,first_name text,last_name text,phone text);
  CREATE TABLE account_business_connections(workspace_a uuid,workspace_b uuid,active boolean);
  CREATE TABLE workspace_conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_a_id uuid,workspace_b_id uuid,created_by_user_id uuid,creation_source text CHECK(creation_source IN ('network_profile','admin')),archived_at timestamptz);
  CREATE TABLE workspace_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),conversation_id uuid,sender_workspace_id uuid,recipient_workspace_id uuid,sent_by_user_id uuid,body text);
  create function find_or_create_workspace_conversation(_sender_ws uuid, _target_ws uuid, _created_by uuid, _source text) returns uuid language plpgsql as $$
  declare v_a uuid; v_b uuid; v_id uuid; begin
  if _sender_ws = _target_ws then raise exception 'A workspace cannot message itself'; end if;
  v_a := least(_sender_ws, _target_ws); v_b := greatest(_sender_ws, _target_ws);
  select id into v_id from workspace_conversations where workspace_a_id = v_a and workspace_b_id = v_b and archived_at is null;
  if v_id is not null then return v_id; end if;
  insert into workspace_conversations (workspace_a_id, workspace_b_id, created_by_user_id, creation_source) values (v_a, v_b, _created_by, _source) returning id into v_id;
  return v_id; end; $$;
  INSERT INTO workspaces VALUES('${me}','Me Rides',null,null,null,'MFN-A-1','active'),('${conn}','Sunrise Care','Sunrise Care LLC','(407) 555-0101',null,'MFN-A-2','active'),('${pending}','Pending Co',null,null,null,null,'active'),('${revoked}','Revoked Co',null,null,null,null,'active'),('${unrelated}','Unrelated Co',null,null,null,null,'active'),('${inactive}','Sleepy Co',null,null,null,null,'suspended');
  INSERT INTO workspace_members VALUES('${conn}','${U(2)}','owner',null),('${revoked}','${U(4)}','owner',null),('${unrelated}','${U(5)}','owner',null);
  INSERT INTO user_profiles VALUES('${U(2)}','Dana Cole','Dana','Cole',null),('${U(5)}','Una Other','Una','Other',null);
  INSERT INTO account_business_connections VALUES('${me}','${conn}',true),('${revoked}','${me}',false),('${me}','${inactive}',true);`);
});
afterAll(() => db.close());
function from(table: string) {
  const f: string[] = []; const p: any[] = []; let op = 'select', row: any = null;
  const add = (sql: string, v: any[]) => { let s = sql; for (const x of v) { p.push(x); s = s.replace('?', `$${p.length}`); } f.push(s); };
  const run = async (single = false) => {
    if (op === 'insert') { const k = Object.keys(row); await db.query(`INSERT INTO ${table}(${k}) VALUES(${k.map((_, i) => `$${i + 1}`)})`, Object.values(row)); return { error: null }; }
    const r = await db.query(`SELECT * FROM ${table}${f.length ? ' WHERE ' + f.join(' AND ') : ''}`, p);
    return { data: single ? r.rows[0] ?? null : r.rows, error: null };
  };
  const q: any = {
    select: () => q, eq: (k: string, v: any) => (add(`${k}=?`, [v]), q), in: (k: string, v: any[]) => (add(`${k}::text = ANY(?)`, [v]), q), is: (k: string) => (f.push(`${k} IS NULL`), q),
    or: (s: string) => { const parts = s.split(',').map(x => x.split('.eq.')); for (const [, v] of parts) p.push(v); f.push('(' + parts.map(([k], i) => `${k}=$${p.length - parts.length + i + 1}`).join(' OR ') + ')'); return q; },
    insert: (r: any) => { op = 'insert'; row = r; return run(); }, maybeSingle: () => run(true), then: (res: any, rej: any) => run().then(res, rej),
  };
  return q;
}
const admin = {
  from, auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: id === U(2) ? 'dana@sunrise.test' : id === U(5) ? 'una@other.test' : null } } }) } },
  rpc: async (_: string, a: any) => { try { const r = await db.query<any>('SELECT find_or_create_workspace_conversation($1,$2,$3,$4) id', [a._sender_ws, a._target_ws, a._created_by, a._source]); return { data: r.rows[0].id, error: null }; } catch (e) { return { data: null, error: e }; } },
};
it('finds the active connection by person name, business name, exact email and normalized phone', async () => {
  for (const q of ['dana', 'sunrise care llc', 'DANA@sunrise.test', '+1 407 555 0101']) expect((await findRecipients(admin, me, q)).map(r => r.workspaceId)).toEqual([conn]);
});
it('pending, revoked, unrelated and inactive accounts are never returned', async () => {
  for (const q of ['pending', 'revoked', 'una', 'una@other.test', 'sleepy']) expect(await findRecipients(admin, me, q)).toEqual([]);
});
let convo = '';
it('starting twice reuses one thread, and send persists across reload', async () => {
  convo = (await startConnected(admin, me, conn, U(1))).conversationId;
  expect((await startConnected(admin, me, conn, U(1))).conversationId).toBe(convo);
  expect((await db.query('SELECT 1 FROM workspace_conversations')).rows).toHaveLength(1);
  await sendInConversation(admin, me, convo, U(1), 'Synthetic hello');
  const rows = (await db.query<any>('SELECT recipient_workspace_id, body FROM workspace_messages WHERE conversation_id=$1', [convo])).rows;
  expect(rows).toEqual([{ recipient_workspace_id: conn, body: 'Synthetic hello' }]);
});
it('direct-ID start is refused for revoked, unrelated, inactive and self', async () => {
  for (const t of [pending, revoked, unrelated, inactive]) await expect(startConnected(admin, me, t, U(1))).rejects.toThrow('active connection');
  await expect(startConnected(admin, me, me, U(1))).rejects.toThrow('itself');
  await expect(sendInConversation(admin, unrelated, convo, U(5), 'x')).rejects.toThrow("isn't available");
});
it('after revocation, new starts and both-side sends are refused while existing history remains readable', async () => {
  await db.exec(`UPDATE account_business_connections SET active=false WHERE workspace_b='${conn}'`);
  await expect(startConnected(admin, me, conn, U(1))).rejects.toThrow('active connection');
  await expect(sendInConversation(admin, me, convo, U(1), 'blocked after revocation')).rejects.toThrow('ended');
  await expect(sendInConversation(admin, conn, convo, U(2), 'blocked both ways')).rejects.toThrow('ended');
  expect((await db.query('SELECT body FROM workspace_messages WHERE conversation_id=$1', [convo])).rows).toEqual([{ body: 'Synthetic hello' }]);
});
