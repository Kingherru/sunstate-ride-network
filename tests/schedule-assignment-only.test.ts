import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
/** Isolated database check of the real migration functions: Schedule placement never changes booked times; booking payouts survive placement changes. */
const db = new PGlite();
const uid = '00000000-0000-4000-8000-000000000001', ws = '00000000-0000-4000-8000-000000000021', trip = '00000000-0000-4000-8000-000000000031';
const dA = '00000000-0000-4000-8000-000000000011', dB = '00000000-0000-4000-8000-000000000012', out = '00000000-0000-4000-8000-000000000041', ret = '00000000-0000-4000-8000-000000000042';
const sql = readFileSync('drizzle/migrations/0173_assignment_only_legs_and_driver_pay.sql', 'utf8');
const fn = (name: string) => { const m = sql.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?END \\$\\$;`)); if (!m) throw new Error(name); return m[0]; };
const leg = async (id: string) => (await db.query<any>('SELECT leg_date::text,start_time::text,end_time::text,driver_id,payout_cents,payout_kind FROM trip_schedule_legs WHERE id=$1', [id])).rows[0];
const assign = (key: string, driver: string | null, date = '2026-12-09', start = '14:00', end = '15:00') => db.query<{ r: any }>('SELECT assign_schedule_leg($1,$2,$3,$4,NULL,$5,$6) r', [trip, key, date, driver, start, end]);
beforeAll(async () => {
  await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT '${uid}'::uuid$$;
  CREATE TABLE public.trips(id uuid PRIMARY KEY,trip_kind text,status text,transport_type text,passenger_count int,driver_id uuid,vehicle_id uuid,scheduled_start_time time,assignment_end_time time);
  CREATE TABLE public.drivers(id uuid PRIMARY KEY,workspace_id uuid,availability jsonb);
  CREATE TABLE public.vehicles(id uuid PRIMARY KEY,workspace_id uuid,status text,capacity int);
  CREATE TABLE public.trip_schedule_legs(id uuid PRIMARY KEY,trip_id uuid,leg_key text,workspace_id uuid,leg_date date,start_time time,end_time time,driver_id uuid,vehicle_id uuid,status text DEFAULT 'scheduled',
    time_source text,booking_date date,booking_start time,booking_end time,payout_cents int,payout_kind text,payout_source text,payout_set_by uuid,payout_set_at timestamptz,referral_distribution_id uuid,performing_workspace_id uuid,retired_at timestamptz,updated_by uuid,updated_at timestamptz);
  CREATE TABLE public.trip_dispatch_events(trip_id uuid,event_type text,vendor text,payload jsonb);
  CREATE TABLE public.account_security_audit(id uuid DEFAULT gen_random_uuid(),user_id uuid,workspace_id uuid,event_type text,driver_ids uuid[],range_start date,range_end date,result text,correlation_id uuid,details jsonb);
  CREATE FUNCTION public.reconcile_trip_legs(uuid) RETURNS void LANGUAGE sql AS $$SELECT$$;
  CREATE FUNCTION public.schedule_trip_workspace(t public.trips) RETURNS uuid LANGUAGE sql AS $$SELECT '${ws}'::uuid$$;
  CREATE FUNCTION public.schedule_trip_zone(t public.trips) RETURNS text LANGUAGE sql AS $$SELECT 'America/New_York'$$;
  CREATE FUNCTION public.schedule_leg_range(d date,s time,e time,z text) RETURNS tstzrange LANGUAGE sql AS $$SELECT tstzrange((d+s) AT TIME ZONE z,(d+e) AT TIME ZONE z)$$;
  CREATE FUNCTION public.network_workspace_access(uuid,boolean) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
  CREATE FUNCTION public.business_record_access(uuid,text,uuid,text) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
  CREATE FUNCTION public.provider_driver_available(uuid,uuid,text,date) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
  CREATE FUNCTION public.pass4p_service_eligible(uuid,text,uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;`);
  await db.exec(fn('lock_leg_booking_fields') + `\nCREATE TRIGGER lock_leg_booking_fields BEFORE INSERT OR UPDATE ON public.trip_schedule_legs FOR EACH ROW EXECUTE FUNCTION public.lock_leg_booking_fields();`);
  await db.exec(fn('assign_schedule_leg')); await db.exec(fn('set_booking_leg_payout'));
  await db.exec(`INSERT INTO trips VALUES('${trip}','passenger','scheduled','ambulatory',1,NULL,NULL,'08:00','09:00');
    INSERT INTO drivers VALUES('${dA}','${ws}','{"mode":"flexible"}'),('${dB}','${ws}','{"mode":"flexible"}');
    INSERT INTO trip_schedule_legs(id,trip_id,leg_key,workspace_id,leg_date,start_time,end_time,booking_date,booking_start,booking_end) VALUES
      ('${out}','${trip}','outbound','${ws}','2026-12-08','08:00','09:00','2026-12-08','08:00','09:00'),
      ('${ret}','${trip}','return','${ws}','2026-12-08','13:00','14:00','2026-12-08','13:00','14:00');`);
});

