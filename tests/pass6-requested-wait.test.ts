import { describe, expect, test } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { fn, id } from './fixtures/directed-referrals';
import { rideRequestSchema, deliveryRequestSchema } from '@/lib/request-schemas';
import { formatWait, parseWaitDuration, requestedWait, withFormWait, formWait } from '@/lib/requested-wait';
import { calculateTripCost, DEFAULT_RATES } from '@/lib/pricing';
import { withLegWaits, type DriverLeg } from '@/lib/driver-portal';

const ride = { requestCategory: 'passenger_transport', pickupState: 'FL', dropoffState: 'FL', pickupZip: '32207', dropoffZip: '32216', pickupTimezone: 'America/New_York', dropoffTimezone: 'America/New_York',
  patientFirstName: 'Alex', patientLastName: 'Morgan', patientPhone: '555-555-5555', pickupAddress: '120 Sample Oak Lane', pickupCity: 'Jacksonville', pickupDate: '2026-12-18', pickupTime: '08:00', appointmentTime: '08:30',
  dropoffAddress: '480 Example Clinic Drive', dropoffCity: 'Jacksonville', transportType: 'wheelchair', tripType: 'round_trip', roundTrip: true, returnPickupTime: '10:00', returnDate: '2026-12-18' };
const stop = (address: string, pickupTime: string) => ({ address, city: 'Jacksonville', state: 'FL', zip: '32207', timezone: 'America/New_York', pickupTime, date: '2026-12-18' });

describe('requested driver wait: form rules', () => {
  test('durations', () => {
    expect(parseWaitDuration('9h15')).toBe(555); expect(parseWaitDuration('9:15')).toBe(555); expect(parseWaitDuration('90')).toBe(90);
    expect(parseWaitDuration('9h75')).toBeNull(); expect(parseWaitDuration('25h')).toBeNull(); expect(parseWaitDuration('soon')).toBeNull();
    expect(formatWait(90)).toBe('1 hr 30 min'); expect(formatWait(555)).toBe('9 hr 15 min'); expect(formatWait(30)).toBe('30 min');
  });
  test('Alex Morgan round trip accepts 90 minutes; legacy blank waits behave normally', () => {
    const blank = rideRequestSchema.safeParse(ride), asked = rideRequestSchema.safeParse({ ...ride, requestedWaitMinutes: 90 });
    expect(blank.success, JSON.stringify(blank.error?.issues)).toBe(true); expect(asked.success).toBe(true);
    expect(blank.data?.requestedWaitMinutes ?? null).toBeNull(); expect(asked.data?.requestedWaitMinutes).toBe(90);
    expect(rideRequestSchema.safeParse({ ...ride, requestedWaitMinutes: 0 }).success).toBe(false);
  });
  test('Medical Delivery has no appointment wait', () => {
    const delivery = { requestCategory: 'medical_delivery', pickupState: 'FL', dropoffState: 'FL', contactFirstName: 'Casey', contactLastName: 'Morgan', contactPhone: '555-555-5555', pickupAddress: '36 Sample Park Road', pickupCity: 'Jacksonville', requestedDate: '2026-12-21', requestedTime: '10:30', dropoffAddress: '80 Example Bay Avenue', dropoffCity: 'Jacksonville', deliveryCategory: 'medical_supplies', signatureRequired: false };
    const ok = deliveryRequestSchema.safeParse(delivery);
    if (ok.success) expect(deliveryRequestSchema.safeParse({ ...delivery, requestedWaitMinutes: 90 }).success).toBe(false);
    expect(Object.keys(deliveryRequestSchema.shape ?? {})).not.toContain('requestedWaitMinutes');
    expect(requestedWait({ trip_kind: 'medical_delivery', requested_wait_minutes: 90, dropoff_address: 'x' })).toBeNull();
  });
  test('Multi Trip 9h15 stays on its own stop through reorder and removal', () => {
    const stops = [stop('1 Center Way', '10:30'), stop('2 Office Park', '12:00')];
    const set = withFormWait(stops, 555, 1);
    expect(set.requestedWaitMinutes).toBeNull(); expect(formWait(set)).toEqual({ minutes: 555, target: 1 });
    const multi = { ...ride, tripType: 'multi_trip', roundTrip: false, returnPickupTime: '', returnDate: '', appointmentTime: '', ...set };
    { const r = rideRequestSchema.safeParse(multi); expect(r.success, JSON.stringify(r.error?.issues)).toBe(true); }
    expect(rideRequestSchema.safeParse({ ...multi, requestedWaitMinutes: 30 }).success).toBe(false); // one appointment stop only
    const row = (list: unknown[]) => ({ trip_kind: 'passenger', dropoff_address: '480 Example Clinic Drive', dropoff_city: 'Jacksonville', additional_stops: list });
    expect(requestedWait(row(set.additionalStops))).toMatchObject({ minutes: 555, legKey: 'stop-1', address: '2 Office Park' });
    const swapped = [set.additionalStops[1]!, set.additionalStops[0]!];
    expect(requestedWait(row(swapped))).toMatchObject({ minutes: 555, legKey: 'stop-0', address: '2 Office Park' });
    expect(requestedWait(row([swapped[1]!]))).toBeNull(); // removing the stop removes its request; nothing moves to another stop
    expect(withFormWait(set.additionalStops, 555, 'dropoff')).toMatchObject({ requestedWaitMinutes: 555, additionalStops: [{ address: '1 Center Way' }, { address: '2 Office Park' }] });
    expect(withFormWait(set.additionalStops, 555, 'dropoff').additionalStops.some(s => 'waitMinutes' in s)).toBe(false);
  });
});

