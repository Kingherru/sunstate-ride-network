// Pass 2B: the journaled document migration + the real server methods behind Provider Credentials and the Fleet driver's-license row.
// Storage rules mirror hosted: owners may read/insert their own credentials folder but not delete from it.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeAll,afterAll,expect,it} from 'vitest';
import {saveSourceMedia,openMedia} from '../src/lib/media-library.server';
import {saveCredentialRecord} from '../src/lib/credential-record.server';
const db=new PGlite(),ws='00000000-0000-4000-8000-000000000001',otherWs='00000000-0000-4000-8000-000000000002',u='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000012',staff='00000000-0000-4000-8000-000000000013',driver='00000000-0000-4000-8000-000000000021',legacy='00000000-0000-4000-8000-000000000031';
const journaled=readdirSync('drizzle/migrations').find(f=>f.startsWith('0184_')),migration=journaled?`drizzle/migrations/${journaled}`:process.env['PASS2B_SQL']!;
const bytes=new Map<string,string>();let onUpdate:null|'fail'|(()=>Promise<void>)=null;
const admin=async(sql:string)=>{await db.exec('RESET ROLE');await db.exec(sql);await db.exec('SET ROLE authenticated');};
const as=(uid:string)=>db.exec(`SELECT set_config('test.uid','${uid}',false)`);
beforeAll(async()=>{await db.exec(`CREATE ROLE authenticated;CREATE ROLE service_role;CREATE ROLE anon;CREATE SCHEMA auth;CREATE SCHEMA storage;GRANT USAGE ON SCHEMA public,auth,storage TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE TABLE workspaces(id uuid PRIMARY KEY,account_type text,status text,is_test_account boolean DEFAULT false);CREATE TABLE workspace_members(workspace_id uuid,user_id uuid,role text,removed_at timestamptz,is_contractor boolean);CREATE TABLE user_profiles(user_id uuid,status text,deleted_at timestamptz);CREATE TABLE drivers(id uuid PRIMARY KEY,workspace_id uuid);GRANT SELECT ON drivers,workspaces,workspace_members TO authenticated;
CREATE FUNCTION business_record_access(_ws uuid,_kind text,_id uuid,_level text) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$SELECT EXISTS(SELECT 1 FROM workspace_members WHERE workspace_id=_ws AND user_id=auth.uid() AND role IN ('owner','admin') AND removed_at IS NULL AND NOT is_contractor)$$;
CREATE TABLE provider_credentials(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),provider_user_id uuid,kind text,label text,doc_path text,expires_at date,required boolean,notes text,workspace_id uuid,business_name text,effective_at date,accuracy_attested_at timestamptz,insurance_carrier text,policy_reference text,coverage_cents bigint,created_at timestamptz DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON provider_credentials TO authenticated;ALTER TABLE provider_credentials ENABLE ROW LEVEL SECURITY;CREATE POLICY own_credentials ON provider_credentials FOR ALL TO authenticated USING(provider_user_id=auth.uid()) WITH CHECK(provider_user_id=auth.uid());
CREATE TABLE storage.objects(bucket_id text,name text);CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$SELECT string_to_array($1,'/')$$;GRANT SELECT,INSERT,DELETE ON storage.objects TO authenticated;ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY cred_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='provider-docs' AND (storage.foldername(name))[1]='credentials' AND (storage.foldername(name))[2]=auth.uid()::text);
CREATE POLICY cred_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='provider-docs' AND (storage.foldername(name))[1]='credentials' AND (storage.foldername(name))[2]=auth.uid()::text);
INSERT INTO workspaces VALUES('${ws}','provider','active'),('${otherWs}','provider','active');INSERT INTO workspace_members VALUES('${ws}','${u}','owner',NULL,false),('${ws}','${staff}','admin',NULL,false),('${otherWs}','${other}','owner',NULL,false);INSERT INTO user_profiles VALUES('${u}','active',NULL),('${other}','active',NULL),('${staff}','active',NULL);INSERT INTO drivers VALUES('${driver}','${ws}');
INSERT INTO provider_credentials(id,provider_user_id,kind,label,doc_path) VALUES('${legacy}','${u}','auto_insurance','Legacy auto insurance','credentials/${u}/2026-01-02/legacy.pdf');INSERT INTO storage.objects VALUES('provider-docs','credentials/${u}/2026-01-02/legacy.pdf');`);
bytes.set(`credentials/${u}/2026-01-02/legacy.pdf`,'legacy');
await db.exec(readFileSync('drizzle/migrations/0176_driver_employee_documents.sql','utf8'));await db.exec(readFileSync(migration,'utf8'));await db.exec('SET ROLE authenticated');await as(u);});
afterAll(async()=>{await db.close();});
function from(table:string){let op='select',payload:any=null,cols='*',returning=false;const filters:[string,any][]=[];
 const run=async(single=false)=>{try{
  if(table==='workspace_members'){const r=await db.query<any>(`SELECT m.workspace_id,w.account_type,w.status,w.is_test_account FROM workspace_members m JOIN workspaces w ON w.id=m.workspace_id WHERE m.user_id=auth.uid() AND m.role='owner' AND NOT m.is_contractor AND m.removed_at IS NULL`);return {data:r.rows.map(x=>({workspace_id:x.workspace_id,workspaces:{account_type:x.account_type,status:x.status,is_test_account:x.is_test_account}})),error:null};}
  let params:any[]=[];const where=()=>{const o=params.length;const parts=filters.map(([k,v],i)=>{params.push(v);return `${k}=$${o+i+1}`;});return parts.length?' WHERE '+parts.join(' AND '):'';},ret=returning?` RETURNING ${cols}`:'';
  if(op==='select'){const r=await db.query(`SELECT ${cols} FROM ${table}${where()}`,params);return {data:single?(r.rows[0]??null):r.rows,error:null};}
  if(op==='insert'){const keys=Object.keys(payload);params=Object.values(payload);const r=await db.query(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map((_,i)=>'$'+(i+1)).join(',')})${ret}`,params);return {data:single?(r.rows[0]??null):r.rows,error:null};}
  if(op==='update'){const hook=onUpdate;onUpdate=null;if(hook==='fail')return {data:null,error:Error('synthetic update failure')};if(hook)await hook();const keys=Object.keys(payload);params=Object.values(payload);const set=keys.map((k,i)=>`${k}=$${i+1}`).join(',');const r=await db.query(`UPDATE ${table} SET ${set}${where()}${ret}`,params);return {data:single?(r.rows[0]??null):r.rows,error:null};}
  const r=await db.query(`DELETE FROM ${table}${where()}${ret}`,params);return {data:single?(r.rows[0]??null):r.rows,error:null};
 }catch(error){return {data:null,error};}};
 const q:any={select:(c:string)=>{cols=c;if(op!=='select')returning=true;return q;},eq:(k:string,v:any)=>{filters.push([k,v]);return q;},is:()=>q,maybeSingle:()=>run(true),single:()=>run(true),insert:(row:any)=>{op='insert';payload=row;return q;},update:(row:any)=>{op='update';payload=row;return q;},delete:()=>{op='delete';return q;},then:(a:any,b:any)=>run().then(a,b)};return q;}
const bucket=(id:string)=>({
 upload:async(path:string,file:File)=>{try{await db.query('INSERT INTO storage.objects VALUES($1,$2)',[id,path]);bytes.set(path,file.name);return {error:null};}catch(error){return {error};}},
 // Like hosted storage: objects the caller may not delete are silently left in place.
 remove:async(paths:string[])=>{for(const path of paths){const r=await db.query('DELETE FROM storage.objects WHERE bucket_id=$1 AND name=$2 RETURNING name',[id,path]);if(r.rows.length)bytes.delete(path);}return {error:null};},
 createSignedUrl:async(path:string)=>{const r=await db.query('SELECT 1 FROM storage.objects WHERE bucket_id=$1 AND name=$2',[id,path]);return r.rows.length&&bytes.has(path)?{data:{signedUrl:`http://localhost/private-fixture/${path}`},error:null}:{data:null,error:Error('denied')};},
});
const ctx=(userId:string):any=>({userId,supabase:{rpc:async(name:string,p:any)=>{try{const r=await db.query<any>(`SELECT ${name}($1,$2) r`,[p._ws,p._driver??null]);return {data:r.rows[0]?.r,error:null};}catch(error){return {data:null,error};}},from,storage:{from:bucket}}});
const pdf=(name:string)=>new File([new TextEncoder().encode('%PDF-1.4\nsynthetic only')],name,{type:'application/pdf'});
function form(source:'driver'|'credential',id:string|undefined,name:string){const f=new FormData();f.set('record',JSON.stringify({source,driverId:source==='driver'?driver:undefined,id,storage:'existing'}));f.set('file',pdf(name));return f;}
const one=async(sql:string,p:any[]=[])=>(await db.query<any>(sql,p)).rows[0];
const owner=ctx(u);let credential='',license='';

it('journaled migration adds only the two entry points’ dependencies',async()=>{expect(migration).toBeTruthy();const sql=readFileSync(migration,'utf8');expect(sql).not.toMatch(/provider_media|media_expiry|storage\.objects|storage\.buckets|INSERT INTO|UPDATE public|DELETE FROM/);await admin('');expect((await one(`SELECT has_function_privilege('anon','public.media_access(uuid,uuid)','execute') a,has_function_privilege('authenticated','public.media_access(uuid,uuid)','execute') b`))).toEqual({a:false,b:true});});
it('new insurance credential saves with its attachment, opens after reload, is replaced on the same credential and opens the new version',async()=>{
 const first=`credentials/${u}/2026-12-16/first.pdf`;expect((await bucket('provider-docs').upload(first,pdf('policy.pdf'))).error).toBeNull();
 credential=(await saveCredentialRecord(owner,{kind:'general_liability',label:'General Liability Insurance',doc_path:first,document_name:'policy.pdf',required:true})).id;
 expect(await one('SELECT doc_path,document_name,workspace_id FROM provider_credentials WHERE id=$1',[credential])).toEqual({doc_path:first,document_name:'policy.pdf',workspace_id:ws});
 expect((await openMedia(owner,credential,'credential') as any).url).toContain(first);
 const r=await saveSourceMedia(owner,form('credential',credential,'renewed.pdf'));expect(r.id).toBe(credential);expect(r.cleanupPending).toBe(false);
 expect((await one('SELECT count(*)::int n FROM provider_credentials WHERE provider_user_id=$1',[u])).n).toBe(2);
 expect(await one('SELECT doc_path,document_name FROM provider_credentials WHERE id=$1',[credential])).toEqual({doc_path:r.path,document_name:'renewed.pdf'});
 const url=(await openMedia(owner,credential,'credential') as any).url;expect(url).toContain(r.path);expect(url).not.toContain(first);
});
it('a failed or stale credential replacement leaves the previous attachment saved and usable',async()=>{
 const before=(await one('SELECT doc_path FROM provider_credentials WHERE id=$1',[credential])).doc_path;
 onUpdate='fail';await expect(saveSourceMedia(owner,form('credential',credential,'broken.pdf'))).rejects.toThrow();
 expect(await one('SELECT doc_path,document_name FROM provider_credentials WHERE id=$1',[credential])).toEqual({doc_path:before,document_name:'renewed.pdf'});expect((await openMedia(owner,credential,'credential') as any).url).toContain(before);
 const winner=`credentials/${u}/2026-12-16/winner.pdf`;await bucket('provider-docs').upload(winner,pdf('winner.pdf'));
 onUpdate=async()=>{await db.query('UPDATE provider_credentials SET doc_path=$1,document_name=$2 WHERE id=$3',[winner,'winner.pdf',credential]);};
 await expect(saveSourceMedia(owner,form('credential',credential,'late.pdf'))).rejects.toThrow('Document changed before replacement');
 expect(await one('SELECT doc_path,document_name FROM provider_credentials WHERE id=$1',[credential])).toEqual({doc_path:winner,document_name:'winner.pdf'});expect((await openMedia(owner,credential,'credential') as any).url).toContain(winner);
});
it('an older document without a stored filename or business link still opens and can be replaced by its owner only',async()=>{
 expect(await one('SELECT document_name,workspace_id FROM provider_credentials WHERE id=$1',[legacy])).toEqual({document_name:null,workspace_id:null});
 expect((await openMedia(owner,legacy,'credential') as any).url).toContain('legacy.pdf');
 await as(other);await expect(openMedia(ctx(other),legacy,'credential')).rejects.toThrow('Private file unavailable');await expect(saveSourceMedia(ctx(other),form('credential',legacy,'stolen.pdf'))).rejects.toThrow('Private file unavailable');
 await as(staff);await expect(openMedia(ctx(staff),credential,'credential')).rejects.toThrow('Private file unavailable');await as(u);
 const r=await saveSourceMedia(owner,form('credential',legacy,'legacy-renewed.pdf'));expect(r.id).toBe(legacy);expect((await openMedia(owner,legacy,'credential') as any).url).toContain(r.path);
});
it('driver’s license uploads and opens, then is replaced and reopened on the same driver record',async()=>{
 const r=await saveSourceMedia(owner,form('driver',undefined,'license.pdf'));license=r.id;expect(r.path.startsWith(`${driver}/`)).toBe(true);
 expect(await one('SELECT driver_id,workspace_id,file_name,updated_at FROM driver_employee_documents WHERE id=$1',[license])).toEqual({driver_id:driver,workspace_id:ws,file_name:'license.pdf',updated_at:null});
 expect((await openMedia(owner,license,'driver') as any).url).toContain(r.path);
 await as(staff);const next=await saveSourceMedia(ctx(staff),form('driver',license,'license-2027.pdf'));await as(u);expect(next.id).toBe(license);expect(next.cleanupPending).toBe(false);
 const row=await one('SELECT file_name,storage_path,updated_at FROM driver_employee_documents');expect(row.file_name).toBe('license-2027.pdf');expect(row.storage_path).toBe(next.path);expect(row.updated_at).not.toBeNull();
 expect((await one('SELECT count(*)::int n FROM driver_employee_documents')).n).toBe(1);expect(bytes.has(r.path)).toBe(false);expect((await openMedia(owner,license,'driver') as any).url).toContain(next.path);
});
it('a failed or stale license replacement keeps the previous file, removes the unsaved upload and never moves the record',async()=>{
 const before=(await one('SELECT storage_path FROM driver_employee_documents WHERE id=$1',[license])).storage_path,count=bytes.size;
 onUpdate='fail';await expect(saveSourceMedia(owner,form('driver',license,'broken.pdf'))).rejects.toThrow();expect(bytes.size).toBe(count);expect((await openMedia(owner,license,'driver') as any).url).toContain(before);
 const winner=`${driver}/winner.pdf`;await bucket('driver-employee-docs').upload(winner,pdf('winner.pdf'));
 onUpdate=async()=>{await db.query('UPDATE driver_employee_documents SET storage_path=$1,file_name=$2 WHERE id=$3',[winner,'winner.pdf',license]);};
 await expect(saveSourceMedia(owner,form('driver',license,'late.pdf'))).rejects.toThrow('Document changed before replacement');
 expect((await one('SELECT storage_path FROM driver_employee_documents WHERE id=$1',[license])).storage_path).toBe(winner);expect((await openMedia(owner,license,'driver') as any).url).toContain(winner);
 await expect(db.query('UPDATE driver_employee_documents SET driver_id=$1 WHERE id=$2',[legacy,license])).rejects.toThrow('Document identity is immutable');
});
it('another business cannot open, replace or add a license for this driver',async()=>{
 await as(other);const foreign=ctx(other);await expect(openMedia(foreign,license,'driver')).rejects.toThrow('Private file unavailable');await expect(saveSourceMedia(foreign,form('driver',license,'stolen.pdf'))).rejects.toThrow('Private file unavailable');await expect(saveSourceMedia(foreign,form('driver',undefined,'planted.pdf'))).rejects.toThrow();
 await as(u);expect((await one('SELECT count(*)::int n FROM driver_employee_documents')).n).toBe(1);
});