describe('assignment-only Schedule placement', () => {
  it('dropping an 8:00 leg near 2:00 PM keeps its booked date and times, the return and the booking', async () => {
    await assign('outbound', dA, '2026-12-09', '14:00', '15:00');
    expect(await leg(out)).toMatchObject({ leg_date: '2026-12-08', start_time: '08:00:00', end_time: '09:00:00', driver_id: dA });
    expect(await leg(ret)).toMatchObject({ start_time: '13:00:00', driver_id: null });
    expect((await db.query<any>('SELECT scheduled_start_time::text s,driver_id FROM trips')).rows[0]).toEqual({ s: '08:00:00', driver_id: dA });
  });
  it('reassign, retry and unschedule keep times; same-driver overlaps still save with a warning', async () => {
    await assign('return', dA, '2026-12-08', '08:30', '09:30');
    expect(await leg(ret)).toMatchObject({ start_time: '13:00:00', driver_id: dA });
    const r = await assign('outbound', dB); await assign('outbound', dB);
    expect(r.rows[0]?.r.overlaps).toEqual([]);
    expect(await leg(out)).toMatchObject({ start_time: '08:00:00', driver_id: dB });
    await assign('outbound', null);
    expect(await leg(out)).toMatchObject({ leg_date: '2026-12-08', start_time: '08:00:00', driver_id: null });
    await db.exec(`UPDATE trip_schedule_legs SET booking_start='13:30',booking_end='14:30' WHERE id='${out}'`); // booking edit moves it into the return's slot
    const o = await assign('outbound', dA);
    expect(o.rows[0]?.r.overlaps).toHaveLength(1);
    expect(await leg(out)).toMatchObject({ start_time: '13:30:00', driver_id: dA });
  });
  it('an older row whose times drifted is restored to the booking on its next write', async () => {
    await db.exec(`ALTER TABLE trip_schedule_legs DISABLE TRIGGER lock_leg_booking_fields; UPDATE trip_schedule_legs SET start_time='16:00',end_time='17:00' WHERE id='${ret}'; ALTER TABLE trip_schedule_legs ENABLE TRIGGER lock_leg_booking_fields;`);
    await assign('return', dB);
    expect(await leg(ret)).toMatchObject({ start_time: '13:00:00', end_time: '14:00:00', driver_id: dB });
  });
  it('a W-9 payout set in the booking before placement survives driver changes; schedule writes cannot overwrite it', async () => {
    await assign('return', null);
    await db.query('SELECT set_booking_leg_payout($1,4500,$2)', [ret, 'w9']);
    await assign('return', dA); await assign('return', dB);
    expect(await leg(ret)).toMatchObject({ payout_cents: 4500, payout_kind: 'w9', driver_id: dB });
    await db.exec(`UPDATE trip_schedule_legs SET driver_id=NULL,payout_cents=NULL,payout_kind=NULL WHERE id='${ret}'`); // decline path
    expect(await leg(ret)).toMatchObject({ payout_cents: 4500, driver_id: null });
    await db.query('SELECT set_booking_leg_payout($1,NULL,$2)', [ret, 'w9']);
    expect((await leg(ret)).payout_cents).toBeNull();
  });
});
