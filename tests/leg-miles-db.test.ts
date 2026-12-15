import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { fixture, sql, T, UA, B, RET } from './fixtures/directed-referrals';
let db: Awaited<ReturnType<typeof fixture>>;
const snapshot = `jsonb_build_object('pickup_address',t.pickup_address,'pickup_city',t.pickup_city,'pickup_state',t.pickup_state,'pickup_zip',t.pickup_zip,'dropoff_address',t.dropoff_address,'dropoff_city',t.dropoff_city,'dropoff_state',t.dropoff_state,'dropoff_zip',t.dropoff_zip,'additional_stops',t.additional_stops,'round_trip',t.round_trip)`;
beforeAll(async () => { db = await fixture(); await db.exec(sql('0179_trip_leg_miles.sql')); await db.exec(sql('0180_leg_mileage_save_guard.sql')); }, 120000);
afterAll(async () => { await db?.close(); });
describe('production per-leg mileage SQL (isolated)', () => {
 it('stores two independent round-trip miles without changing legacy total or times', async () => {
  await db.query('UPDATE trips SET distance_miles=99 WHERE id=$1',[T]);
  const before=(await db.query('SELECT pickup_time,return_pickup_time,return_dropoff_time FROM trips WHERE id=$1',[T])).rows[0];
  const saved=await db.query<{ok:boolean}>(`SELECT store_trip_leg_miles(t.id,${snapshot},ARRAY[7.5,7.6]::numeric[],'synthetic-key') ok FROM trips t WHERE id=$1`,[T]);
  expect(saved.rows[0]?.ok).toBe(true);
  expect((await db.query('SELECT leg_miles,distance_miles FROM trips WHERE id=$1',[T])).rows[0]).toEqual({leg_miles:['7.5','7.6'],distance_miles:'99'});
  expect((await db.query('SELECT pickup_time,return_pickup_time,return_dropoff_time FROM trips WHERE id=$1',[T])).rows[0]).toEqual(before);
 });
 it('selected return projects only its own 7.6 miles', async () => {
  await db.query("SELECT set_config('t.uid',$1,false)",[UA]);
  const sent=await db.query<{id:string}>('SELECT prepare_directed_leg_referral($1,ARRAY[$2]::uuid[],$3,4000,$4,$5,$5) id',[T,RET,B,'2030-12-17T00:00:00Z','2026-11-07']);
  const id=sent.rows[0]?.id; if(!id) throw Error('No distribution');
  const r=await db.query<{legs:{number:number;estimatedMiles:number}[]}>('SELECT network_referral_legs($1,true) legs',[id]);
  expect(r.rows[0]?.legs).toHaveLength(1);expect(r.rows[0]?.legs[0]).toMatchObject({number:2,estimatedMiles:7.6});
 });
 it('address edits clear stale leg mileage and reject an outdated calculation snapshot', async () => {
  const old=await db.query<{s:unknown}>(`SELECT ${snapshot} s FROM trips t WHERE id=$1`,[T]);
  await db.query("UPDATE trips SET pickup_zip='32803' WHERE id=$1",[T]);
  expect((await db.query('SELECT leg_miles FROM trips WHERE id=$1',[T])).rows[0]).toEqual({leg_miles:null});
  const r=await db.query<{ok:boolean}>('SELECT store_trip_leg_miles($1,$2::jsonb,ARRAY[1.1,1.2]::numeric[],\'stale\') ok',[T,JSON.stringify(old.rows[0]?.s)]);
  expect(r.rows[0]?.ok).toBe(false);
 });
 it('incomplete mileage cannot attach to a two-leg booking',async()=>{
  const r=await db.query<{ok:boolean}>(`SELECT store_trip_leg_miles(t.id,${snapshot},ARRAY[1.1]::numeric[],'incomplete') ok FROM trips t WHERE id=$1`,[T]);
  expect(r.rows[0]?.ok).toBe(false);
 });
 it('authenticated callers cannot write mileage through the trusted save function',async()=>{
  await db.exec('SET ROLE authenticated');
  try { await expect(db.query('SELECT store_trip_leg_miles($1,\'{}\'::jsonb,ARRAY[1.1]::numeric[],\'forged\')',[T])).rejects.toThrow('permission denied'); }
  finally { await db.exec('RESET ROLE'); }
 });
});
