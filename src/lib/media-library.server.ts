import { MEDIA_BUCKET, mediaInput, type MediaRow } from './media-library-rules';
import { validatePrivateDocument } from './private-document-rules';
import { z } from 'zod';
// Only signed-in user clients: both document and object reads remain subject to RLS.
export async function requireMediaAccess(context: any, workspace: string, driver: string | null = null) {
 const {data,error}=await context.supabase.rpc('media_access',{_ws:workspace,_driver:driver});
 if(error||data!==true) throw new Error('Private Media Library unavailable for this account.');
}
export async function uploadMedia(context: any, form: FormData) {
 const input=mediaInput.parse(JSON.parse(String(form.get('record'))));
 await requireMediaAccess(context,input.workspaceId);
 if(input.driverId) await requireMediaAccess(context,input.workspaceId,input.driverId);
 const file=form.get('file'); if(!(file instanceof File))throw new Error('Choose a file.');
 validatePrivateDocument(file.type,new Uint8Array(await file.arrayBuffer()));
 const id=crypto.randomUUID(),path=`media/${input.workspaceId}/${id}`;
 const {error:uploadError}=await context.supabase.storage.from(MEDIA_BUCKET).upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw new Error('Private upload failed.');
 const {error}=await context.supabase.from('provider_media').insert({id,workspace_id:input.workspaceId,driver_id:input.driverId,file_name:file.name.slice(0,200),content_type:file.type,category:input.category,expires_on:input.expiresOn,storage_path:path});
 if(error){const {error:cleanup}=await context.supabase.storage.from(MEDIA_BUCKET).remove([path]);throw new Error(cleanup?'Record save failed; private upload cleanup is pending.':'File record was not saved; upload removed.');}
 return {id};
}
export async function listMedia(context:any, workspace:string):Promise<MediaRow[]> {
 // RLS decides each row; source references retain their original permissions and physical file.
 const db=context.supabase;
 const {data:rows,error}=await db.from('provider_media').select('id,file_name,content_type,category,created_at,expires_on,driver_id').eq('workspace_id',workspace).order('created_at',{ascending:false}).limit(200);
 if(error)throw new Error('Media Library awaits its approved private-storage update.');
 const [drivers,credentials]=await Promise.all([
 db.from('driver_employee_documents').select('id,file_name,content_type,created_at,driver_id').eq('workspace_id',workspace).order('created_at',{ascending:false}).limit(200),
 db.from('provider_credentials').select('id,label,document_name,doc_path,created_at,expires_at').eq('workspace_id',workspace).not('doc_path','is',null).order('created_at',{ascending:false}).limit(200)]);
 await db.rpc('media_expiry_sweep',{_ws:workspace});
 return [...(rows??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type,category:r.category,uploadedAt:r.created_at,expiresOn:r.expires_on,driverId:r.driver_id,source:'library' as const})),
 ...(drivers.data??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type??'application/pdf',category:'Driver Identification',uploadedAt:r.created_at,expiresOn:null,driverId:r.driver_id,source:'driver' as const})),
 ...(credentials.data??[]).map((r:any)=>({id:r.id,name:r.document_name??r.label,type:/\.(png|jpg|jpeg|webp)$/i.test(r.doc_path)?'image/'+r.doc_path.split('.').pop():'application/pdf',category:'Business',uploadedAt:r.created_at,expiresOn:r.expires_at,source:'credential' as const}))];
}
export async function openMedia(context:any,id:string,source:MediaRow['source']) {
 const db=context.supabase;
 const table=source==='library'?'provider_media':source==='driver'?'driver_employee_documents':'provider_credentials';
 const {data:row,error}=await db.from(table).select('*').eq('id',id).maybeSingle();
 if(error||!row)throw new Error('Private file unavailable.');
 await requireMediaAccess(context,row.workspace_id,row.driver_id??null);
 if(source==='driver' && row.storage_path?.startsWith(`${row.driver_id}/dropbox-`)){const {readDropboxEmployeeDocument}=await import('./dropbox-documents.server');return readDropboxEmployeeDocument(context,id);}
 if(source==='credential' && row.doc_path?.includes('/dropbox-')){const {readDropboxCredential}=await import('./dropbox-documents.server');return readDropboxCredential(context,id);}
 const {data,error:signError}=await db.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).createSignedUrl(source==='credential'?row.doc_path:row.storage_path,60);
 if(signError||!data?.signedUrl)throw new Error('Private file unavailable.');return {url:data.signedUrl};
}

