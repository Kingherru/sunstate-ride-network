import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
/** Isolated two-provider check of the real sharing functions: availability changes reach the partner's schedule and revoking sharing removes them. */
const db = new PGlite();
const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b1', uA = '00000000-0000-4000-8000-0000000000a9', uB = '00000000-0000-4000-8000-0000000000b9', d1 = '00000000-0000-4000-8000-0000000000d1';
const grab = (file: string, name: string) => { const s = readFileSync(`drizzle/migrations/${file}`, 'utf8'); const m = s.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?END \\$(function)?\\$;`)); if (!m) throw new Error(name); return m[0]; };
const as = (u: string) => db.exec(`SELECT set_config('t.uid','${u}',false)`);
const partnerSees = async (date = '2026-12-09') => (await db.query<any>(`SELECT driver_id,display_name,day_start,day_end FROM shared_partner_drivers('${B}','${date}')`)).rows;
beforeAll(async () => {
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('t.uid',true),'')::uuid$$;
  CREATE ROLE authenticated; CREATE ROLE anon;
  CREATE TABLE workspaces(id uuid PRIMARY KEY,account_type text,status text);
  CREATE TABLE members(ws uuid,uid uuid);
  CREATE TABLE account_business_connections(workspace_a uuid,workspace_b uuid,active boolean);
  CREATE TABLE driver_availability_shares(owner_workspace_id uuid,partner_workspace_id uuid,enabled boolean,updated_by uuid,updated_at timestamptz DEFAULT now(),PRIMARY KEY(owner_workspace_id,partner_workspace_id));
  CREATE TABLE drivers(id uuid PRIMARY KEY,workspace_id uuid,first_name text,last_name text,status text,availability jsonb);
  CREATE FUNCTION network_workspace_access(w uuid,manage boolean) RETURNS boolean LANGUAGE sql AS $$SELECT EXISTS(SELECT 1 FROM members WHERE ws=w AND uid=auth.uid())$$;
  CREATE FUNCTION driver_on_vacation(uuid,date) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
  CREATE FUNCTION operating_area_of(uuid) RETURNS TABLE(city text,state text,zip text) LANGUAGE sql AS $$SELECT 'Tampa','FL','33602'$$;
  INSERT INTO workspaces VALUES('${A}','provider','active'),('${B}','provider','active');
  INSERT INTO members VALUES('${A}','${uA}'),('${B}','${uB}');
  INSERT INTO drivers VALUES('${d1}','${A}','Test','Driver','active','{"mode":"flexible"}');`);
  await db.exec(grab('0160_leg_notices_and_connection_availability_share.sql', 'set_driver_availability_share'));
  await db.exec(grab('0167_migration.sql', 'shared_partner_drivers'));
});
describe('partner driver availability sharing', () => {
  it('requires an active connection, then shows only safe fields to the partner', async () => {
    await as(uA);
    await expect(db.query(`SELECT set_driver_availability_share('${A}','${B}',true)`)).rejects.toThrow(/connection required/);
    await db.exec(`INSERT INTO account_business_connections VALUES('${A}','${B}',true)`);
    await db.query(`SELECT set_driver_availability_share('${A}','${B}',true)`);
    await as(uB);
    expect(await partnerSees()).toEqual([{ driver_id: d1, display_name: 'Test D.', day_start: null, day_end: null }]);
  });
  it('an availability change by the owner reaches the partner schedule', async () => {
    await db.exec(`UPDATE drivers SET availability='{"mode":"weekly","days":{"3":{"start":"07:00","end":"15:00"},"4":{"off":true}}}'`);
    expect(await partnerSees('2026-12-09')).toMatchObject([{ day_start: '07:00', day_end: '15:00' }]); // Wednesday
    expect(await partnerSees('2026-12-10')).toEqual([]); // Thursday off
  });
  it('the partner cannot change the owner share; the owner revoking it removes the drivers', async () => {
    await expect(db.query(`SELECT set_driver_availability_share('${A}','${B}',false)`)).rejects.toThrow(/permission/);
    await as(uA); await db.query(`SELECT set_driver_availability_share('${A}','${B}',false)`);
    await as(uB); expect(await partnerSees()).toEqual([]);
    await expect(db.query(`SELECT * FROM shared_partner_drivers('${A}','2026-12-09')`)).rejects.toThrow(/access required/);
  });
  it('ending the connection hides a still-enabled share', async () => {
    await as(uA); await db.query(`SELECT set_driver_availability_share('${A}','${B}',true)`);
    await db.exec(`UPDATE account_business_connections SET active=false`);
    await as(uB); expect(await partnerSees()).toEqual([]);
  });
});
