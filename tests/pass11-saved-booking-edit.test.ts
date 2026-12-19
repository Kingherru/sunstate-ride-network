import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { changedFieldPatch, endpointPartsForm } from '../src/lib/trip-endpoint-parts';
import { rideRequestSchema } from '../src/lib/request-schemas';

// Synthetic records only; SQL is read verbatim from the journaled migrations.
const m178 = readFileSync('drizzle/migrations/0178_directed_multi_leg_referrals.sql', 'utf8'), m194 = readFileSync('drizzle/migrations/0194_main_endpoint_parts_license_state.sql', 'utf8'), m195 = readFileSync('drizzle/migrations/0195_admin_request_edit_endpoint_parts.sql', 'utf8');
const pick = (src: string, re: RegExp) => { const x = src.match(re)?.[0]; if (!x) throw new Error('statement not found: ' + re); return x; };
const db = new PGlite(), id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const admin = id(1), req = id(10), delivery = id(11), trip = id(20), dist = id(30);
const saved = async (r: string) => (await db.query<any>('SELECT pickup_address_details,pickup_unit,pickup_access_code,dropoff_unit,dropoff_access_code,special_instructions FROM ride_requests WHERE id=$1', [r])).rows[0];
const edit = (r: string, patch: Record<string, unknown>) => db.query('SELECT admin_request_action($1,$2,NULL,$3::jsonb)', [r, 'edit', JSON.stringify(patch)]);
const legs = async (priv: boolean) => (await db.query<any>('SELECT network_referral_legs($1,$2) AS j', [dist, priv])).rows[0].j as any[];

beforeAll(async () => {
  await db.exec(`CREATE SCHEMA auth;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TYPE trip_kind AS ENUM('passenger','medical_delivery');
CREATE FUNCTION admin_can(text,text) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.admin',true)='yes'$$;
CREATE FUNCTION admin_can_account(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
CREATE TABLE user_profiles(user_id uuid,mfn_id text);
CREATE TABLE request_status_events(ride_request_id uuid,actor_user_id uuid,actor_mfn_id text,action text,from_state text,to_state text,note text);
CREATE TABLE ride_requests(id uuid,workspace_id uuid,deactivated_at timestamptz,lifecycle_state text,trip_kind trip_kind,transport_type text,pickup_address text,pickup_address_details text,pickup_city text,pickup_zip text,dropoff_address text,dropoff_city text,dropoff_zip text,pickup_date date,pickup_time text,appointment_time text,patient_phone text,patient_email text,special_instructions text,delivery_instructions text,mobility_notes text,
 pickup_unit text CHECK (char_length(pickup_unit)<=60),pickup_access_code text CHECK (char_length(pickup_access_code)<=40),dropoff_unit text CHECK (char_length(dropoff_unit)<=60),dropoff_access_code text CHECK (char_length(dropoff_access_code)<=40));
CREATE TABLE trips(id uuid,ride_request_id uuid,additional_stops jsonb,appointment_time time,return_dropoff_time time,leg_miles numeric[],distance_miles numeric,estimated_miles numeric,pickup_state text,pickup_zip text,dropoff_state text,dropoff_zip text,pickup_address_details text,return_pickup_suite text,return_pickup_building text,pickup_unit text,pickup_access_code text,dropoff_unit text,dropoff_access_code text);
CREATE TABLE trip_schedule_legs(id uuid,trip_id uuid,leg_key text,sequence int,leg_date date,start_time time,end_time time,from_address text,from_city text,to_address text,to_city text,retired_at timestamptz);
CREATE TABLE trip_distributions(id uuid,trip_id uuid,leg_ids uuid[]);
INSERT INTO ride_requests(id,lifecycle_state,trip_kind,transport_type,pickup_address,pickup_address_details,special_instructions,pickup_unit,pickup_access_code,dropoff_unit,dropoff_access_code) VALUES
 ('${req}','submitted','passenger','ambulatory','10 Home St','Side entrance','Call on arrival','Apt 12','P-1001','Suite 300','D-2002'),
 ('${delivery}','submitted','medical_delivery','delivery','1 Lab Way',NULL,NULL,NULL,NULL,NULL,NULL);`);
  await db.exec(pick(m178, /CREATE FUNCTION public\.network_referral_address[\s\S]*?\$\$;/));
  await db.exec(pick(m194, /CREATE FUNCTION public\.trips_copy_endpoint_parts[\s\S]*?END \$\$;/)); await db.exec(pick(m194, /CREATE TRIGGER trips_copy_endpoint_parts[^;]*;/));
  await db.exec(pick(m194, /CREATE FUNCTION public\.leg_endpoint_parts[\s\S]*?\$\$;/)); await db.exec(pick(m194, /CREATE OR REPLACE FUNCTION public\.network_referral_legs[\s\S]*?\$function\$;/));
  await db.exec(m195);
  await db.exec(`INSERT INTO trips(id,ride_request_id,additional_stops,pickup_state,pickup_zip,dropoff_state,dropoff_zip,pickup_address_details) VALUES('${trip}','${req}','[]','FL','33602','FL','33511','Side entrance');
INSERT INTO trip_schedule_legs VALUES('${id(41)}','${trip}','outbound',0,'2027-01-05','09:00','09:40','10 Home St','Tampa','90 Clinic Rd','Brandon',NULL),('${id(42)}','${trip}','return',1,'2027-01-05','11:00','11:40','90 Clinic Rd','Brandon','10 Home St','Tampa',NULL);
INSERT INTO trip_distributions VALUES('${dist}','${trip}',ARRAY['${id(42)}']::uuid[]);SELECT set_config('test.uid','${admin}',false),set_config('test.admin','yes',false);`);
}, 60000);
afterAll(async () => { await db.close(); });