const sourceMediaInput=z.object({source:z.enum(['driver','credential']),id:z.string().uuid().optional(),driverId:z.string().uuid().optional(),storage:z.enum(['existing','dropbox']).default('existing')}).strict();
function extension(type:string){return type==='application/pdf'?'pdf':type==='image/png'?'png':type==='image/jpeg'?'jpg':'webp';}
async function storeSourceBytes(context:any,source:'driver'|'credential',storage:'existing'|'dropbox',workspace:string,driverId:string|null,path:string,file:File,bytes:Uint8Array){
 if(storage==='dropbox'){const {writeDropboxSource}=await import('./dropbox-documents.server');await writeDropboxSource(context,source,workspace,driverId,path,file.type,bytes);return;}
 const {error}=await context.supabase.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).upload(path,file,{contentType:file.type,upsert:false});if(error)throw new Error('Private upload failed.');
}
async function removeSourceBytes(context:any,source:'driver'|'credential',workspace:string,driverId:string|null,path:string){
 if(source==='driver'?path.startsWith(`${driverId}/dropbox-`):path.includes('/dropbox-')){const {removeDropboxSource}=await import('./dropbox-documents.server');await removeDropboxSource(context,source,workspace,driverId,path);return;}
 const {error}=await context.supabase.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).remove([path]);if(error)throw new Error('Private cleanup failed.');
}
async function authorizedSource(context:any,source:'driver'|'credential',id:string|undefined,driverId:string|undefined){
 const db=context.supabase;
 if(source==='driver'){
  if(id){const {data:row,error}=await db.from('driver_employee_documents').select('*').eq('id',id).maybeSingle();if(error||!row)throw new Error('Private file unavailable.');if(driverId&&row.driver_id!==driverId)throw new Error('Private file unavailable.');await requireMediaAccess(context,row.workspace_id,row.driver_id);return {row,driverId:row.driver_id as string,workspace:row.workspace_id as string};}
  if(!driverId)throw new Error('Driver required.');const {data:driver,error}=await db.from('drivers').select('id,workspace_id').eq('id',driverId).maybeSingle();if(error||!driver?.workspace_id)throw new Error('Driver unavailable.');await requireMediaAccess(context,driver.workspace_id,driverId);return {row:null,driverId,workspace:driver.workspace_id as string};
 }
 if(!id)throw new Error('Save the credential before replacing its document.');
 const {data:row,error}=await db.from('provider_credentials').select('*').eq('id',id).maybeSingle();
 if(error||!row||row.provider_user_id!==context.userId||!row.workspace_id)throw new Error('Private file unavailable.');
 await requireMediaAccess(context,row.workspace_id);return {row,driverId:null,workspace:row.workspace_id as string};
}
export async function saveSourceMedia(context:any,form:FormData){
 const input=sourceMediaInput.parse(JSON.parse(String(form.get('record')))),file=form.get('file');if(!(file instanceof File))throw new Error('Choose a file.');
 const bytes=new Uint8Array(await file.arrayBuffer());validatePrivateDocument(file.type,bytes);
 const {row,driverId,workspace}=await authorizedSource(context,input.source,input.id,input.driverId),oldPath=input.source==='driver'?row?.storage_path:row?.doc_path;
 const id=row?.id??crypto.randomUUID(),ext=extension(file.type);
 const path=input.storage==='dropbox'
  ?input.source==='driver'?`${driverId}/dropbox-${crypto.randomUUID()}.${ext}`:`credentials/${context.userId}/dropbox-${workspace}-${crypto.randomUUID()}.${ext}`
  :input.source==='driver'?`${driverId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g,'_').slice(-80)}`:`credentials/${context.userId}/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
 await storeSourceBytes(context,input.source,input.storage,workspace,driverId,path,file,bytes);
 const fileName=file.name.slice(0,200);
 try{
  if(input.source==='driver'){
   if(row){const {data,error}=await context.supabase.from('driver_employee_documents').update({file_name:fileName,storage_path:path,content_type:file.type}).eq('id',id).eq('storage_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('Document changed before replacement. Reload and retry.');}
   else{const {error}=await context.supabase.from('driver_employee_documents').insert({id,driver_id:driverId,file_name:fileName,storage_path:path,content_type:file.type});if(error)throw new Error('File record was not saved.');}
  }else{
   let query=context.supabase.from('provider_credentials').update({doc_path:path,document_name:fileName}).eq('id',id).eq('provider_user_id',context.userId);if(oldPath)query=query.eq('doc_path',oldPath);
   const {data,error}=await query.select('id').maybeSingle();if(error||!data)throw new Error('Document changed before replacement. Reload and retry.');
  }
 }catch(e){try{await removeSourceBytes(context,input.source,workspace,driverId,path);}catch{throw new Error('File was not saved; private cleanup is pending. The previous file is unchanged.');}throw e;}
 let cleanupPending=false;if(oldPath&&oldPath!==path){try{await removeSourceBytes(context,input.source,workspace,driverId,oldPath);}catch{cleanupPending=true;}}
 return {id,fileName,path,cleanupPending};
}
export async function deleteSourceMedia(context:any,id:string,source:'driver'|'credential'){
 const {row,driverId,workspace}=await authorizedSource(context,source,id,undefined),oldPath=source==='driver'?row?.storage_path:row?.doc_path;if(!oldPath)return {ok:true,cleanupPending:false};
 if(source==='driver'){
  const {data,error}=await context.supabase.from('driver_employee_documents').delete().eq('id',id).eq('storage_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('Document changed before deletion. Reload and retry.');
 }else{
  const {data,error}=await context.supabase.from('provider_credentials').update({doc_path:null,document_name:null}).eq('id',id).eq('provider_user_id',context.userId).eq('doc_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('Document changed before deletion. Reload and retry.');
 }
 let cleanupPending=false;try{await removeSourceBytes(context,source,workspace,driverId,oldPath);}catch{cleanupPending=true;}return {ok:true,cleanupPending};
}
