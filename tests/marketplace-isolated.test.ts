import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { timeWindow, milesBand, windowLabel, bandLabel } from '../src/lib/marketplace-ranges';
import type { PGlite } from '@electric-sql/pglite';
import { fixture, id, A, B, C, UA, UB, UC, T, OUT, RET } from './fixtures/directed-referrals';
import { readMarketplace, postMarketplaceListing, withdrawMarketplaceListing, saveMarketplaceRadius, UNLOCATED_MESSAGE } from '../src/lib/marketplace.server';

let db: PGlite;
const MIGRATION = process.env['MARKETPLACE_SQL'] ?? 'drizzle/migrations/0185_marketplace_listings.sql';
const RANGES = process.env['MARKETPLACE_RANGES_SQL'] ?? `drizzle/migrations/${readdirSync('drizzle/migrations').find(f => f.startsWith('0186_') && f.endsWith('.sql'))}`;
const CAST: Record<string, string> = { _legs: '::uuid[]', _expires: '::timestamptz', _ws: '::uuid', _trip: '::uuid', _listing: '::uuid', _lat: '::float8', _lng: '::float8' };
/** The real server methods talk to this adapter exactly as they talk to the hosted client. */
const client = (uid: string | null) => ({ rpc: async (name: string, args: Record<string, unknown>) => {
  try {
    await db.query("SELECT set_config('t.uid',$1,false)", [uid ?? '']);
    const keys = Object.keys(args);
    const r = await db.query<{ r: any }>(`SELECT public.${name}(${keys.map((k, i) => `${k} => $${i + 1}${CAST[k] ?? ''}`).join(',')}) r`, keys.map(k => Array.isArray(args[k]) ? `{${(args[k] as string[]).join(',')}}` : args[k]));
    const v = r.rows[0]?.r;
    return { data: name === 'marketplace_first_pickup' ? (await db.query(`SELECT * FROM public.marketplace_first_pickup($1)`, [args['_listing']])).rows : v, error: null };
  } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
} });
const ctx = (uid: string) => ({ supabase: client(uid), userId: uid });
const admin = client(null);
const EXP = '2031-01-01T00:00:00.000Z';
const ONE = id(61), MULTI = id(62), NOLOC = id(63);
const legsOf = async (trip: string) => (await db.query<{ id: string; sequence: number }>('SELECT id,sequence FROM trip_schedule_legs WHERE trip_id=$1 AND retired_at IS NULL ORDER BY sequence', [trip])).rows;
const noGeocode = { admin, geocode: async () => null };
// Latitude offset for a north-south distance in miles from the base at 28.5,-81.4 (same formula as production haversine).
const north = (miles: number) => 28.5 + (miles / 3958.8) * 180 / Math.PI;

