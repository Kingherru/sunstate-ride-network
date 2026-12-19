import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LICENSE_UNAVAILABLE, licenseStateValue, openOwnLicense, type OwnLicenseFile } from '../src/lib/driver-license';
import { deliveryRequestSchema, rideRequestSchema } from '../src/lib/request-schemas';
import { patientBooking } from '../src/lib/patient-itinerary';

// Synthetic records only. The SQL under test is read verbatim from the journaled migration.
const sql = readFileSync('drizzle/migrations/0194_main_endpoint_parts_license_state.sql', 'utf8');
const pick = (re: RegExp) => { const x = sql.match(re)?.[0]; if (!x) throw new Error('statement not found: ' + re); return x; };
const db = new PGlite(), id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const ws = id(1), ws2 = id(2), userA = id(11), userB = id(12), drvA = id(21), drvB = id(22), drvA2 = id(23), doc1 = id(31), doc2 = id(32), docB = id(33);
const root = async (q: string) => { await db.exec('RESET ROLE'); await db.exec(q); await db.exec('SET ROLE authenticated'); };
const mine = async (u: string) => { await db.exec(`SELECT set_config('test.uid','${u}',false)`); return (await db.query<any>('SELECT * FROM my_driver_license() ORDER BY driver_id')).rows; };
const lookup = async (user: string, driver: string, document: string): Promise<OwnLicenseFile | null> => { await db.exec('RESET ROLE;SET ROLE service_role'); try { return (await db.query<OwnLicenseFile>('SELECT * FROM driver_own_license_file($1,$2,$3)', [user, driver, document])).rows[0] ?? null; } finally { await db.exec('RESET ROLE;SET ROLE authenticated'); } };
const signed: string[] = [];
const deps = { lookup, sign: async (p: string) => { signed.push(p); return `https://signed.invalid/${p}?60s`; }, dropbox: async (f: OwnLicenseFile) => ({ base64: '', contentType: f.content_type, fileName: f.file_name }) };
const open = (userId: string | null, driverId: string, documentId: string) => openOwnLicense(deps, { userId, driverId, documentId });

beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA public,auth TO authenticated,anon,service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TABLE drivers(id uuid,workspace_id uuid,user_id uuid,license_state text CHECK (license_state ~ '^[A-Z]{2}$'));
CREATE TABLE driver_account_links(driver_id uuid,workspace_id uuid,user_id uuid,status text);
CREATE TABLE driver_employee_documents(id uuid,driver_id uuid,workspace_id uuid,file_name text,storage_path text,content_type text,created_at timestamptz);
INSERT INTO drivers VALUES('${drvA}','${ws}','${userA}','FL'),('${drvB}','${ws}','${userB}',NULL),('${drvA2}','${ws2}','${userA}','GA');
INSERT INTO driver_account_links VALUES('${drvA}','${ws}','${userA}','connected'),('${drvB}','${ws}','${userB}','connected'),('${drvA2}','${ws2}','${userA}','revoked');
INSERT INTO driver_employee_documents VALUES('${doc1}','${drvA}','${ws}','license-2025.pdf','${drvA}/old.pdf','application/pdf','2025-01-01'),('${docB}','${drvB}','${ws}','b.pdf','${drvB}/b.pdf','application/pdf','2025-01-01');`);
  await db.exec(pick(/CREATE FUNCTION public\.my_driver_license[\s\S]*?\$\$;/)); await db.exec(pick(/REVOKE ALL ON FUNCTION public\.my_driver_license[^;]*;/)); await db.exec(pick(/GRANT EXECUTE ON FUNCTION public\.my_driver_license[^;]*;/));
  await db.exec(pick(/CREATE FUNCTION public\.driver_own_license_file[\s\S]*?\$\$;/)); await db.exec(pick(/REVOKE ALL ON FUNCTION public\.driver_own_license_file[^;]*;/)); await db.exec(pick(/GRANT EXECUTE ON FUNCTION public\.driver_own_license_file[^;]*;/));
  await db.exec('SET ROLE authenticated');
}, 60000);
afterAll(async () => { await db.close(); });

it('Fleet issuing state accepts a real code, keeps blank as not recorded and refuses anything else', () => {
  expect(licenseStateValue(' fl ')).toBe('FL'); expect(licenseStateValue('')).toBeNull(); expect(licenseStateValue(null)).toBeNull();
  expect(() => licenseStateValue('ZZ')).toThrow(); expect(() => licenseStateValue('Florida')).toThrow();
});
it('a connected driver sees only their own state and current file; a former connection, another driver and signed-out visitors get nothing', async () => {
  expect(await mine(userA)).toEqual([{ driver_id: drvA, license_state: 'FL', license_file_id: doc1, license_file_name: 'license-2025.pdf' }]); // the revoked second provider is absent
  expect(await mine(userB)).toEqual([{ driver_id: drvB, license_state: null, license_file_id: docB, license_file_name: 'b.pdf' }]); // historical record without a state
  await db.exec('RESET ROLE;SET ROLE anon'); await expect(db.query('SELECT * FROM my_driver_license()')).rejects.toThrow('permission denied'); await db.exec('RESET ROLE;SET ROLE authenticated');
  await expect(db.query('SELECT * FROM driver_own_license_file($1,$2,$3)', [userA, drvA, doc1])).rejects.toThrow('permission denied'); // signed-in callers can never read a path
});
it('the file opens only for the exact current document of the caller\'s own connected record, through a short-lived link', async () => {
  expect(await open(userA, drvA, doc1)).toEqual({ url: `https://signed.invalid/${drvA}/old.pdf?60s` });
  for (const [u, d, f] of [[userB, drvA, doc1], [userA, drvB, docB], [userA, drvA, docB], [userA, drvA2, doc1], [null, drvA, doc1]] as const) await expect(open(u, d, f)).rejects.toThrow(LICENSE_UNAVAILABLE);
  expect(signed).toEqual([`${drvA}/old.pdf`]); // refusals never reach storage
});
it('a replaced file becomes the only one that opens; removing the file or the connection ends access at once', async () => {
  await root(`INSERT INTO driver_employee_documents VALUES('${doc2}','${drvA}','${ws}','license-2027.pdf','${drvA}/new.pdf','application/pdf','2026-12-01')`);
  expect((await mine(userA))[0]).toMatchObject({ license_file_id: doc2, license_file_name: 'license-2027.pdf' });
  expect(await open(userA, drvA, doc2)).toEqual({ url: `https://signed.invalid/${drvA}/new.pdf?60s` });
  await expect(open(userA, drvA, doc1)).rejects.toThrow(LICENSE_UNAVAILABLE); // the earlier file is no longer the driver's current record
  await root(`UPDATE driver_account_links SET status='revoked' WHERE driver_id='${drvA}'`);
  expect(await mine(userA)).toEqual([]); await expect(open(userA, drvA, doc2)).rejects.toThrow(LICENSE_UNAVAILABLE);
  await root(`UPDATE driver_account_links SET status='connected' WHERE driver_id='${drvA}';DELETE FROM driver_employee_documents WHERE driver_id='${drvA}'`);
  expect((await mine(userA))[0]).toMatchObject({ license_state: 'FL', license_file_id: null, license_file_name: null }); await expect(open(userA, drvA, doc2)).rejects.toThrow(LICENSE_UNAVAILABLE);
});