describe('requested wait never bills; billable minutes bill once', () => {
  const rates = { ...DEFAULT_RATES, base_pickup: 100, wait_per_min: 12.5, wait_unit: 'half_hour' as const };
  const trip = { status: 'completed', miles: 0, transport_type: 'wheelchair', pickup_date: '2026-12-18', pickup_time: '08:00' };
  test('$100 until reviewed, then $37.50 once and $137.50 on every recalculation', () => {
    // A requested wait is not an input to the calculation at all.
    expect(calculateTripCost({ ...trip, wait_minutes: null }, rates).total).toBe(100);
    const reviewed = calculateTripCost({ ...trip, wait_minutes: 90 }, rates);
    expect(reviewed.lines.filter(l => l.label.startsWith('Wait time'))).toEqual([{ label: 'Wait time (3 ½hr × $12.50)', amount: 37.5 }]);
    expect(reviewed.total).toBe(137.5);
    expect(calculateTripCost({ ...trip, wait_minutes: 90 }, rates).total).toBe(137.5);
  });
  test('existing rule: a rate billed per whole hour rounds 90 minutes up to 2 hours', () =>
    expect(calculateTripCost({ ...trip, wait_minutes: 90 }, { ...rates, wait_per_min: 25, wait_unit: 'hour' }).total).toBe(150));
});

