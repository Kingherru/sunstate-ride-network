import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { earningsBuckets, type DriverEarning } from '../src/lib/driver-portal';
const db = new PGlite();
const uid='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002';
const d1='00000000-0000-4000-8000-000000000011', d2='00000000-0000-4000-8000-000000000012', dx='00000000-0000-4000-8000-000000000013';
const w1='00000000-0000-4000-8000-000000000021',w2='00000000-0000-4000-8000-000000000022';
const trip='00000000-0000-4000-8000-000000000031',out='00000000-0000-4000-8000-000000000041',ret='00000000-0000-4000-8000-000000000042';
const availability = {mode:'weekly',days:{'1':{off:false,start:'08:00',end:'16:00'},'0':{off:true,start:'09:00',end:'17:00'}}};
async function save(driver=d1, first='Jordan') { return db.query('SELECT save_my_driver_settings($1,$2,$3,$4,$5::jsonb,$6::jsonb)',[first,'Sample','5551234567','24',JSON.stringify({address:'10 Private Lane',city:'Atlanta',state:'GA',zip:'30301'}),JSON.stringify([{driver_id:driver,availability}])]); }
async function claims(user:string){await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[user]);}
beforeAll(async()=>{
 await db.exec(`CREATE ROLE authenticated;CREATE ROLE anon;CREATE ROLE service_role;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA auth TO authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_change text,email_confirmed_at timestamptz);
 CREATE TABLE public.user_profiles(user_id uuid PRIMARY KEY,first_name text,last_name text,display_name text,phone text,status text,deleted_at timestamptz);
 CREATE TABLE public.user_portal_preferences(user_id uuid PRIMARY KEY,schedule_clock text,updated_at timestamptz DEFAULT now());
 CREATE TABLE public.workspaces(id uuid PRIMARY KEY,display_name text,legal_business_name text);
 CREATE TABLE public.drivers(id uuid PRIMARY KEY,workspace_id uuid,user_id uuid,first_name text,last_name text,phone text,email text,availability jsonb,updated_at timestamptz DEFAULT now());
 CREATE TABLE public.driver_account_links(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),driver_id uuid,workspace_id uuid,user_id uuid,status text);
 CREATE TABLE public.trips(id uuid PRIMARY KEY,patient_first_name text,patient_last_name text,status text,updated_at timestamptz DEFAULT now());
 CREATE TABLE public.trip_schedule_legs(id uuid PRIMARY KEY,trip_id uuid,leg_key text,leg_date date,start_time time,end_time time,status text,completed_at timestamptz,completed_by uuid,payout_cents int,payout_kind text,from_address text,from_city text,to_address text,to_city text,driver_id uuid,retired_at timestamptz,workspace_id uuid,performing_workspace_id uuid,updated_at timestamptz DEFAULT now());
 CREATE TABLE public.account_security_audit(user_id uuid,event_type text,result text);
 CREATE TABLE public.trip_dispatch_events(trip_id uuid,event_type text,vendor text,payload jsonb);
 CREATE FUNCTION public.network_workspace_access(w uuid,manage boolean) RETURNS boolean LANGUAGE sql AS $$SELECT auth.uid()='${uid}'::uuid$$;
 INSERT INTO auth.users VALUES('${uid}','verified@example.invalid',NULL,now()),('${other}','other@example.invalid',NULL,now());
 INSERT INTO user_profiles VALUES('${uid}','Old','Name','Old Name','', 'active',NULL),('${other}','Other','Person','Other Person','','active',NULL);
 INSERT INTO workspaces VALUES('${w1}','Provider One',NULL),('${w2}','Provider Two',NULL);
 INSERT INTO drivers(id,workspace_id,user_id,first_name,last_name,availability) VALUES('${d1}','${w1}','${uid}','Old','Name','{"mode":"flexible"}'),('${d2}','${w2}','${uid}','Old','Name','{"mode":"flexible"}'),('${dx}','${w1}','${other}','Other','Person','{"mode":"flexible"}');
 INSERT INTO driver_account_links(driver_id,workspace_id,user_id,status) VALUES('${d1}','${w1}','${uid}','connected'),('${d2}','${w2}','${uid}','connected'),('${dx}','${w1}','${other}','connected');
 INSERT INTO trips VALUES('${trip}','Alex','Sample','scheduled',now());
 INSERT INTO trip_schedule_legs(id,trip_id,leg_key,leg_date,start_time,status,payout_cents,payout_kind,driver_id,workspace_id,performing_workspace_id) VALUES('${out}','${trip}','outbound','2028-06-15','08:00','scheduled',4500,'w2','${d1}','${w1}','${w1}'),('${ret}','${trip}','return','2028-06-15','13:00','scheduled',3000,'w9','${d2}','${w2}','${w2}');`);
 await db.exec(readFileSync(new URL('../drizzle/migrations/0170_driver_selected_ranges_and_private_settings.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../drizzle/migrations/0171_fix_driver_settings_record_alias.sql',import.meta.url),'utf8'));
 const retained=readFileSync(new URL('../drizzle/migrations/0167_migration.sql',import.meta.url),'utf8'); const at=retained.indexOf('CREATE OR REPLACE FUNCTION public.complete_schedule_leg('); await db.exec(retained.slice(at));
 await claims(uid);
},30000);
afterAll(async()=>db.close());
describe('actual driver SQL in isolated database (no live records)',()=>{
 it('saves own identity to both employer Fleet records; provider shifts stay independent; reload uses saved values',async()=>{
  await save();
  const rows=(await db.query<{id:string;first_name:string;email:string;availability:{mode:string}}>('SELECT id,first_name,email,availability FROM drivers ORDER BY id')).rows;
  expect(rows.find(r=>r.id===d1)?.first_name).toBe('Jordan');expect(rows.find(r=>r.id===d2)?.first_name).toBe('Jordan');expect(rows.find(r=>r.id===dx)?.first_name).toBe('Other');
  expect(rows.find(r=>r.id===d1)?.availability).toEqual(availability);expect(rows.find(r=>r.id===d2)?.availability).toEqual({mode:'flexible'});expect(rows.find(r=>r.id===d1)?.email).toBe('verified@example.invalid');
  const reload=(await db.query<{settings:any}>('SELECT my_driver_settings() settings')).rows[0]?.settings;
  expect(reload.first_name).toBe('Jordan');expect(reload.clock).toBe('24');expect(reload.home_state).toBe('GA');expect(reload.home_zip).toBe('30301');
 });
 it('another driver target is rejected atomically without changing own name',async()=>{
  await expect(save(dx,'Attempt')).rejects.toThrow('Own connected driver required');expect((await db.query<{first_name:string}>('SELECT first_name FROM user_profiles WHERE user_id=$1',[uid])).rows[0]?.first_name).toBe('Jordan');
 });
 it('future selected range reads both independent legs, empty day reads zero, other person reads no legs',async()=>{
  expect((await db.query("SELECT * FROM my_driver_schedule('2028-06-15','2028-06-15')")).rows).toHaveLength(2);
  expect((await db.query("SELECT * FROM my_driver_schedule('2028-06-16','2028-06-16')")).rows).toHaveLength(0);
  await claims(other);expect((await db.query("SELECT * FROM my_driver_schedule('2028-06-01','2028-06-30')")).rows).toHaveLength(0);await claims(uid);
 });
 it('private home address is owner-only through actual RLS and absent from Schedule data',async()=>{
  await db.exec('SET ROLE authenticated');await claims(other);expect((await db.query('SELECT * FROM driver_personal_settings')).rows).toHaveLength(0);await claims(uid);expect((await db.query('SELECT home_address FROM driver_personal_settings')).rows).toEqual([{home_address:'10 Private Lane'}]);await db.exec('RESET ROLE');
  const rows=(await db.query("SELECT * FROM my_driver_schedule('2028-06-15','2028-06-15')")).rows;expect(rows.every(r=>!('home_address' in r))).toBe(true);
 });
 it('complete outbound once, return remains scheduled, then return completes once with separate payout and parent status',async()=>{
  await db.query('SELECT complete_schedule_leg($1)',[out]);await db.query('SELECT complete_schedule_leg($1)',[out]);
  expect((await db.query<{status:string}>('SELECT status FROM trip_schedule_legs WHERE id=$1',[ret])).rows[0]?.status).toBe('scheduled');expect((await db.query<{status:string}>('SELECT status FROM trips WHERE id=$1',[trip])).rows[0]?.status).toBe('scheduled');
  let pay=(await db.query<DriverEarning>('SELECT * FROM my_driver_earnings()')).rows;expect(earningsBuckets(pay,'yearly').reduce((n,b)=>n+b.cents,0)).toBe(4500);
  await db.query('SELECT complete_schedule_leg($1)',[ret]);await db.query('SELECT complete_schedule_leg($1)',[ret]);pay=(await db.query<DriverEarning>('SELECT * FROM my_driver_earnings()')).rows;
  expect(earningsBuckets([...pay,...pay],'yearly').reduce((n,b)=>n+b.cents,0)).toBe(7500);expect(pay.map(r=>[r.driver_id,r.payout_cents])).toEqual(expect.arrayContaining([[d1,4500],[d2,3000]]));expect((await db.query<{status:string}>('SELECT status FROM trips WHERE id=$1',[trip])).rows[0]?.status).toBe('completed');
  expect((await db.query("SELECT * FROM trip_dispatch_events WHERE event_type='leg_completed'")).rows).toHaveLength(2);
 });
 it('earnings are not clipped by schedule date; revoked employer loses only its own read/save access',async()=>{
  expect((await db.query("SELECT * FROM my_driver_schedule('2040-01-01','2040-01-01')")).rows).toHaveLength(0);expect((await db.query('SELECT * FROM my_driver_earnings()')).rows).toHaveLength(2);
  await db.query("UPDATE driver_account_links SET status='revoked' WHERE driver_id=$1",[d1]);expect((await db.query('SELECT * FROM my_driver_earnings()')).rows).toHaveLength(1);await expect(save()).rejects.toThrow('Own connected driver required');expect((await db.query('SELECT * FROM trip_schedule_legs')).rows).toHaveLength(2);
 });
});
