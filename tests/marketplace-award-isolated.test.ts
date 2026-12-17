import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { build, fn, id, A, B, C, UA, UB, UC, T, OUT, RET, DA, DC } from './fixtures/directed-referrals';
import { settlementReconciliation } from '../src/lib/network-settlement-rules';
import { readMarketplace, postMarketplaceListing, withdrawMarketplaceListing, saveMarketplaceRadius, readMarketplaceListing, readMarketplaceActivity, respondToMarketplaceListing, decideMarketplaceResponse, requestMarketplaceConnection } from '../src/lib/marketplace.server';

/**
 * Pass 4 through the real server methods and the journaled SQL, on synthetic providers A (poster), B and C (eligible, NOT connected).
 * Default engine: PGlite (one session). With MARKETPLACE_PG_URL the same suite runs on a real PostgreSQL server and the
 * simultaneous cases use independent sessions and transactions (see tests/marketplace-pg.sh).
 */
type Conn = { q: <T = any>(sql: string, params?: unknown[]) => Promise<T[]>; exec: (sql: string) => Promise<unknown>; release: () => Promise<void> };
const PG_URL = process.env['MARKETPLACE_PG_URL'];
const journaled = (prefix: string) => readdirSync('drizzle/migrations').find(f => f.startsWith(prefix) && f.endsWith('.sql'));
const migration = (prefix: string) => `drizzle/migrations/${journaled(prefix)}`;
// Journaled 0187 once applied; until then the staged copy of the same SQL.
const AWARD_SQL = process.env['MARKETPLACE_AWARD_SQL'] ?? (journaled('0187_') ? migration('0187_') : 'docs/unapplied-migrations/20261216_marketplace_award_v1.sql');
let open: () => Promise<Conn>, shutdown: () => Promise<void>, db: Conn;
const CAST: Record<string, string> = { _legs: '::uuid[]', _expires: '::timestamptz', _ws: '::uuid', _trip: '::uuid', _listing: '::uuid', _response: '::uuid', _action: '::text', _amount: '::int', _miles: '::int', _ack: '::boolean', _lat: '::float8', _lng: '::float8', _key: '::text' };
/** The real server methods talk to this adapter exactly as they talk to the hosted client; each adapter is one signed-in person on one session. */
const client = (conn: () => Conn, uid: string) => ({ rpc: async (name: string, args: Record<string, unknown>) => {
  try {
    const c = conn();
    await c.q("SELECT set_config('t.uid',$1,false)", [uid]);
    const keys = Object.keys(args);
    const r = await c.q<{ r: any }>(`SELECT public.${name}(${keys.map((k, i) => `${k} => $${i + 1}${CAST[k] ?? ''}`).join(',')}) r`, keys.map(k => Array.isArray(args[k]) ? `{${(args[k] as string[]).join(',')}}` : args[k]));
    return { data: r[0]?.r, error: null };
  } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
} });
const ctx = (uid: string, conn: () => Conn = () => db) => ({ supabase: client(conn, uid), userId: uid });
const EXP = '2031-01-01T00:00:00.000Z';
const ONE = id(71), TWO = id(72), THREE = id(73), MULTI = id(74);
const noGeocode = { admin: null, geocode: async () => null };
const north = (miles: number) => 28.5 + (miles / 3958.8) * 180 / Math.PI;
const legsOf = (trip: string) => db.q<{ id: string; sequence: number; performing_workspace_id: string | null; referral_distribution_id: string | null; referral_amount_cents: number | null; driver_id: string | null; status: string }>('SELECT id,sequence,performing_workspace_id,referral_distribution_id,referral_amount_cents,driver_id,status FROM trip_schedule_legs WHERE trip_id=$1 AND retired_at IS NULL ORDER BY sequence', [trip]);
const booking = async (trip: string) => (await db.q<{ j: any }>("SELECT to_jsonb(t)-'updated_at' j FROM trips t WHERE id=$1", [trip]))[0]!.j;
const count = async (sql: string, params: unknown[] = []) => (await db.q<{ n: number }>(`SELECT count(*)::int n FROM ${sql}`, params))[0]!.n;
const post = (trip: string, legIds: string[], amountCents: number) => postMarketplaceListing(ctx(UA), { tripId: trip, legIds, amountCents, expiresAt: EXP, acknowledged: true }, noGeocode);
const awardRecords = async (trip: string) => ({
  distributions: await db.q<any>("SELECT id,amount_cents,leg_ids,referral_mode,intended_receiver_workspace_id,selected_workspace_id,status FROM trip_distributions WHERE trip_id=$1", [trip]),
  offers: await db.q<any>("SELECT o.provider_workspace_id,o.amount_cents,o.status FROM provider_trip_offers o JOIN trip_distributions d ON d.id=o.distribution_id WHERE d.trip_id=$1", [trip]),
  settlements: await db.q<any>("SELECT s.receiver_payout_cents,s.receiver_workspace_id,s.sender_workspace_id,s.state FROM network_settlements s WHERE s.trip_id=$1", [trip]),
  negotiations: await db.q<any>("SELECT n.side,n.action,n.amount_cents FROM trip_offer_negotiations n JOIN provider_trip_offers o ON o.id=n.offer_id JOIN trip_distributions d ON d.id=o.distribution_id WHERE d.trip_id=$1 ORDER BY n.created_at,n.action DESC", [trip]),
});
const PRIVATE = /PRIVATE|Synthetic|Passenger|"street"|"zip"|accessCode|pickupTime|estimatedMiles/;

