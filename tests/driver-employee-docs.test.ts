import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
/** Isolated check of the real private employee-document rules (table + storage policies): owner manages, partner and unrelated users see nothing. */
const db = new PGlite();
const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b1', owner = '00000000-0000-4000-8000-0000000000a9', partner = '00000000-0000-4000-8000-0000000000b9', stranger = '00000000-0000-4000-8000-0000000000c9', d1 = '00000000-0000-4000-8000-0000000000d1';
const as = async (u: string) => { await db.exec(`RESET ROLE; SELECT set_config('t.uid','${u}',false); SET ROLE authenticated;`); };
const docs = async () => (await db.query<any>(`SELECT file_name FROM public.driver_employee_documents`)).rows;
const objs = async () => (await db.query<any>(`SELECT name FROM storage.objects`)).rows;
beforeAll(async () => {
  await db.exec(`CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('t.uid',true),'')::uuid$$;
  CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
  GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
  CREATE TABLE public.workspaces(id uuid PRIMARY KEY,status text);
  CREATE TABLE public.user_profiles(user_id uuid PRIMARY KEY,status text);
  CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,role text,is_contractor boolean DEFAULT false,record_permissions jsonb DEFAULT '{}');
  CREATE TABLE public.workspace_record_shares(workspace_id uuid,record_kind text,record_id uuid,user_id uuid,access_level text);
  CREATE TABLE public.drivers(id uuid PRIMARY KEY,workspace_id uuid);
  GRANT SELECT ON public.drivers TO authenticated;
  CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO authenticated;
  CREATE TABLE storage.objects(bucket_id text,name text); GRANT SELECT,INSERT,DELETE ON storage.objects TO authenticated; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS $$SELECT (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1]$$;
  GRANT EXECUTE ON FUNCTION storage.foldername(text) TO authenticated;
  CREATE OR REPLACE FUNCTION public.business_record_access(_ws uuid, _kind text, _id uuid, _level text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $f$ SELECT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.workspaces w ON w.id=m.workspace_id JOIN public.user_profiles p ON p.user_id=m.user_id WHERE m.workspace_id=_ws AND m.user_id=auth.uid() AND w.status='active' AND p.status='active' AND (CASE WHEN m.is_contractor THEN EXISTS(SELECT 1 FROM public.workspace_record_shares s WHERE s.workspace_id=_ws AND s.record_kind=_kind AND s.record_id=_id AND s.user_id=auth.uid() AND (_level='read' OR s.access_level='manage')) ELSE m.role IN ('owner','admin') OR m.record_permissions->>_kind='manage' OR (_level='read' AND m.record_permissions->>_kind='read') OR EXISTS(SELECT 1 FROM public.workspace_record_shares s WHERE s.workspace_id=_ws AND s.record_kind=_kind AND s.record_id=_id AND s.user_id=auth.uid() AND (_level='read' OR s.access_level='manage')) END)) $f$;
  INSERT INTO public.workspaces VALUES('${A}','active'),('${B}','active');
  INSERT INTO public.user_profiles VALUES('${owner}','active'),('${partner}','active'),('${stranger}','active');
  INSERT INTO public.workspace_members(workspace_id,user_id,role) VALUES('${A}','${owner}','owner'),('${B}','${partner}','owner');
  INSERT INTO public.drivers VALUES('${d1}','${A}');`);
  await db.exec(readFileSync('drizzle/migrations/0176_driver_employee_documents.sql', 'utf8').replace(/--> statement-breakpoint/g, ''));
});
describe('private driver employee documents', () => {
  it('owner can upload, list and open', async () => {
    await as(owner);
    await db.exec(`INSERT INTO storage.objects VALUES('driver-employee-docs','${d1}/x-w4.pdf')`);
    await db.exec(`INSERT INTO public.driver_employee_documents(driver_id,file_name,storage_path) VALUES('${d1}','w4.pdf','${d1}/x-w4.pdf')`);
    expect(await docs()).toEqual([{ file_name: 'w4.pdf' }]);
    expect(await objs()).toEqual([{ name: `${d1}/x-w4.pdf` }]);
  });
  it('a connected referral partner cannot list, open or upload', async () => {
    await as(partner);
    expect(await docs()).toEqual([]); expect(await objs()).toEqual([]);
    await expect(db.exec(`INSERT INTO storage.objects VALUES('driver-employee-docs','${d1}/p.pdf')`)).rejects.toThrow();
    await expect(db.exec(`INSERT INTO public.driver_employee_documents(driver_id,file_name,storage_path) VALUES('${d1}','p.pdf','${d1}/p.pdf')`)).rejects.toThrow();
  });
  it('an unrelated user sees nothing and cannot delete', async () => {
    await as(stranger);
    expect(await docs()).toEqual([]); expect(await objs()).toEqual([]);
    await db.exec(`DELETE FROM public.driver_employee_documents; DELETE FROM storage.objects`);
    await as(owner); expect(await docs()).toHaveLength(1); expect(await objs()).toHaveLength(1);
  });
  it('owner cannot file a document under another driver folder path', async () => {
    await as(owner);
    await expect(db.exec(`INSERT INTO public.driver_employee_documents(driver_id,file_name,storage_path) VALUES('${d1}','y.pdf','00000000-0000-4000-8000-000000000999/y.pdf')`)).rejects.toThrow();
  });
});
