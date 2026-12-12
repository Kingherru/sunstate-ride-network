import { MEDIA_BUCKET, mediaInput, type MediaRow } from './media-library-rules';
import { validatePrivateDocument } from './private-document-rules';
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
 db.from('provider_credentials').select('id,label,doc_path,created_at,expires_at').eq('workspace_id',workspace).not('doc_path','is',null).order('created_at',{ascending:false}).limit(200)]);
 await db.rpc('media_expiry_sweep',{_ws:workspace});
 return [...(rows??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type,category:r.category,uploadedAt:r.created_at,expiresOn:r.expires_on,driverId:r.driver_id,source:'library' as const})),
 ...(drivers.data??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type??'application/pdf',category:'Driver Identification',uploadedAt:r.created_at,expiresOn:null,driverId:r.driver_id,source:'driver' as const})),
 ...(credentials.data??[]).map((r:any)=>({id:r.id,name:r.label,type:/\.(png|jpg|jpeg|webp)$/i.test(r.doc_path)?'image/'+r.doc_path.split('.').pop():'application/pdf',category:'Business',uploadedAt:r.created_at,expiresOn:r.expires_at,source:'credential' as const}))];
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
