import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { endpointLines, withLegEndpoints, type DriverLeg } from '../src/lib/driver-portal';
import { additionalStopSchema } from '../src/lib/request-schemas';
// Journaled SQL against synthetic bookings only: which stored endpoint parts each signed-in driver receives.
const journaled = readdirSync('drizzle/migrations').find(f => /^\d+_.*driver_leg_endpoints/.test(f)), sqlFile = journaled ? `drizzle/migrations/${journaled}` : process.env['ENDPOINTS_SQL']!;
const db = new PGlite(), ws = '00000000-0000-4000-8000-000000000001';
const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b1', dA = '00000000-0000-4000-8000-0000000000a2', dB = '00000000-0000-4000-8000-0000000000b2';
const round = '00000000-0000-4000-8000-0000000000c1', multi = '00000000-0000-4000-8000-0000000000c2';
const leg = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const as = async (id: string) => { await db.exec(`SELECT set_config('test.uid','${id}',false)`); };
const mine = async (id: string) => { await as(id); return (await db.query<any>("SELECT * FROM my_driver_leg_endpoints('2026-12-20','2026-12-26') ORDER BY leg_id")).rows; };
const root = async (sql: string) => { await db.exec('RESET ROLE'); await db.exec(sql); await db.exec('SET ROLE authenticated'); };
beforeAll(async () => {
  const src = readFileSync('drizzle/migrations/0178_directed_multi_leg_referrals.sql', 'utf8'), fn = src.match(/CREATE FUNCTION public\.network_referral_address[\s\S]*?\$\$;/)?.[0];
  if (!fn) throw new Error('address helper not found');
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TABLE drivers(id uuid,workspace_id uuid,user_id uuid);CREATE TABLE driver_account_links(driver_id uuid,workspace_id uuid,user_id uuid,status text);
CREATE TABLE trips(id uuid,status text,additional_stops jsonb,pickup_state text,pickup_zip text,dropoff_state text,dropoff_zip text,pickup_address_details text,return_pickup_suite text,return_pickup_building text);
CREATE TABLE trip_schedule_legs(id uuid,trip_id uuid,leg_key text,sequence int,leg_date date,driver_id uuid,from_address text,from_city text,to_address text,to_city text,status text,retired_at timestamptz);
CREATE FUNCTION public.vehicle_media_access(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
${fn}
INSERT INTO drivers VALUES('${dA}','${ws}','${A}'),('${dB}','${ws}','${B}');INSERT INTO driver_account_links VALUES('${dA}','${ws}','${A}','connected'),('${dB}','${ws}','${B}','connected');
INSERT INTO trips VALUES('${round}','booked','[]','FL','33602','FL','33511','Apt 4B',  'Suite 210','Medical Arts B'),
 ('${multi}','booked','[{"address":"200 Stop One","city":"Brandon","state":"FL","zip":"33510","unit":"Unit 9","accessCode":"#4417"},{"address":"300 Stop Two","city":"Riverview","state":"FL","zip":"33578"},{"address":"400 Stop Three","city":"Lithia","state":"FL","zip":"33547","unit":"Suite C","accessCode":"7788"}]','FL','33602','FL','33511','Front desk',NULL,NULL);
INSERT INTO trip_schedule_legs VALUES
 ('${leg(1)}','${round}','outbound',0,'2026-12-21','${dB}','10 Home St','Tampa','90 Clinic Rd','Brandon','scheduled',NULL),
 ('${leg(2)}','${round}','return',1,'2026-12-21','${dA}','90 Clinic Rd','Brandon','10 Home St','Tampa','scheduled',NULL),
 ('${leg(3)}','${multi}','outbound',0,'2026-12-22','${dB}','10 Home St','Tampa','90 Clinic Rd','Brandon','scheduled',NULL),
 ('${leg(4)}','${multi}','stop_0',1,'2026-12-22','${dA}','90 Clinic Rd','Brandon','200 Stop One','Brandon','scheduled',NULL),
 ('${leg(5)}','${multi}','stop_1',2,'2026-12-22','${dB}','200 Stop One','Brandon','300 Stop Two','Riverview','scheduled',NULL),
 ('${leg(6)}','${multi}','stop_2',3,'2026-12-23','${dA}','300 Stop Two','Riverview','400 Stop Three','Lithia','scheduled',NULL);`);
  await db.exec(readFileSync(sqlFile, 'utf8'));
  // 0194: main-trip unit and entry codes. Only the statements this fixture has tables for are loaded, verbatim from the journaled file.
  const m194 = readFileSync('drizzle/migrations/0194_main_endpoint_parts_license_state.sql', 'utf8');
  const pick = (re: RegExp) => { const x = m194.match(re)?.[0]; if (!x) throw new Error('0194 statement not found: ' + re); return x; };
  await db.exec('ALTER TABLE trips ADD pickup_unit text,ADD pickup_access_code text,ADD dropoff_unit text,ADD dropoff_access_code text,ADD ride_request_id uuid;CREATE TABLE ride_requests(id uuid,pickup_unit text,pickup_access_code text,dropoff_unit text,dropoff_access_code text);');
  await db.exec(pick(/CREATE FUNCTION public\.trips_copy_endpoint_parts[\s\S]*?END \$\$;/)); await db.exec(pick(/CREATE TRIGGER trips_copy_endpoint_parts[^;]*;/));
  await db.exec(pick(/CREATE FUNCTION public\.leg_endpoint_parts[\s\S]*?\$\$;/)); await db.exec(pick(/CREATE OR REPLACE FUNCTION public\.my_driver_leg_endpoints[\s\S]*?\$\$;/));
  await db.exec('GRANT EXECUTE ON FUNCTION public.leg_endpoint_parts(public.trips,text,integer,boolean,jsonb) TO authenticated;SET ROLE authenticated');
}, 60000);
afterAll(async () => { await db.close(); });

it('a return-only driver receives only the return leg, with the return suite and building and no outbound-only details', async () => {
  const rows = (await mine(A)).filter(r => r.leg_id === leg(2) || r.leg_id === leg(1));
  expect(rows.map(r => r.leg_id)).toEqual([leg(2)]);
  expect(rows[0].pickup).toEqual({ street: '90 Clinic Rd', city: 'Brandon', state: 'FL', zip: '33511', unit: 'Suite 210', building: 'Medical Arts B', accessCode: null });
  expect(rows[0].dropoff).toMatchObject({ street: '10 Home St', state: 'FL', zip: '33602', unit: 'Apt 4B' });
});
it('on a Multi Trip each driver receives only their own legs; sibling stops and their entry codes never appear', async () => {
  const a = (await mine(A)).filter(r => [leg(3), leg(4), leg(5), leg(6)].includes(r.leg_id)), b = (await mine(B)).filter(r => [leg(3), leg(4), leg(5), leg(6)].includes(r.leg_id));
  expect(a.map(r => r.leg_id)).toEqual([leg(4), leg(6)]); expect(b.map(r => r.leg_id)).toEqual([leg(3), leg(5)]);
  expect(a[0].pickup).toMatchObject({ street: '90 Clinic Rd', zip: '33511', unit: null, accessCode: null });
  expect(a[0].dropoff).toMatchObject({ street: '200 Stop One', unit: 'Unit 9', accessCode: '#4417', zip: '33510' });
  expect(a[1].pickup).toMatchObject({ street: '300 Stop Two', unit: null, accessCode: null, zip: '33578' });
  expect(a[1].dropoff).toMatchObject({ street: '400 Stop Three', unit: 'Suite C', accessCode: '7788' });
  expect(JSON.stringify(a)).not.toContain('Front desk');
  expect(JSON.stringify(b.find(r => r.leg_id === leg(3)))).not.toMatch(/4417|7788/); // the first leg never reaches a later stop
  expect(JSON.stringify(b.find(r => r.leg_id === leg(5)))).toContain('#4417'); expect(JSON.stringify(b)).not.toContain('7788');
});
const later = async (id: string) => { await as(id); return (await db.query<any>("SELECT * FROM my_driver_leg_endpoints('2027-01-04','2027-01-06') ORDER BY leg_id")).rows; };
it('main-trip unit and entry codes convert from the request and reach only the driver of that leg; older trips read as before', async () => {
  const req = '00000000-0000-4000-8000-0000000000e1', trip = '00000000-0000-4000-8000-0000000000e2', plain = '00000000-0000-4000-8000-0000000000e3';
  await root(`INSERT INTO ride_requests VALUES('${req}','Apt 12','P-1001','Suite 300','D-2002');
   INSERT INTO trips(id,status,additional_stops,pickup_state,pickup_zip,dropoff_state,dropoff_zip,pickup_address_details,ride_request_id) VALUES('${trip}','booked','[{"address":"200 Stop One","city":"Brandon","unit":"Unit 9","accessCode":"S-3003"}]','FL','33602','FL','33511','Side entrance','${req}'),('${plain}','booked','[]','FL','33602','FL','33511','Old note',NULL);
   INSERT INTO trip_schedule_legs VALUES('${leg(21)}','${trip}','outbound',0,'2027-01-05','${dB}','10 Home St','Tampa','90 Clinic Rd','Brandon','scheduled',NULL),
    ('${leg(22)}','${trip}','stop_0',1,'2027-01-05','${dA}','90 Clinic Rd','Brandon','200 Stop One','Brandon','scheduled',NULL),
    ('${leg(23)}','${trip}','return',2,'2027-01-05','${dA}','200 Stop One','Brandon','10 Home St','Tampa','scheduled',NULL),
    ('${leg(24)}','${plain}','outbound',0,'2027-01-05','${dA}','10 Home St','Tampa','90 Clinic Rd','Brandon','scheduled',NULL)`);
  await db.exec('RESET ROLE'); const saved = (await db.query<any>(`SELECT pickup_unit,pickup_access_code,dropoff_unit,dropoff_access_code FROM trips WHERE id='${trip}'`)).rows[0]; await db.exec('SET ROLE authenticated');
  expect(saved).toEqual({ pickup_unit: 'Apt 12', pickup_access_code: 'P-1001', dropoff_unit: 'Suite 300', dropoff_access_code: 'D-2002' }); // request -> trip conversion
  const b = (await later(B)).find(r => r.leg_id === leg(21)), a = await later(A), a22 = a.find(r => r.leg_id === leg(22)), a23 = a.find(r => r.leg_id === leg(23)), old = a.find(r => r.leg_id === leg(24));
  expect(b.pickup).toMatchObject({ unit: 'Apt 12', building: 'Side entrance', accessCode: 'P-1001' }); expect(b.dropoff).toMatchObject({ unit: 'Suite 300', accessCode: 'D-2002' });
  expect(JSON.stringify(b)).not.toContain('S-3003'); // outbound driver never receives the later stop's code
  expect(a22.pickup).toMatchObject({ street: '90 Clinic Rd', unit: 'Suite 300', accessCode: 'D-2002' }); expect(a22.dropoff).toMatchObject({ unit: 'Unit 9', accessCode: 'S-3003' });
  expect(JSON.stringify(a22)).not.toContain('P-1001'); // a middle-leg driver never receives the home entry code
  expect(a23.dropoff).toMatchObject({ street: '10 Home St', unit: 'Apt 12', accessCode: 'P-1001' }); // the return driver gets the home end of their own leg
  expect(old.pickup).toMatchObject({ unit: 'Old note', building: null, accessCode: null }); expect(old.dropoff).toMatchObject({ unit: null, accessCode: null });
  await root(`UPDATE trip_schedule_legs SET driver_id='${dB}' WHERE id='${leg(23)}'`); expect(JSON.stringify(await later(A))).not.toContain('P-1001');
});
it('reassignment, cancellation, retirement and disconnection remove the parts at once; signed-out callers are refused', async () => {
  await root(`UPDATE trip_schedule_legs SET driver_id='${dB}' WHERE id='${leg(4)}'`);
  expect((await mine(A)).map(r => r.leg_id)).toEqual([leg(2), leg(6)]); expect(JSON.stringify(await mine(A))).not.toContain('#4417');
  await root(`UPDATE trip_schedule_legs SET status='canceled' WHERE id='${leg(6)}';UPDATE trip_schedule_legs SET retired_at=now() WHERE id='${leg(2)}'`);
  expect(await mine(A)).toEqual([]);
  await root(`UPDATE driver_account_links SET status='revoked' WHERE driver_id='${dB}'`); expect(await mine(B)).toEqual([]);
  await db.exec('RESET ROLE;SET ROLE anon'); await expect(db.query("SELECT * FROM my_driver_leg_endpoints('2026-12-20','2026-12-26')")).rejects.toThrow('permission denied'); await db.exec('RESET ROLE;SET ROLE authenticated');
});
it('parts attach only to a live assignment on screen and stops accept optional unit and entry code', () => {
  const base = { id: 'x', trip_id: 't', leg_key: 'return', leg_date: '2026-12-21', start_time: null, end_time: null, status: 'scheduled', completed_at: null, payout_cents: null, payout_kind: null, from_address: 'A', from_city: 'Tampa', to_address: 'B', to_city: 'Brandon', patient: null, provider_name: null, driver_id: 'd' } as DriverLeg;
  const parts = { street: 'A', city: 'Tampa', state: 'FL', zip: '33602', unit: '4B', building: null, accessCode: '1234' };
  const rows = [{ leg_id: 'x', pickup: parts, dropoff: null }];
  expect(withLegEndpoints([base], rows)[0]?.from_parts).toEqual(parts);
  expect(withLegEndpoints([{ ...base, response_status: 'fulfilled' }], rows)[0]?.from_parts).toBeUndefined();
  expect(withLegEndpoints([{ ...base, to_address: null }], rows)[0]?.from_parts).toBeUndefined();
  expect(endpointLines('A', 'Tampa', parts)).toEqual(['A, Unit 4B', 'Tampa, FL 33602', 'Access code 1234']);
  expect(endpointLines('A', 'Tampa', null)).toEqual(['A', 'Tampa']);
  expect(additionalStopSchema.parse({ address: '200 Stop One', city: 'Brandon', unit: ' Unit 9 ', accessCode: '#4417' })).toMatchObject({ unit: 'Unit 9', accessCode: '#4417' });
  expect(additionalStopSchema.parse({ address: '200 Stop One', city: 'Brandon' })).not.toHaveProperty('accessCode');
});