const trip = { patientFirstName: 'Test', patientLastName: 'Rider', patientPhone: '5555555555', pickupAddress: '10 Home St', pickupCity: 'Tampa', pickupState: 'FL', pickupZip: '33602', pickupDate: '2027-01-05', pickupTime: '09:00', dropoffAddress: '90 Clinic Rd', dropoffCity: 'Brandon', dropoffState: 'FL', dropoffZip: '33511', transportType: 'ambulatory' };
it('the shared passenger form keeps the four main-trip parts through validation, and a saved draft that never had them still validates', () => {
  const withParts = rideRequestSchema.safeParse({ ...trip, pickupAddressDetails: 'Side entrance', pickupUnit: ' Apt 12 ', pickupAccessCode: 'P-1001', dropoffUnit: 'Suite 300', dropoffAccessCode: 'D-2002' });
  expect(withParts.success, JSON.stringify(withParts.error?.issues)).toBe(true);
  expect(withParts.data).toMatchObject({ pickupAddressDetails: 'Side entrance', pickupUnit: 'Apt 12', pickupAccessCode: 'P-1001', dropoffUnit: 'Suite 300', dropoffAccessCode: 'D-2002' });
  const reopened = rideRequestSchema.safeParse(JSON.parse(JSON.stringify(withParts.data))); // draft JSON save and reopen
  expect(reopened.data).toMatchObject({ pickupUnit: 'Apt 12', dropoffAccessCode: 'D-2002' });
  const legacy = rideRequestSchema.safeParse(trip); expect(legacy.success).toBe(true); expect(legacy.data?.pickupUnit).toBeUndefined();
  expect(rideRequestSchema.safeParse({ ...trip, pickupAccessCode: 'x'.repeat(41) }).success).toBe(false);
  expect(Object.keys((deliveryRequestSchema as any).shape ?? {})).not.toContain('pickupAccessCode'); // Medical Delivery is unchanged
});
it('the authorized itinerary shows each endpoint with its own unit and code, and older bookings read as before', () => {
  const row = { id: 't1', trip_kind: 'passenger', status: 'Confirmed', pickup_date: '2027-01-05', pickup_time: '09:00', pickup_timezone: 'America/New_York', pickup_address: '10 Home St', pickup_city: 'Tampa', pickup_state: 'FL', pickup_zip: '33602', dropoff_address: '90 Clinic Rd', dropoff_city: 'Brandon', dropoff_state: 'FL', dropoff_zip: '33511', round_trip: true, return_date: '2027-01-05', return_pickup_time: '11:00', additional_stops: [] };
  const b = patientBooking({ ...row, pickup_address_details: 'Side entrance', pickup_unit: 'Apt 12', pickup_access_code: 'P-1001', dropoff_unit: 'Suite 300', dropoff_access_code: 'D-2002' });
  expect(b.legs).toHaveLength(2);
  expect(b.legs[0]?.pickup).toMatchObject({ unit: 'Apt 12', code: 'P-1001' }); expect(b.legs[0]?.dropoff).toMatchObject({ unit: 'Suite 300', code: 'D-2002' });
  expect(b.legs[1]?.pickup).toMatchObject({ street: '90 Clinic Rd', unit: 'Suite 300', code: 'D-2002' }); expect(b.legs[1]?.dropoff).toMatchObject({ street: '10 Home St', unit: 'Apt 12', code: 'P-1001' });
  const old = patientBooking({ ...row, pickup_address_details: 'Side entrance' });
  expect(old.legs[0]?.pickup).toMatchObject({ unit: 'Side entrance', code: '' }); expect(old.legs[0]?.dropoff).toMatchObject({ unit: '', code: '' });
});