it('reservation edit sends only what changed, clears a deliberately emptied field and leaves the pickup details line alone', () => {
  const row = { pickup_address: '10 Home St', pickup_address_details: 'Side entrance', pickup_unit: 'Apt 12', pickup_access_code: 'P-1001', dropoff_unit: null, dropoff_access_code: null, special_instructions: 'Call on arrival' };
  const draft = { pickup_address: '10 Home St', pickup_address_details: 'Side entrance', pickup_unit: 'Apt 14', pickup_access_code: '', dropoff_unit: 'Suite 300', dropoff_access_code: '', special_instructions: 'Call on arrival' };
  expect(changedFieldPatch(draft, row)).toEqual({ pickup_unit: 'Apt 14', pickup_access_code: null, dropoff_unit: 'Suite 300' });
  expect(changedFieldPatch({ ...draft, pickup_unit: 'Apt 12', pickup_access_code: 'P-1001', dropoff_unit: '' }, row)).toEqual({}); // reopening without changes saves nothing
});
it('copying a saved booking into a new form keeps the four values, and an older booking copies as blanks that still validate', () => {
  const copied = endpointPartsForm({ pickup_unit: 'Apt 12', pickup_access_code: 'P-1001', dropoff_unit: 'Suite 300', dropoff_access_code: 'D-2002' });
  expect(copied).toEqual({ pickupUnit: 'Apt 12', pickupAccessCode: 'P-1001', dropoffUnit: 'Suite 300', dropoffAccessCode: 'D-2002' });
  expect(endpointPartsForm({ pickup_address_details: 'Old note' })).toEqual({ pickupUnit: '', pickupAccessCode: '', dropoffUnit: '', dropoffAccessCode: '' });
  const base = { patientFirstName: 'Test', patientLastName: 'Rider', patientPhone: '5555555555', pickupAddress: '10 Home St', pickupCity: 'Tampa', pickupState: 'FL', pickupZip: '33602', pickupDate: '2027-01-05', pickupTime: '09:00', dropoffAddress: '90 Clinic Rd', dropoffCity: 'Brandon', dropoffState: 'FL', dropoffZip: '33511', transportType: 'ambulatory' };
  expect(rideRequestSchema.parse({ ...base, ...copied })).toMatchObject(copied); expect(rideRequestSchema.safeParse({ ...base, ...endpointPartsForm({}) }).success).toBe(true);
});
it('admin request edit saves, reopens and clears the four fields without touching other fields or recording any code', async () => {
  await edit(req, { pickup_unit: 'Apt 14', dropoff_access_code: 'D-9009' });
  expect(await saved(req)).toEqual({ pickup_address_details: 'Side entrance', pickup_unit: 'Apt 14', pickup_access_code: 'P-1001', dropoff_unit: 'Suite 300', dropoff_access_code: 'D-9009', special_instructions: 'Call on arrival' });
  await edit(req, { pickup_access_code: null, dropoff_unit: null });
  expect(await saved(req)).toMatchObject({ pickup_unit: 'Apt 14', pickup_access_code: null, dropoff_unit: null, dropoff_access_code: 'D-9009', pickup_address_details: 'Side entrance' });
  const notes = (await db.query<any>('SELECT note FROM request_status_events ORDER BY note')).rows.map(r => r.note).join(' | ');
  expect(notes).toContain('pickup_unit'); expect(notes).not.toMatch(/Apt 14|D-9009|P-1001/); // history names fields, never values
  await expect(edit(req, { pickup_access_code: 'x'.repeat(41) })).rejects.toThrow('not allowed'); expect((await saved(req)).pickup_access_code).toBeNull();
});
it('admin edit keeps its permission and ignores the four fields on Medical Delivery', async () => {
  await expect(edit(delivery, { pickup_unit: 'Dock 2' })).rejects.toThrow('No permitted changes');
  await edit(delivery, { pickup_unit: 'Dock 2', pickup_city: 'Tampa' }); expect((await saved(delivery)).pickup_unit).toBeNull();
  await db.exec("SELECT set_config('test.admin','no',false)"); await expect(edit(req, { pickup_unit: 'Apt 1' })).rejects.toThrow('Not permitted'); await db.exec("SELECT set_config('test.admin','yes',false)");
  expect((await saved(req)).pickup_unit).toBe('Apt 14');
});
it('a pending referral preview carries no unit or code; the accepted response carries only the selected leg with its own endpoints', async () => {
  await db.exec(`UPDATE trips SET pickup_unit='Apt 12',pickup_access_code='P-1001',dropoff_unit='Suite 300',dropoff_access_code='D-2002' WHERE id='${trip}'`);
  const pending = await legs(false), accepted = await legs(true);
  expect(pending).toHaveLength(1); expect(pending[0].key).toBe('return');
  expect(pending[0].pickup).toEqual({ street: null, city: 'Brandon', state: 'FL', zip: null, unit: null, building: null, accessCode: null });
  expect(JSON.stringify(pending)).not.toMatch(/P-1001|D-2002|Apt 12|Suite 300|Side entrance|Home St|Clinic Rd/);
  expect(accepted).toHaveLength(1);
  expect(accepted[0].pickup).toMatchObject({ street: '90 Clinic Rd', unit: 'Suite 300', accessCode: 'D-2002' }); expect(accepted[0].dropoff).toMatchObject({ street: '10 Home St', unit: 'Apt 12', building: 'Side entrance', accessCode: 'P-1001' });
});