beforeAll(async () => {
  if (PG_URL) {
    const postgres = (await import('postgres')).default;
    const sql = postgres(PG_URL, { max: 8, onnotice: () => {}, types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } } });
    open = async () => { const c = await sql.reserve(); return { q: async (text, params = []) => [...await c.unsafe(text, params as any[])] as any[], exec: text => c.unsafe(text), release: async () => c.release() }; };
    shutdown = () => sql.end({ timeout: 2 });
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = new PGlite();
    open = async () => ({ q: async (text, params = []) => (await lite.query<any>(text, params as any[])).rows, exec: text => lite.exec(text), release: async () => {} });
    shutdown = () => lite.close();
  }
  db = await open();
  await build(db);
  await db.exec(`ALTER TABLE trips ADD COLUMN IF NOT EXISTS dropoff_lat float8, ADD COLUMN IF NOT EXISTS dropoff_lng float8, ADD COLUMN IF NOT EXISTS leg_miles numeric[];`);
  for (const f of [migration('0185_'), migration('0186_')]) await db.exec(readFileSync(f, 'utf8'));
  // The existing Connections request, unchanged, on local stand-ins for the directory and sign-in tables it reads.
  await db.exec(`CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);CREATE SCHEMA extensions;
   CREATE FUNCTION extensions.gen_random_bytes(int) RETURNS bytea LANGUAGE sql AS $$SELECT decode(md5(random()::text),'hex')$$;
   CREATE FUNCTION extensions.digest(bytea,text) RETURNS bytea LANGUAGE sql AS $$SELECT decode(md5(encode($1,'hex')),'hex')$$;
   CREATE FUNCTION can_manage_account_connections(_ws uuid) RETURNS boolean LANGUAGE sql AS $$SELECT public.network_workspace_access(_ws,true)$$;
   CREATE FUNCTION search_business_identities(_audience text,_query text) RETURNS TABLE(workspace_id uuid) LANGUAGE sql AS $$SELECT id FROM public.workspaces$$;
   CREATE TABLE account_connection_invitations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),inviter_workspace_id uuid,recipient_workspace_id uuid,recipient_email text,intended_type text,intended_account_type text,status text DEFAULT 'pending',token_hash text,expires_at timestamptz,created_by uuid,person_mfn_id text,workspace_mfn_id text,delivery_status text,created_at timestamptz DEFAULT now());
   CREATE TABLE account_relationship_events(workspace_id uuid,invitation_id uuid,action text,actor_id uuid,person_mfn_id text,workspace_mfn_id text,details jsonb);
   ALTER TABLE workspace_members ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
   INSERT INTO auth.users VALUES('${UA}','a@example.test',now()),('${UB}','b@example.test',now()),('${UC}','c@example.test',now());`);
  await db.exec(fn('0081_pass4n_invitation_privacy_fail_closed.sql', 'request_existing_account_connection'));
  await db.exec(readFileSync(AWARD_SQL, 'utf8'));
  await db.q("SELECT set_config('t.uid',$1,false)", [UA]);
  // Round trip T (07:34 out, 15:17 return). Return pickup in Kissimmee, 20 miles from B's and C's base.
  await db.q(`UPDATE trips SET pickup_state='FL',dropoff_state='FL',pickup_zip='32801',dropoff_zip='34741',dropoff_lat=$2,dropoff_lng=-81.4,leg_miles=ARRAY[18.2,18.4] WHERE id=$1`, [T, north(20)]);
  for (const [trip, ref] of [[ONE, 'MFN-T-ONE'], [TWO, 'MFN-T-TWO'], [THREE, 'MFN-T-THREE']] as const)
    await db.q(`INSERT INTO trips(id,created_by,pickup_date,pickup_time,pickup_address,pickup_city,pickup_state,dropoff_address,dropoff_city,dropoff_state,pickup_lat,pickup_lng,display_id,patient_first_name,patient_last_name) VALUES($1,$2,'2030-12-20','09:00','ONEWAY PRIVATE ST','Tampa','FL','ONEWAY DEST PRIVATE','Lakeland','FL',$3,-81.4,$4,'Synthetic','Passenger')`, [trip, UA, north(50), ref]);
  await db.q(`INSERT INTO trips(id,created_by,pickup_date,pickup_time,pickup_address,pickup_city,pickup_state,dropoff_address,dropoff_city,dropoff_state,pickup_lat,pickup_lng,dropoff_lat,dropoff_lng,display_id,patient_first_name,patient_last_name,additional_stops) VALUES($1,$2,'2030-12-21','08:00','M0 PRIVATE','Ocala','FL','M1 PRIVATE','Gainesville','FL',28.5,-81.4,28.5,-81.4,'MFN-T-MULTI','Synthetic','Passenger',$3::text::jsonb)`,
    [MULTI, UA, JSON.stringify([{ address: 'M2 PRIVATE', city: 'Lake City', state: 'FL', zip: '32025', pickupTime: '10:00', lat: north(30), lng: -81.4, accessCode: 'PRIVATE-CODE' }, { address: 'M3 PRIVATE', city: 'Jacksonville', state: 'FL', zip: '32099', pickupTime: '12:00', lat: north(40), lng: -81.4 }, { address: 'M4 PRIVATE', city: 'St Augustine', state: 'FL', zip: '32084', pickupTime: '14:00', lat: 28.5, lng: -81.4 }])]);
  for (const t of [ONE, TWO, THREE, MULTI]) await db.q('SELECT reconcile_trip_legs($1)', [t]);
  // Marketplace responses must not depend on a connection: none is active.
  await db.exec('UPDATE account_business_connections SET active=false');
}, 120000);
afterAll(async () => { if (db) await db.release(); if (shutdown) await shutdown(); });