describe('stored request, conversion to a trip and the driver view (isolated database)', () => {
  const F = '0189_requested_appointment_wait.sql', U1 = id(1), U2 = id(2), D1 = id(11), D2 = id(12), W = id(20);
  async function db() {
    const d = new PGlite(); const promote = fn(F, 'promote_ride_request_to_trip');
    const cols = promote.slice(promote.indexOf('INSERT INTO public.trips (') + 26, promote.indexOf(') VALUES')).split(',').map(c => c.trim()).filter(Boolean);
    const bools = new Set(promote.match(/COALESCE\(r\.(\w+),\s*false\)/g)?.map(m => /r\.(\w+)/.exec(m)![1]!));
    const type = (c: string) => bools.has(c) ? 'boolean' : c === 'additional_stops' || c === 'recurrence_exceptions' ? 'jsonb' : c === 'requested_wait_minutes' ? 'integer' : c === 'trip_kind' ? 'trip_kind' : /^(id|ride_request_id|created_by|requester_user_id|payer_id|hipaa_ack_id)$/.test(c) ? 'uuid' : 'text';
    const reqCols = [...new Set([...promote.matchAll(/\br\.(\w+)/g)].map(m => m[1]!))].filter(c => c !== 'id');
    await d.exec(`SET check_function_bodies=off;CREATE SCHEMA auth;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('t.uid',true),'')::uuid$$;
      CREATE TYPE trip_kind AS ENUM('passenger','medical_delivery');
      CREATE TABLE ride_requests(id uuid PRIMARY KEY, promoted_trip_id uuid, promoted_at timestamptz, ${reqCols.map(c => `${c} ${type(c)}`).join(',')});
      CREATE TABLE trips(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${cols.filter(c => c !== 'id').map(c => `${c} ${type(c)}`).join(',')});
      CREATE TABLE drivers(id uuid PRIMARY KEY, workspace_id uuid, user_id uuid);
      CREATE TABLE driver_account_links(driver_id uuid, workspace_id uuid, user_id uuid, status text);
      CREATE TABLE trip_schedule_legs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trip_id uuid, leg_key text, driver_id uuid, leg_date date, status text DEFAULT 'scheduled', retired_at timestamptz, to_address text, to_city text);
      ${promote};${fn(F, 'trip_leg_requested_wait')};${fn(F, 'my_driver_leg_wait_requests')};
      INSERT INTO drivers VALUES('${D1}','${W}','${U1}'),('${D2}','${W}','${U2}');
      INSERT INTO driver_account_links VALUES('${D1}','${W}','${U1}','connected'),('${D2}','${W}','${U2}','connected');`);
    return d;
  }
  const waits = async (d: PGlite, user: string) => { await d.exec(`SELECT set_config('t.uid','${user}',false)`); return (await d.query<{ leg_id: string; requested_wait_minutes: number; wait_stop_address: string }>(`SELECT * FROM my_driver_leg_wait_requests('2026-12-01','2026-12-31') ORDER BY wait_stop_address`)).rows; };

  test('90 minutes survives conversion; only the assigned driver sees it, on the leg that reaches the clinic', async () => {
    const d = await db(), R = id(31);
    await d.exec(`INSERT INTO ride_requests(id,trip_kind,patient_first_name,patient_last_name,pickup_date,pickup_time,appointment_time,return_pickup_time,dropoff_address,dropoff_city,round_trip,requested_wait_minutes,additional_stops)
      VALUES('${R}','passenger','Alex','Morgan','2026-12-18','08:00','08:30','10:00','480 Example Clinic Drive','Jacksonville',true,90,'[]')`);
    const trip = (await d.query<{ t: string }>(`SELECT promote_ride_request_to_trip('${R}') t`)).rows[0]!.t;
    const saved = (await d.query<{ requested_wait_minutes: number }>(`SELECT requested_wait_minutes FROM trips WHERE id='${trip}'`)).rows[0]!;
    expect(saved.requested_wait_minutes).toBe(90);
    await d.exec(`INSERT INTO trip_schedule_legs(trip_id,leg_key,driver_id,leg_date,to_address,to_city) VALUES('${trip}','outbound','${D1}','2026-12-18','480 Example Clinic Drive','Jacksonville'),('${trip}','return','${D2}','2026-12-18','120 Sample Oak Lane','Jacksonville')`);
    expect(await waits(d, U1)).toMatchObject([{ requested_wait_minutes: 90, wait_stop_address: '480 Example Clinic Drive' }]);
    expect(await waits(d, U2)).toEqual([]); // return-leg driver: unrelated leg
    expect(await waits(d, id(99))).toEqual([]); // any other signed-in user
    await d.exec(`UPDATE trip_schedule_legs SET driver_id='${D2}' WHERE leg_key='outbound'`);
    expect(await waits(d, U1)).toEqual([]); expect((await waits(d, U2)).length).toBe(1); // follows reassignment
  });
  test('Multi Trip 9h15 reaches only the leg of its own stop, also after the stops are reordered', async () => {
    const d = await db(), R = id(32), a = { address: '1 Center Way', city: 'Jacksonville' }, b = { address: '2 Office Park', city: 'Jacksonville', waitMinutes: 555 };
    await d.exec(`INSERT INTO ride_requests(id,trip_kind,dropoff_address,additional_stops) VALUES('${R}','passenger','480 Example Clinic Drive','${JSON.stringify([a, b])}')`);
    const trip = (await d.query<{ t: string }>(`SELECT promote_ride_request_to_trip('${R}') t`)).rows[0]!.t;
    await d.exec(`INSERT INTO trip_schedule_legs(trip_id,leg_key,driver_id,leg_date,to_address) VALUES('${trip}','outbound','${D1}','2026-12-18','480 Example Clinic Drive'),('${trip}','stop-0','${D1}','2026-12-18','1 Center Way'),('${trip}','stop-1','${D1}','2026-12-18','2 Office Park')`);
    expect(await waits(d, U1)).toMatchObject([{ requested_wait_minutes: 555, wait_stop_address: '2 Office Park' }]);
    await d.exec(`UPDATE trips SET additional_stops='${JSON.stringify([b, a])}' WHERE id='${trip}';UPDATE trip_schedule_legs SET to_address='2 Office Park' WHERE leg_key='stop-0';UPDATE trip_schedule_legs SET to_address='1 Center Way' WHERE leg_key='stop-1'`);
    expect(await waits(d, U1)).toMatchObject([{ requested_wait_minutes: 555, wait_stop_address: '2 Office Park' }]);
  });
  test('a Medical Delivery never carries a wait into a trip', async () => {
    const d = await db(), R = id(33);
    await d.exec(`INSERT INTO ride_requests(id,trip_kind,requested_wait_minutes,additional_stops) VALUES('${R}','medical_delivery',90,'[]')`);
    const trip = (await d.query<{ t: string }>(`SELECT promote_ride_request_to_trip('${R}') t`)).rows[0]!.t;
    expect((await d.query<{ w: number | null }>(`SELECT requested_wait_minutes w FROM trips WHERE id='${trip}'`)).rows[0]!.w).toBeNull();
  });
  test('a former recipient’s history row never shows the wait', () => {
    const leg = { id: 'L', to_address: 'Clinic', response_status: 'accepted' } as unknown as DriverLeg;
    expect(withLegWaits([leg], [{ leg_id: 'L', requested_wait_minutes: 90 }])[0]!.requested_wait_minutes).toBe(90);
    expect(withLegWaits([{ ...leg, to_address: null, response_status: 'fulfilled' }], [{ leg_id: 'L', requested_wait_minutes: 90 }])[0]!.requested_wait_minutes).toBeUndefined();
  });
});