beforeAll(async () => {
  db = await fixture();
  await db.exec(`ALTER TABLE trips ADD COLUMN IF NOT EXISTS dropoff_lat float8, ADD COLUMN IF NOT EXISTS dropoff_lng float8, ADD COLUMN IF NOT EXISTS pickup_state text, ADD COLUMN IF NOT EXISTS dropoff_state text, ADD COLUMN IF NOT EXISTS pickup_zip text, ADD COLUMN IF NOT EXISTS dropoff_zip text, ADD COLUMN IF NOT EXISTS leg_miles numeric[], ADD COLUMN IF NOT EXISTS appointment_time time;`);
  await db.exec(readFileSync(MIGRATION, 'utf8'));
  await db.exec(readFileSync(RANGES, 'utf8'));
  await db.query("SELECT set_config('t.uid',$1,false)", [UA]);
  // Round trip T: outbound from Orlando (at B's base), return pickup in Kissimmee 20 miles north of the base.
  await db.query(`UPDATE trips SET pickup_state='FL',dropoff_state='FL',pickup_zip='32801',dropoff_zip='34741',dropoff_lat=$2,dropoff_lng=-81.4,leg_miles=ARRAY[18.2,18.4] WHERE id=$1`, [T, north(20)]);
  await db.query(`INSERT INTO trips(id,created_by,pickup_date,pickup_time,pickup_address,pickup_city,pickup_state,dropoff_address,dropoff_city,dropoff_state,pickup_lat,pickup_lng,display_id,patient_first_name,patient_last_name) VALUES($1,$2,'2030-12-20','09:00','ONEWAY PRIVATE ST','Tampa','FL','ONEWAY DEST PRIVATE','Lakeland','FL',$3,-81.4,'MFN-T-ONE','Synthetic','Passenger')`, [ONE, UA, north(99.9)]);
  await db.query(`INSERT INTO trips(id,created_by,pickup_date,pickup_time,pickup_address,pickup_city,pickup_state,dropoff_address,dropoff_city,dropoff_state,pickup_lat,pickup_lng,dropoff_lat,dropoff_lng,display_id,patient_first_name,patient_last_name,additional_stops) VALUES($1,$2,'2030-12-21','08:00','M0 PRIVATE','Ocala','FL','M1 PRIVATE','Gainesville','FL',28.5,-81.4,28.5,-81.4,'MFN-T-MULTI','Synthetic','Passenger',$3)`,
    [MULTI, UA, JSON.stringify([{ address: 'M2 PRIVATE', city: 'Lake City', state: 'FL', zip: '32025', pickupTime: '10:00', lat: north(150), lng: -81.4, accessCode: 'PRIVATE-CODE' }, { address: 'M3 PRIVATE', city: 'Jacksonville', state: 'FL', zip: '32099', pickupTime: '12:00', lat: north(40), lng: -81.4 }, { address: 'M4 PRIVATE', city: 'St Augustine', state: 'FL', zip: '32084', pickupTime: '14:00', lat: 28.5, lng: -81.4 }])]);
  await db.query(`INSERT INTO trips(id,created_by,pickup_date,pickup_time,pickup_address,pickup_city,pickup_state,dropoff_address,dropoff_city,dropoff_state,display_id) VALUES($1,$2,'2030-12-22','09:00','404 UNKNOWN PRIVATE','Nowhere','FL','X PRIVATE','Orlando','FL','MFN-T-NOLOC')`, [NOLOC, UA]);
  for (const t of [ONE, MULTI, NOLOC]) await db.query('SELECT reconcile_trip_legs($1)', [t]);
  // B and C are NOT connected to A for this feature: remove every connection so discovery cannot depend on one.
  await db.exec('UPDATE account_business_connections SET active=false');
}, 60000);
afterAll(async () => { if (db) await db.close(); });