describe(`Marketplace responses and award (${PG_URL ? 'PostgreSQL, independent sessions' : 'PGlite, one session'})`, () => {
  let multi: string, multiLegs: Awaited<ReturnType<typeof legsOf>>;
  it('a counter is one total for all offered legs, awards nothing, stays private to its sender, and replaces only its own earlier counter', async () => {
    multiLegs = await legsOf(MULTI); expect(multiLegs).toHaveLength(4);
    // Reversed selection order [4,2]: stored and offered in booking order as legs 2 and 4.
    const p = await post(MULTI, [multiLegs[3]!.id, multiLegs[1]!.id], 15000); multi = p.id;
    expect(p).toMatchObject({ legNumbers: [2, 4], legCount: 2, amountCents: 15000 });
    const before = await readMarketplaceListing(ctx(UB), B, multi);
    expect(before).toMatchObject({ role: 'provider', state: 'open', canRespond: true, legNumbers: [2, 4], amountCents: 15000, connection: 'none' });
    expect(before.awarded).toBeUndefined(); expect(JSON.stringify(before)).not.toMatch(PRIVATE);
    await expect(respondToMarketplaceListing(ctx(UB), { listingId: multi, workspaceId: B, action: 'counter', amountCents: 15000 })).rejects.toThrow(/use Accept/);
    await expect(respondToMarketplaceListing(ctx(UA), { listingId: multi, workspaceId: A, action: 'accept', amountCents: 15000 })).rejects.toThrow(/you posted/);
    await expect(respondToMarketplaceListing(ctx(UC), { listingId: multi, workspaceId: B, action: 'accept', amountCents: 15000 })).rejects.toThrow(/provider access required/);
    const c1 = await respondToMarketplaceListing(ctx(UB), { listingId: multi, workspaceId: B, action: 'counter', amountCents: 13800 });
    const c2 = await respondToMarketplaceListing(ctx(UB), { listingId: multi, workspaceId: B, action: 'counter', amountCents: 13800 });
    expect(c1).toMatchObject({ ok: true, code: 'counter_pending', already: false, amountCents: 13800 }); expect(c2).toMatchObject({ ok: true, already: true, responseId: c1.responseId });
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: multi, workspaceId: C, action: 'counter', amountCents: 14100 })).toMatchObject({ ok: true, code: 'counter_pending' });
    // Submitting counters awarded nothing.
    expect(await count('trip_distributions WHERE trip_id=$1', [MULTI])).toBe(0); expect(await count('network_settlements')).toBe(0);
    expect((await legsOf(MULTI)).every(l => l.performing_workspace_id === null && l.referral_distribution_id === null)).toBe(true);
    // C sees its own counter and never B's amount or name.
    const cView = await readMarketplaceListing(ctx(UC), C, multi);
    expect(cView.myResponse).toMatchObject({ kind: 'counter', amountCents: 14100, status: 'pending' }); expect(cView.responses).toBeUndefined();
    expect(JSON.stringify(cView)).not.toMatch(/13800|Receiver/); expect(cView.history.map(h => h.type)).toEqual(['posted', 'counter_submitted']);
    // The poster sees both, dated.
    const aView = await readMarketplaceListing(ctx(UA), A, multi);
    expect(aView).toMatchObject({ role: 'poster', state: 'open', canDecide: true });
    expect(aView.responses!.map(r => [r.provider, r.amountCents, r.status]).sort()).toEqual([['Receiver', 13800, 'pending'], ['Unrelated', 14100, 'pending']]);
    expect(aView.history.map(h => h.type)).toEqual(['posted', 'counter_submitted', 'counter_submitted']); expect(aView.history.every(h => !Number.isNaN(Date.parse(String(h.at))))).toBe(true);
    // B replaces 13800 with 13900: the poster's confirmation of the old counter is refused as stale and awards nothing.
    const c3 = await respondToMarketplaceListing(ctx(UB), { listingId: multi, workspaceId: B, action: 'counter', amountCents: 13900 });
    expect(await decideMarketplaceResponse(ctx(UA), { responseId: c1.responseId!, action: 'confirm', amountCents: 13800 })).toMatchObject({ ok: false, code: 'changed' });
    expect(await decideMarketplaceResponse(ctx(UA), { responseId: c3.responseId!, action: 'confirm', amountCents: 13800 })).toMatchObject({ ok: false, code: 'changed' });
    await expect(decideMarketplaceResponse(ctx(UB), { responseId: c3.responseId!, action: 'confirm', amountCents: 13900 })).rejects.toThrow(/only the posting provider/);
    expect(await count('trip_distributions WHERE trip_id=$1', [MULTI])).toBe(0);
    expect(await count("marketplace_responses WHERE listing_id=$1 AND provider_workspace_id=$2 AND status='pending'", [multi, B])).toBe(1);
  });

  it('$138 poster-confirmed counter on nonconsecutive Multi [2,4]: one referral, one settlement at exactly 13800, only legs 2 and 4 move, retry adds nothing', async () => {
    const bookingBefore = await booking(MULTI);
    const c = await respondToMarketplaceListing(ctx(UB), { listingId: multi, workspaceId: B, action: 'counter', amountCents: 13800 });
    const won = await decideMarketplaceResponse(ctx(UA), { responseId: c.responseId!, action: 'confirm', amountCents: 13800 });
    expect(won).toMatchObject({ ok: true, code: 'awarded', already: false, amountCents: 13800 });
    expect(await decideMarketplaceResponse(ctx(UA), { responseId: c.responseId!, action: 'confirm', amountCents: 13800 })).toMatchObject({ ok: true, already: true, amountCents: 13800 });
    const rec = await awardRecords(MULTI), want = [multiLegs[1]!.id, multiLegs[3]!.id];
    expect(rec.distributions).toHaveLength(1);
    expect(rec.distributions[0]).toMatchObject({ amount_cents: 13800, referral_mode: 'directed', intended_receiver_workspace_id: B, selected_workspace_id: B, status: 'provider_selected' });
    expect([...rec.distributions[0].leg_ids].sort()).toEqual([...want].sort());
    expect(rec.offers).toEqual([{ provider_workspace_id: B, amount_cents: 13800, status: 'accepted' }]);
    expect(rec.settlements).toEqual([{ receiver_payout_cents: 13800, receiver_workspace_id: B, sender_workspace_id: A, state: 'pending_completion' }]);
    expect(rec.negotiations).toEqual([{ side: 'provider', action: 'counter', amount_cents: 13800 }, { side: 'source', action: 'accept', amount_cents: 13800 }]);
    const after = await legsOf(MULTI);
    expect(after.map(l => [l.sequence + 1, l.performing_workspace_id])).toEqual([[1, null], [2, B], [3, null], [4, B]]);
    expect(after.map(l => l.id)).toEqual(multiLegs.map(l => l.id));
    expect(after.filter(l => l.performing_workspace_id === B).reduce((s, l) => s + (l.referral_amount_cents ?? 0), 0)).toBe(13800);
    expect(await booking(MULTI)).toEqual(bookingBefore);
    // The winner's Schedule reader returns exactly the awarded legs with their original numbering.
    await db.q("SELECT set_config('t.uid',$1,false)", [UB]);
    expect((await db.q<any>("SELECT seq FROM partner_referral_legs($1,'2030-12-01','2030-12-31') WHERE trip_id=$2 ORDER BY seq", [B, MULTI])).map(r => r.seq)).toEqual([1, 3]);
    // Entitled participants get exact details for the awarded legs only (leg 1's pickup street never appears).
    const bView = await readMarketplaceListing(ctx(UB), B, multi);
    expect(bView).toMatchObject({ state: 'awarded_to_you', canRespond: false, awarded: { amountCents: 13800, pricePath: 'counter', provider: 'Receiver' } });
    expect(bView.awarded!.legs.map(l => [l.number, l.pickup.street, l.dropoff.street])).toEqual([[2, 'M1 PRIVATE', 'M2 PRIVATE'], [4, 'M3 PRIVATE', 'M4 PRIVATE']]);
    expect(JSON.stringify(bView)).not.toMatch(/M0 PRIVATE|14100|Unrelated/);
    const aView = await readMarketplaceListing(ctx(UA), A, multi);
    expect(aView).toMatchObject({ state: 'awarded', awarded: { amountCents: 13800, provider: 'Receiver' } });
    expect(aView.history.map(h => h.type).slice(-3)).toEqual(['counter_confirmed', 'closed_other_awarded', 'awarded']);
    // The other provider: clear outcome, no exact field, no agreed amount, no winner identity.
    const cView = await readMarketplaceListing(ctx(UC), C, multi);
    expect(cView).toMatchObject({ state: 'awarded_other', canRespond: false, myResponse: { status: 'closed', amountCents: 14100 } });
    expect(cView.awarded).toBeUndefined(); expect(JSON.stringify(cView)).not.toMatch(PRIVATE); expect(JSON.stringify(cView)).not.toMatch(/13800|Receiver/);
    expect(cView.history.map(h => h.type)).toEqual(['posted', 'counter_submitted', 'closed_other_awarded']);
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: multi, workspaceId: C, action: 'accept', amountCents: 15000 })).toMatchObject({ ok: false, code: 'taken', message: expect.stringMatching(/Another provider was awarded/) });
    await expect(withdrawMarketplaceListing(ctx(UA), multi)).rejects.toThrow(/already awarded/);
    // Both referral views: the existing Received list (winner) and Sent list (poster) carry the same award; Marketplace Sent/Received agree by listing ID.
    await db.q("SELECT set_config('t.uid',$1,false)", [UB]);
    const received = (await db.q<{ r: any[] }>('SELECT network_list_offers() r'))[0]!.r;
    expect(received.filter(o => o.distribution_id === rec.distributions[0].id).map(o => [o.status, o.amount_cents, o.referral_legs.map((l: any) => l.number)])).toEqual([['accepted', 13800, [2, 4]]]);
    await db.q("SELECT set_config('t.uid',$1,false)", [UC]);
    expect((await db.q<{ r: any[] }>('SELECT network_list_offers() r'))[0]!.r).toEqual([]);
    await db.q("SELECT set_config('t.uid',$1,false)", [UA]);
    const sent = (await db.q<{ r: any[] }>('SELECT network_list_activity() r'))[0]!.r;
    expect(sent.filter(d => d.id === rec.distributions[0].id).map(d => [d.status, d.amount_cents, d.receiver_business])).toEqual([['provider_selected', 13800, 'Receiver']]);
    expect((await readMarketplaceActivity(ctx(UA), A)).sent.find(r => r.id === multi)).toMatchObject({ state: 'awarded', awardedTo: 'Receiver', awardedAmountCents: 13800 });
    expect((await readMarketplaceActivity(ctx(UB), B)).received.find(r => r.id === multi)).toMatchObject({ state: 'awarded_to_you', awardedAmountCents: 13800 });
    const cRow = (await readMarketplaceActivity(ctx(UC), C)).received.find(r => r.id === multi)!;
    expect(cRow).toMatchObject({ state: 'awarded_other', awardedAmountCents: null }); expect(JSON.stringify(cRow)).not.toMatch(/13800|Receiver/);
    expect((await readMarketplace(ctx(UC), C)).listings.find(l => l.id === multi)).toBeUndefined();
  });

  it('$124 accepted as posted on a return-only listing: exactly 12400, only the return leg moves, the outbound and booking stay with the owner, and the existing completion keeps one settlement', async () => {
    const p = await post(T, [RET], 12400), bookingBefore = await booking(T);
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 12000 })).toMatchObject({ ok: false, code: 'changed' });
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 12400 })).toMatchObject({ ok: true, code: 'awarded', already: false, amountCents: 12400 });
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 12400 })).toMatchObject({ ok: true, already: true });
    const rec = await awardRecords(T);
    expect(rec.distributions).toHaveLength(1); expect(rec.distributions[0]).toMatchObject({ amount_cents: 12400, leg_ids: [RET], selected_workspace_id: C });
    expect(rec.offers).toEqual([{ provider_workspace_id: C, amount_cents: 12400, status: 'accepted' }]);
    expect(rec.settlements).toEqual([{ receiver_payout_cents: 12400, receiver_workspace_id: C, sender_workspace_id: A, state: 'pending_completion' }]);
    expect(rec.negotiations).toEqual([{ side: 'provider', action: 'accept', amount_cents: 12400 }]);
    const legs = await legsOf(T);
    expect(legs.map(l => [l.id, l.performing_workspace_id, l.driver_id, l.referral_amount_cents])).toEqual([[OUT, null, DA, null], [RET, C, null, 12400]]);
    expect(await booking(T)).toEqual(bookingBefore);
    // B never responded: sees that another provider was awarded, approximate card only.
    const bView = await readMarketplaceListing(ctx(UB), B, p.id);
    expect(bView).toMatchObject({ state: 'awarded_other', canRespond: false }); expect(bView.awarded).toBeUndefined(); expect(JSON.stringify(bView)).not.toMatch(PRIVATE);
    const cView = await readMarketplaceListing(ctx(UC), C, p.id);
    expect(cView.awarded).toMatchObject({ amountCents: 12400, pricePath: 'accept' }); expect(cView.awarded!.legs.map(l => [l.number, l.pickup.street])).toEqual([[2, 'RETURN PRIVATE']]);
    // Existing settlement lifecycle: the receiving provider completes the referred leg; still one settlement at 12400.
    await db.q("SELECT set_config('t.uid',$1,false)", [UC]);
    await db.q("SELECT assign_schedule_leg($1,'return','2030-12-15',$2,$3,'15:17','16:02')", [T, DC, id(53)]);
    await db.q('SELECT complete_schedule_leg($1)', [RET]);
    await db.q('SELECT network_record_completion($1,true)', [rec.distributions[0].id]); await db.q('SELECT network_record_completion($1,true)', [rec.distributions[0].id]);
    const done = await awardRecords(T);
    expect(done.settlements).toEqual([{ receiver_payout_cents: 12400, receiver_workspace_id: C, sender_workspace_id: A, state: 'under_review' }]);
    expect((await legsOf(T)).map(l => l.status)).toEqual(['scheduled', 'completed']);
  });

  it('Pass 5: each award reconciles to exactly one settlement with the awarded original legs, the agreed amount and a $0.00 difference, for both parties and nobody else', async () => {
    await db.exec(`ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS organization_type text, ADD COLUMN IF NOT EXISTS legal_business_name text;
      ALTER TABLE network_settlements ADD COLUMN IF NOT EXISTS mfn_id text, ADD COLUMN IF NOT EXISTS source_mfn_id text, ADD COLUMN IF NOT EXISTS sender_workspace_mfn_id text, ADD COLUMN IF NOT EXISTS receiver_workspace_mfn_id text, ADD COLUMN IF NOT EXISTS network_fee_cents int, ADD COLUMN IF NOT EXISTS processing_fee_cents int, ADD COLUMN IF NOT EXISTS processing_fee_rule text, ADD COLUMN IF NOT EXISTS sender_total_due_cents int, ADD COLUMN IF NOT EXISTS currency text, ADD COLUMN IF NOT EXISTS completed_at timestamptz, ADD COLUMN IF NOT EXISTS review_window_ends_at timestamptz, ADD COLUMN IF NOT EXISTS payment_deadline_at timestamptz, ADD COLUMN IF NOT EXISTS payment_succeeded_at timestamptz, ADD COLUMN IF NOT EXISTS verification_tier_snapshot text, ADD COLUMN IF NOT EXISTS hold_days int, ADD COLUMN IF NOT EXISTS release_eligible_at timestamptz, ADD COLUMN IF NOT EXISTS dispute_opened_at timestamptz, ADD COLUMN IF NOT EXISTS dispute_resolved_at timestamptz, ADD COLUMN IF NOT EXISTS transfer_status text, ADD COLUMN IF NOT EXISTS payout_status text, ADD COLUMN IF NOT EXISTS completion_confirmed_at timestamptz, ADD COLUMN IF NOT EXISTS refunded_at timestamptz, ADD COLUMN IF NOT EXISTS stripe_environment text, ADD COLUMN IF NOT EXISTS state text, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
      CREATE TABLE IF NOT EXISTS network_payment_attempts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),settlement_id uuid,status text,created_at timestamptz DEFAULT now());
      CREATE TABLE IF NOT EXISTS network_settlement_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),settlement_id uuid,event_type text,actor_mfn_id text,created_at timestamptz DEFAULT now());`);
    await db.exec(fn(journaled('0188_')!, 'network_list_settlements'));
    const list = async (uid: string) => { await db.q("SELECT set_config('t.uid',$1,false)", [uid]); return (await db.q<{ r: any[] }>('SELECT network_list_settlements() r'))[0]!.r.map(r => ({ ...r, ...settlementReconciliation(r) })); };
    const pick = (r: any) => [r.side, r.direction, r.agreement_kind, r.awarded_legs, r.legsLabel, r.acceptedCents, r.settlementCents, r.differenceCents, r.recordCount, r.counterparty_name];
    const a = await list(UA), b = await list(UB), c = await list(UC);
    // Poster A sees both awards as Sent; each winner sees only its own as Received.
    expect(a.map(pick).sort((x, y) => x[5] - y[5])).toEqual([
      ['sender', 'Sent', 'posted', [2], 'Leg 2', 12400, 12400, 0, 1, 'Unrelated'],
      ['sender', 'Sent', 'counter', [2, 4], 'Legs 2, 4', 13800, 13800, 0, 1, 'Receiver'],
    ]);
    expect(b.map(pick).map(r => r.slice(0, 9))).toEqual([['receiver', 'Received', 'counter', [2, 4], 'Legs 2, 4', 13800, 13800, 0, 1]]);
    const poster = (await db.q<{ display_name: string }>('SELECT display_name FROM workspaces WHERE id=$1', [A]))[0]!.display_name;
    expect([b[0]!.counterparty_name, c[0]!.counterparty_name]).toEqual([poster, poster]);
    expect(b[0]!.counterparty_mfn_id).toBe(b[0]!.sender_workspace_mfn_id); expect(b[0]!.agreedLabel).toBe('Counteroffer $138.00 confirmed (posted $' + (b[0]!.posted_amount_cents / 100).toFixed(2) + ')');
    expect(c.map(pick).map(r => r.slice(0, 9))).toEqual([['receiver', 'Received', 'posted', [2], 'Leg 2', 12400, 12400, 0, 1]]);
    expect(c[0]!.agreedLabel).toBe('Posted total $124.00 accepted');
    // Existing settlement rows are untouched: still one per award.
    expect(await count('network_settlements')).toBe(2);
    await db.q("SELECT set_config('t.uid',$1,false)", [UA]);
  });

  it('Request Connection is independent: awards happened with no connection, one request is created through the existing workflow, and neither side can duplicate it', async () => {
    expect(await count('account_business_connections WHERE active')).toBe(0);
    expect(await requestMarketplaceConnection(ctx(UB), { listingId: multi, workspaceId: B })).toEqual({ status: 'outgoing', created: true });
    expect(await requestMarketplaceConnection(ctx(UB), { listingId: multi, workspaceId: B })).toEqual({ status: 'outgoing', created: false });
    const aView = await readMarketplaceListing(ctx(UA), A, multi), bResponse = aView.responses!.find(r => r.provider === 'Receiver')!;
    expect(bResponse.connection).toBe('incoming');
    expect(await requestMarketplaceConnection(ctx(UA), { listingId: multi, workspaceId: A, responseId: bResponse.id })).toEqual({ status: 'incoming', created: false });
    expect((await readMarketplaceListing(ctx(UB), B, multi)).connection).toBe('outgoing');
    expect(await db.q('SELECT inviter_workspace_id,recipient_workspace_id,status,delivery_status FROM account_connection_invitations')).toEqual([{ inviter_workspace_id: B, recipient_workspace_id: A, status: 'pending', delivery_status: 'not_sent' }]);
    expect(await count('account_business_connections WHERE active')).toBe(0);
    await db.exec(`UPDATE account_business_connections SET active=true WHERE workspace_a='${A}' AND workspace_b='${B}'`);
    expect(await requestMarketplaceConnection(ctx(UA), { listingId: multi, workspaceId: A, responseId: bResponse.id })).toEqual({ status: 'connected', created: false });
    await db.exec('UPDATE account_business_connections SET active=false');
  });

  it('withdrawn, expired and out-of-radius listings give a clear result and never award', async () => {
    const p = await post(THREE, [(await legsOf(THREE))[0]!.id], 9000);
    await respondToMarketplaceListing(ctx(UB), { listingId: p.id, workspaceId: B, action: 'counter', amountCents: 9500 });
    await saveMarketplaceRadius(ctx(UC), C, 10);
    await expect(readMarketplaceListing(ctx(UC), C, p.id)).rejects.toThrow(/not available to your account/);
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 9000 })).toMatchObject({ ok: false, code: 'ineligible' });
    await saveMarketplaceRadius(ctx(UC), C, 100);
    await withdrawMarketplaceListing(ctx(UA), p.id);
    const bView = await readMarketplaceListing(ctx(UB), B, p.id);
    expect(bView).toMatchObject({ state: 'withdrawn', canRespond: false, myResponse: { status: 'closed' } });
    expect(bView.history.map(h => h.type)).toEqual(['posted', 'counter_submitted', 'listing_withdrawn', 'closed_listing_withdrawn']);
    expect(await respondToMarketplaceListing(ctx(UB), { listingId: p.id, workspaceId: B, action: 'accept', amountCents: 9000 })).toMatchObject({ ok: false, code: 'withdrawn' });
    const again = await post(THREE, [(await legsOf(THREE))[0]!.id], 9000);
    const counter = await respondToMarketplaceListing(ctx(UB), { listingId: again.id, workspaceId: B, action: 'counter', amountCents: 9500 });
    await db.q("UPDATE marketplace_listings SET expires_at=now()-interval '1 minute' WHERE id=$1", [again.id]);
    expect(await respondToMarketplaceListing(ctx(UC), { listingId: again.id, workspaceId: C, action: 'accept', amountCents: 9000 })).toMatchObject({ ok: false, code: 'expired' });
    expect(await decideMarketplaceResponse(ctx(UA), { responseId: counter.responseId!, action: 'confirm', amountCents: 9500 })).toMatchObject({ ok: false, code: 'expired' });
    expect((await readMarketplaceListing(ctx(UB), B, again.id)).state).toBe('expired');
    expect(await count('trip_distributions WHERE trip_id=$1', [THREE])).toBe(0);
    expect((await legsOf(THREE)).every(l => l.performing_workspace_id === null)).toBe(true);
    await expect(db.q("UPDATE marketplace_events SET amount_cents=1")).rejects.toThrow(/append-only/);
  });

  it.runIf(!PG_URL)('one session only: two acceptances in sequence produce one winner and one understandable refusal (the simultaneous case needs PostgreSQL)', async () => {
    const p = await post(ONE, [(await legsOf(ONE))[0]!.id], 7000);
    const first = await respondToMarketplaceListing(ctx(UB), { listingId: p.id, workspaceId: B, action: 'accept', amountCents: 7000 });
    const second = await respondToMarketplaceListing(ctx(UC), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 7000 });
    expect(first).toMatchObject({ ok: true, code: 'awarded' }); expect(second).toMatchObject({ ok: false, code: 'taken' });
    expect((await awardRecords(ONE)).settlements).toHaveLength(1);
  });

  it.runIf(!!PG_URL)('two providers accept the same listing at the same time in independent sessions: the second waits on the booking lock, one wins, one is told it is unavailable, nothing is duplicated', async () => {
    const p = await post(ONE, [(await legsOf(ONE))[0]!.id], 7000);
    const sb = await open(), sc = await open();
    try {
      // B's transaction holds the award uncommitted while C tries to accept.
      await sb.exec('BEGIN');
      const b = await respondToMarketplaceListing(ctx(UB, () => sb), { listingId: p.id, workspaceId: B, action: 'accept', amountCents: 7000 });
      expect(b).toMatchObject({ ok: true, code: 'awarded', already: false });
      let settled = false;
      const cPending = respondToMarketplaceListing(ctx(UC, () => sc), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 7000 }).then(r => { settled = true; return r; });
      let waiting = 0;
      for (let i = 0; i < 50 && !waiting; i++) { await new Promise(r => setTimeout(r, 100)); waiting = await count("pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE '%marketplace_respond%'"); }
      expect(waiting).toBe(1); expect(settled).toBe(false);
      // Uncommitted: no other session sees an award yet.
      expect(await count('trip_distributions WHERE trip_id=$1', [ONE])).toBe(0);
      await sb.exec('COMMIT');
      const c = await cPending;
      expect(c).toMatchObject({ ok: false, code: 'taken', message: 'Another provider was awarded this listing first. Nothing changed for you.' });
      // Retries from both sides add nothing.
      expect(await respondToMarketplaceListing(ctx(UB, () => sb), { listingId: p.id, workspaceId: B, action: 'accept', amountCents: 7000 })).toMatchObject({ ok: true, already: true });
      expect(await respondToMarketplaceListing(ctx(UC, () => sc), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 7000 })).toMatchObject({ ok: false, code: 'taken' });
    } finally { await sb.release(); await sc.release(); }
    const rec = await awardRecords(ONE);
    expect(rec.distributions).toHaveLength(1); expect(rec.offers).toEqual([{ provider_workspace_id: B, amount_cents: 7000, status: 'accepted' }]);
    expect(rec.settlements).toEqual([{ receiver_payout_cents: 7000, receiver_workspace_id: B, sender_workspace_id: A, state: 'pending_completion' }]);
    expect((await legsOf(ONE)).map(l => l.performing_workspace_id)).toEqual([B]);
    expect(await count("marketplace_responses WHERE listing_id=$1 AND status='awarded'", [p.id])).toBe(1); expect(await count('marketplace_responses WHERE listing_id=$1', [p.id])).toBe(1);
    const loser = await readMarketplaceListing(ctx(UC), C, p.id);
    expect(loser.state).toBe('awarded_other'); expect(loser.awarded).toBeUndefined(); expect(JSON.stringify(loser)).not.toMatch(PRIVATE);
  });

  it.runIf(!!PG_URL)('unsynchronised race in independent sessions: an acceptance as posted and the poster confirming another provider\'s counter fire together; exactly one total is awarded once', async () => {
    const p = await post(TWO, [(await legsOf(TWO))[0]!.id], 8000);
    const counter = await respondToMarketplaceListing(ctx(UB), { listingId: p.id, workspaceId: B, action: 'counter', amountCents: 9100 });
    const sa = await open(), sc = await open(), sc2 = await open();
    try {
      const results = await Promise.all([
        decideMarketplaceResponse(ctx(UA, () => sa), { responseId: counter.responseId!, action: 'confirm', amountCents: 9100 }),
        respondToMarketplaceListing(ctx(UC, () => sc), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 8000 }),
        respondToMarketplaceListing(ctx(UC, () => sc2), { listingId: p.id, workspaceId: C, action: 'accept', amountCents: 8000 }),
      ]);
      const [confirm, accept, acceptRetry] = results;
      const counterWon = confirm!.ok;
      expect(counterWon).not.toBe(accept!.ok); expect(accept!.ok).toBe(acceptRetry!.ok);
      expect([accept!.already, acceptRetry!.already].filter(x => x === false)).toHaveLength(counterWon ? 0 : 1);
      expect(results.filter(r => !r.ok).every(r => r.code === 'taken' && !!r.message)).toBe(true);
      const rec = await awardRecords(TWO), amount = counterWon ? 9100 : 8000, winner = counterWon ? B : C;
      expect(rec.distributions).toHaveLength(1); expect(rec.offers).toEqual([{ provider_workspace_id: winner, amount_cents: amount, status: 'accepted' }]);
      expect(rec.settlements).toEqual([{ receiver_payout_cents: amount, receiver_workspace_id: winner, sender_workspace_id: A, state: 'pending_completion' }]);
      expect((await legsOf(TWO)).map(l => l.performing_workspace_id)).toEqual([winner]);
    } finally { await sa.release(); await sc.release(); await sc2.release(); }
  });
});