describe('Marketplace posting and discovery through the real server methods and journaled SQL', () => {
  it('rejects bad amount, missing acknowledgment, past expiry, a stranger and a sibling leg from another booking', async () => {
    const base = { tripId: T, legIds: [RET], amountCents: 4500, expiresAt: EXP, acknowledged: true };
    await expect(postMarketplaceListing(ctx(UA), { ...base, amountCents: 0 }, noGeocode)).rejects.toThrow(/total offer amount/);
    await expect(postMarketplaceListing(ctx(UA), { ...base, acknowledged: false }, noGeocode)).rejects.toThrow(/acknowledged/);
    await expect(postMarketplaceListing(ctx(UA), { ...base, expiresAt: '2020-01-01T00:00:00.000Z' }, noGeocode)).rejects.toThrow(/future expiration/);
    await expect(postMarketplaceListing(ctx(UB), base, noGeocode)).rejects.toThrow(/owns this booking/);
    const other = (await legsOf(ONE))[0]!.id;
    await expect(postMarketplaceListing(ctx(UA), { ...base, legIds: [RET, other] }, noGeocode)).rejects.toThrow(/no longer available/);
    expect((await db.query('SELECT 1 FROM marketplace_listings')).rows).toEqual([]);
  });
  it('return-only posting keeps the original leg number, retries to one listing, and is found by an unconnected provider measured from the RETURN pickup', async () => {
    const input = { tripId: T, legIds: [RET], amountCents: 4500, expiresAt: EXP, acknowledged: true };
    const [first, second] = await Promise.all([postMarketplaceListing(ctx(UA), input, noGeocode), postMarketplaceListing(ctx(UA), input, noGeocode)]);
    const third = await postMarketplaceListing(ctx(UA), input, noGeocode);
    expect(first.listingCode).toMatch(/^MKT-\d{6}$/);
    expect(new Set([first.id, second.id, third.id]).size).toBe(1);
    expect(third).toMatchObject({ existing: true, located: true, legNumbers: [2], legCount: 1, amountCents: 4500 });
    expect((await db.query('SELECT 1 FROM marketplace_listings')).rows).toHaveLength(1);
    await expect(postMarketplaceListing(ctx(UA), { ...input, amountCents: 5000 }, noGeocode)).rejects.toThrow(/already posted as MKT-/);
    await expect(postMarketplaceListing(ctx(UA), { ...input, legIds: [OUT, RET] }, noGeocode)).rejects.toThrow(/already posted/);
    // Exact booking times for the offered return leg; the listing must only ever show their windows.
    await db.query("UPDATE trips SET return_pickup_time='08:18',return_dropoff_time='08:47' WHERE id=$1", [T]); await db.query('SELECT reconcile_trip_legs($1)', [T]);
    const feed = await readMarketplace(ctx(UB), B);
    expect(feed).toMatchObject({ radiusMiles: 100, base: 'ok', entitled: true });
    const l = feed.listings.find(x => x.id === first.id)!;
    // 20 miles = return pickup; the outbound origin would be 0 miles.
    expect(l).toMatchObject({ listingCode: first.listingCode, postedBy: 'Sender', postedByMfnId: 'MFN-A-A', tripType: 'round_trip', legNumbers: [2], legCount: 1, bookingLegCount: 2, distanceBand: { min: 20, max: 25 }, amountCents: 4500, expiresAt: expect.stringMatching(/^2031-01-01T00:00:00/) });
    expect(l.legs).toEqual([expect.objectContaining({ number: 2, pickupArea: 'Kissimmee, FL', dropoffArea: 'Orlando, FL', date: '2030-12-15', milesBand: { min: 15, max: 20 },
      pickupWindow: { start: '08:00', end: '09:00', endsNextDay: false, nextDay: false }, dropoffWindow: { start: '08:30', end: '09:30', endsNextDay: false, nextDay: false }, appointmentWindow: null })]);
    // The booking itself keeps its exact values.
    expect((await db.query("SELECT l.start_time::text s,t.return_pickup_time::text p,t.return_dropoff_time::text d FROM trip_schedule_legs l JOIN trips t ON t.id=l.trip_id WHERE l.id=$1", [RET])).rows[0]).toEqual({ s: '08:18:00', p: '08:18:00', d: '08:47:00' });
    expect((await db.query('SELECT leg_miles FROM trips WHERE id=$1', [T])).rows[0]).toEqual({ leg_miles: ['18.2', '18.4'] });
    // Nothing moved, nothing sent, nothing created outside the listing.
    expect((await db.query('SELECT count(*)::int n FROM trip_distributions')).rows[0]).toEqual({ n: 0 });
    expect((await db.query('SELECT count(*)::int n FROM notifications')).rows[0]).toEqual({ n: 0 });
    expect((await db.query('SELECT workspace_id,referral_distribution_id,performing_workspace_id FROM trip_schedule_legs WHERE trip_id=$1', [T])).rows.every((r: any) => r.workspace_id === A && !r.referral_distribution_id && !r.performing_workspace_id)).toBe(true);
    expect((await readMarketplace(ctx(UA), A)).listings.some(x => x.id === first.id)).toBe(false);
    expect((await readMarketplace(ctx(UA), A)).mine).toEqual([expect.objectContaining({ id: first.id, mine: true, located: true, current: true })]);
  });
  it('nonconsecutive Multi Trip legs picked in reverse are stored in booking order with one total, starting at the first selected real pickup', async () => {
    const legs = await legsOf(MULTI); expect(legs).toHaveLength(4);
    const two = legs[1]!.id, four = legs[3]!.id;
    const post = await postMarketplaceListing(ctx(UA), { tripId: MULTI, legIds: [four, two], amountCents: 12000, expiresAt: EXP, acknowledged: true }, noGeocode);
    expect(post).toMatchObject({ legNumbers: [2, 4], legCount: 2, amountCents: 12000, located: true });
    expect((await db.query('SELECT leg_ids,leg_numbers,amount_cents FROM marketplace_listings WHERE id=$1', [post.id])).rows[0]).toEqual({ leg_ids: [two, four], leg_numbers: [2, 4], amount_cents: 12000 });
    const l = (await readMarketplace(ctx(UB), B)).listings.find(x => x.id === post.id)!;
    // Leg 2 starts at the booking drop-off (0 mi); leg 3's pickup (150 mi) and leg 4's pickup (40 mi) are not used.
    expect(l).toMatchObject({ tripType: 'multi_trip', legNumbers: [2, 4], legCount: 2, bookingLegCount: 4, distanceBand: { min: 0, max: 5 }, amountCents: 12000 });
    expect(l.legs.every(x => x.pickupWindow && /^\d\d:[03]0$/.test(x.pickupWindow.start) && x.milesBand === null)).toBe(true);
    expect(l.legs.map(x => [x.number, x.pickupArea, x.dropoffArea])).toEqual([[2, 'Gainesville, FL', 'Lake City, FL'], [4, 'Jacksonville, FL', 'St Augustine, FL']]);
    // Leg 4 alone starts at leg 4's own pickup stop.
    await withdrawMarketplaceListing(ctx(UA), post.id);
    const only4 = await postMarketplaceListing(ctx(UA), { tripId: MULTI, legIds: [four], amountCents: 6000, expiresAt: EXP, acknowledged: true }, noGeocode);
    expect((await readMarketplace(ctx(UB), B)).listings.find(x => x.id === only4.id)).toMatchObject({ legNumbers: [4], distanceBand: { min: 40, max: 45 } });
    await expect(withdrawMarketplaceListing(ctx(UB), only4.id)).rejects.toThrow(/unavailable/);
  });
  it('prospective-provider response carries no patient, street, unit, access code, ZIP, coordinate or sibling leg', async () => {
    const text = JSON.stringify(await readMarketplace(ctx(UB), B));
    // No exact time, leg mileage or base distance: only windows on the half hour and five-mile bands, for both viewers and the poster's own card.
    for (const t of [text, JSON.stringify(await readMarketplace(ctx(UC), C)), JSON.stringify((await readMarketplace(ctx(UA), A)).mine)]) {
      expect(t).not.toMatch(/pickupTime|appointmentTime|estimatedDropoffTime|estimatedMiles|distanceMiles|08:18|08:47|18\.4|18\.2|"\d\d:\d\d:\d\d"/);
      expect([...t.matchAll(/"(?:start|end)":"(\d\d):(\d\d)"/g)].every(m => m[2] === '00' || m[2] === '30')).toBe(true);
      expect([...t.matchAll(/"min":(\d+),"max":(\d+)/g)].every(m => Number(m[1]) % 5 === 0 && Number(m[2]) === Number(m[1]) + 5)).toBe(true);
    }
    expect(text).not.toMatch(/PRIVATE|Synthetic|Passenger|32801|34741|32025|32099|32084|28\.\d{3}|-81\.4|"lat|"lng|latitude|Ocala|leg_ids/i);
    await expect(readMarketplace(ctx(UC), B)).rejects.toThrow(/provider access required/);
    await db.exec('SET ROLE authenticated');
    await expect(db.query('SELECT * FROM marketplace_listings')).rejects.toThrow(/permission denied/);
    await expect(db.query("SELECT * FROM marketplace_first_pickup('00000000-0000-4000-8000-000000000001')")).rejects.toThrow(/permission denied/);
    await db.exec('RESET ROLE');
  });
  it('default 100 miles includes 99.9, excludes beyond; a saved 200 reaches further; settings persist per viewer and stay within 1–200', async () => {
    const near = await postMarketplaceListing(ctx(UA), { tripId: ONE, legIds: [(await legsOf(ONE))[0]!.id], amountCents: 3000, expiresAt: EXP, acknowledged: true }, noGeocode);
    expect((await readMarketplace(ctx(UB), B)).listings.find(x => x.id === near.id)).toMatchObject({ distanceBand: { min: 95, max: 100 }, tripType: 'one_way', legNumbers: [1] });
    await db.query('UPDATE trips SET pickup_lat=$2 WHERE id=$1', [ONE, north(100.2)]);
    expect((await readMarketplace(ctx(UB), B)).listings.some(x => x.id === near.id)).toBe(false);
    await db.query('UPDATE trips SET pickup_lat=$2 WHERE id=$1', [ONE, north(199.5)]);
    await expect(saveMarketplaceRadius(ctx(UB), B, 201)).rejects.toThrow(/1 to 200/);
    await expect(saveMarketplaceRadius(ctx(UC), B, 150)).rejects.toThrow(/provider access required/);
    expect(await saveMarketplaceRadius(ctx(UB), B, 200)).toEqual({ radiusMiles: 200 });
    const wide = await readMarketplace(ctx(UB), B);
    expect(wide.radiusMiles).toBe(200);
    expect(wide.listings.find(x => x.id === near.id)).toMatchObject({ distanceBand: { min: 195, max: 200 } });
    expect(wide.listings.map(x => x.distanceBand!.min)).toEqual([...wide.listings.map(x => x.distanceBand!.min)].sort((a, b) => a - b));
    // C keeps its own default and does not see what is 199.5 miles away.
    const c = await readMarketplace(ctx(UC), C);
    expect(c.radiusMiles).toBe(100);
    expect(c.listings.some(x => x.id === near.id)).toBe(false);
    await db.query('UPDATE trips SET pickup_lat=$2 WHERE id=$1', [ONE, north(200.4)]);
    expect((await readMarketplace(ctx(UB), B)).listings.some(x => x.id === near.id)).toBe(false);
    await saveMarketplaceRadius(ctx(UB), B, 25);
    const narrow = await readMarketplace(ctx(UB), B);
    expect(narrow.listings.every(x => !!x.distanceBand && x.distanceBand.min < 25)).toBe(true);
    await saveMarketplaceRadius(ctx(UB), B, 100);
  });
  it('a pickup that cannot be located is posted with an actionable message and stays out of results until its own address is located', async () => {
    const leg = (await legsOf(NOLOC))[0]!.id, input = { tripId: NOLOC, legIds: [leg], amountCents: 2500, expiresAt: EXP, acknowledged: true };
    const failed = await postMarketplaceListing(ctx(UA), input, noGeocode);
    expect(failed).toMatchObject({ located: false, message: UNLOCATED_MESSAGE });
    expect((await readMarketplace(ctx(UB), B)).listings.some(x => x.id === failed.id)).toBe(false);
    expect((await readMarketplace(ctx(UA), A)).mine.find(x => x.id === failed.id)).toMatchObject({ located: false });
    const asked: string[] = [];
    const retry = await postMarketplaceListing(ctx(UA), input, { admin, geocode: async a => { asked.push(a); return { lat: north(10), lng: -81.4 }; } });
    expect(asked).toEqual(['404 UNKNOWN PRIVATE, Nowhere, FL']);
    expect(retry).toMatchObject({ id: failed.id, existing: true, located: true });
    expect((await readMarketplace(ctx(UB), B)).listings.find(x => x.id === failed.id)).toMatchObject({ distanceBand: { min: 10, max: 15 } });
    // Editing the pickup address invalidates the located point instead of reusing it for a different place.
    await db.query("UPDATE trips SET pickup_address='500 MOVED PRIVATE' WHERE id=$1", [NOLOC]); await db.query('SELECT reconcile_trip_legs($1)', [NOLOC]);
    expect((await readMarketplace(ctx(UB), B)).listings.some(x => x.id === failed.id)).toBe(false);
  });
  it('viewer without a usable base gets a base state, not a false empty list; ineligible, expired, withdrawn and referred listings disappear', async () => {
    await db.query('UPDATE provider_network_profiles SET service_base_lat=NULL WHERE workspace_id=$1', [C]);
    expect(await readMarketplace(ctx(UC), C)).toMatchObject({ base: 'missing', listings: [] });
    await db.query('UPDATE provider_network_profiles SET service_base_lat=28.5,service_base_verified_at=NULL WHERE workspace_id=$1', [C]);
    expect(await readMarketplace(ctx(UC), C)).toMatchObject({ base: 'unverified', listings: [] });
    await db.query('UPDATE provider_network_profiles SET service_base_verified_at=now() WHERE workspace_id=$1', [C]);
    const before = (await readMarketplace(ctx(UC), C)).listings; expect(before.length).toBeGreaterThan(0);
    const ret = before.find(x => x.legNumbers.join() === '2' && x.tripType === 'round_trip')!;
    await db.query('UPDATE marketplace_listings SET expires_at=now()-interval \'1 minute\' WHERE id=$1', [ret.id]);
    expect((await readMarketplace(ctx(UC), C)).listings.some(x => x.id === ret.id)).toBe(false);
    await db.query('UPDATE marketplace_listings SET expires_at=$2 WHERE id=$1', [ret.id, EXP]);
    await db.query('UPDATE trip_schedule_legs SET referral_distribution_id=gen_random_uuid() WHERE id=$1', [RET]);
    expect((await readMarketplace(ctx(UC), C)).listings.some(x => x.id === ret.id)).toBe(false);
    await db.query('UPDATE trip_schedule_legs SET referral_distribution_id=NULL WHERE id=$1', [RET]);
    await db.query('UPDATE workspaces SET is_test_account=true WHERE id=$1', [A]);
    expect((await readMarketplace(ctx(UC), C)).listings).toEqual([]);
    await db.query('UPDATE workspaces SET is_test_account=false WHERE id=$1', [A]);
    await expect(db.query('UPDATE marketplace_listings SET amount_cents=1 WHERE id=$1', [ret.id])).rejects.toThrow(/immutable/);
  });
  it('windows anchor on the preceding half hour, roll over midnight, and stay honest about missing data — database and screen agree', async () => {
    const sql = async (t: string | null, after: string | null = null) => (await db.query<{ w: any }>('SELECT public.marketplace_time_window($1,$2) w', [t, after])).rows[0]!.w;
    for (const [t, after] of [['08:18', null], ['08:47', '08:18'], ['08:30:00', null], ['23:40', null], ['00:10', '23:40'], ['23:00', null], ['00:00', null], [null, null], ['', null], ['soon', null]] as const)
      expect(await sql(t, after)).toEqual(timeWindow(t, after));
    expect(windowLabel(timeWindow('08:18'))).toBe('8:00–9:00 AM');
    expect(windowLabel(timeWindow('08:47', '08:18'))).toBe('8:30–9:30 AM');
    expect(windowLabel(timeWindow('11:45'))).toBe('11:30 AM–12:30 PM');
    expect(timeWindow('23:40')).toEqual({ start: '23:30', end: '00:30', endsNextDay: true, nextDay: false });
    expect(windowLabel(timeWindow('23:40'))).toBe('11:30 PM–12:30 AM (ends next day)');
    expect(windowLabel(timeWindow('00:10', '23:40'))).toBe('12:00–1:00 AM next day');
    expect(windowLabel(timeWindow(null))).toBe('Time not recorded');
    const band = async (m: number | null) => (await db.query<{ b: any }>('SELECT public.marketplace_miles_band($1::numeric) b', [m])).rows[0]!.b;
    for (const m of [12.4, 0, 4.96, 14.94, 15, 99.9, 199.5, null]) expect(await band(m)).toEqual(milesBand(m));
    expect(bandLabel(milesBand(12.4))).toBe('10–15 mi');
    expect(bandLabel(milesBand(15))).toBe('15–20 mi');
    expect(bandLabel(milesBand(null))).toBe('Not recorded');
    await db.exec('SET ROLE authenticated');
    await expect(db.query("SELECT public.marketplace_listing_card('00000000-0000-4000-8000-000000000001',1)")).rejects.toThrow(/permission denied/);
    await db.exec('RESET ROLE');
  });
});
