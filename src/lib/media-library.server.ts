import { MEDIA_BUCKET, mediaInput, type MediaAlert, type MediaRow, type VehicleSlot } from './media-library-rules';
import { validatePrivateDocument } from './private-document-rules';
import { z } from 'zod';

// Only signed-in user clients: both document and object reads remain subject to RLS.
export async function requireMediaAccess(context: any, workspace: string, driver: string | null = null) {
 const {data,error}=await context.supabase.rpc('media_access',{_ws:workspace,_driver:driver});
 if(error||data!==true) throw new Error('Private Media Library unavailable for this account.');
}
async function requireVehicleAccess(context:any,workspace:string,vehicle:string){
 const {data,error}=await context.supabase.rpc('vehicle_media_access',{_ws:workspace,_vehicle:vehicle});
 if(error||data!==true)throw new Error('Private vehicle file unavailable for this account.');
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
/** Replaces one general library file in place under the same access check: the new private file is stored first, the record moves to it in a single guarded update, then the old file is removed. A failed or stale replacement keeps the previous file. */
export async function replaceMedia(context:any,form:FormData){
 const input=z.object({id:z.string().uuid(),expiresOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()}).strict().parse(JSON.parse(String(form.get('record'))));
 const file=form.get('file'); if(!(file instanceof File))throw new Error('Choose a file.');
 validatePrivateDocument(file.type,new Uint8Array(await file.arrayBuffer()));
 const db=context.supabase;
 const {data:row,error}=await db.from('provider_media').select('*').eq('id',input.id).maybeSingle();
 if(error||!row)throw new Error('Private file unavailable.');
 await requireMediaAccess(context,row.workspace_id,row.driver_id??null);
 const path=`media/${row.workspace_id}/${crypto.randomUUID()}`;
 const {error:uploadError}=await db.storage.from(MEDIA_BUCKET).upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw new Error('Private upload failed.');
 const patch:Record<string,unknown>={storage_path:path,file_name:file.name.slice(0,200),content_type:file.type};
 if(input.expiresOn!==undefined)patch['expires_on']=input.expiresOn;
 const {data:saved,error:saveError}=await db.from('provider_media').update(patch).eq('id',input.id).eq('storage_path',row.storage_path).select('id').maybeSingle();
 if(saveError||!saved){const {error:cleanup}=await db.storage.from(MEDIA_BUCKET).remove([path]);throw new Error(cleanup?'File was not replaced; private cleanup is pending. The previous file is unchanged.':'File changed before replacement. Reload and retry. The previous file is unchanged.');}
 const {error:oldError}=await db.storage.from(MEDIA_BUCKET).remove([row.storage_path]);
 return {id:input.id,cleanupPending:!!oldError};
}
export async function listMedia(context:any, workspace:string):Promise<MediaRow[]> {
 // RLS decides each row; source references retain their original permissions and physical file.
 const db=context.supabase;
 const {data:rows,error}=await db.from('provider_media').select('id,file_name,content_type,category,created_at,expires_on,driver_id').eq('workspace_id',workspace).order('created_at',{ascending:false}).limit(200);
 if(error)throw new Error('Media Library awaits its approved private-storage update.');
 const [drivers,credentials,vehicles]=await Promise.all([
  db.from('driver_employee_documents').select('id,file_name,content_type,created_at,driver_id').eq('workspace_id',workspace).order('created_at',{ascending:false}).limit(200),
  db.from('provider_credentials').select('id,label,document_name,doc_path,created_at,expires_at').eq('workspace_id',workspace).not('doc_path','is',null).order('created_at',{ascending:false}).limit(200),
  db.from('vehicle_media').select('id,vehicle_id,slot,file_name,content_type,created_at').eq('workspace_id',workspace).order('created_at',{ascending:false}).limit(200),
 ]);
 return [
  ...(rows??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type,category:r.category,uploadedAt:r.created_at,expiresOn:r.expires_on,driverId:r.driver_id,source:'library' as const})),
  ...(drivers.data??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type??'application/pdf',category:'Driver Identification',uploadedAt:r.created_at,expiresOn:null,driverId:r.driver_id,source:'driver' as const})),
  ...(credentials.data??[]).map((r:any)=>({id:r.id,name:r.document_name??r.label,type:/\.(png|jpg|jpeg|webp)$/i.test(r.doc_path)?'image/'+r.doc_path.split('.').pop():'application/pdf',category:'Business',uploadedAt:r.created_at,expiresOn:r.expires_at,source:'credential' as const})),
  ...(vehicles.data??[]).map((r:any)=>({id:r.id,name:r.file_name,type:r.content_type,category:r.slot==='insurance'?'Insurance':'Fleet',uploadedAt:r.created_at,expiresOn:null,vehicleId:r.vehicle_id,slot:r.slot,source:'vehicle' as const})),
 ];
}
/** Expired, dated files this signed-in person may already open, minus those they dismissed within the last seven days. The database keeps the per-person record. */
export async function listMediaAlerts(context:any,workspace:string):Promise<MediaAlert[]>{
 const {data,error}=await context.supabase.rpc('media_expiry_alerts',{_ws:workspace});
 if(error)throw new Error('Expiration alerts are unavailable.');
 return ((data??[]) as any[]).map(r=>({source:r.source,id:r.document_id,name:r.file_name,category:r.category,expiresOn:r.expires_on}));
}
export async function dismissMediaAlert(context:any,workspace:string,source:MediaAlert['source'],id:string){
 const {data,error}=await context.supabase.rpc('media_expiry_dismiss',{_ws:workspace,_source:source,_document:id});
 if(error||data!==true)throw new Error('This alert is no longer current. Reload to see the latest status.');
 return {ok:true};
}
export async function listVehicleMedia(context:any,vehicleId:string){
 const {data:vehicle,error}=await context.supabase.from('vehicles').select('id,workspace_id').eq('id',vehicleId).maybeSingle();
 if(error||!vehicle?.workspace_id)throw new Error('Vehicle unavailable.');
 await requireVehicleAccess(context,vehicle.workspace_id,vehicleId);
 const {data,error:readError}=await context.supabase.from('vehicle_media').select('id,vehicle_id,slot,file_name,storage_path,content_type,created_at').eq('vehicle_id',vehicleId).order('slot',{ascending:true});
 if(readError)throw new Error('Vehicle files unavailable.');
 return data??[];
}
export async function openMedia(context:any,id:string,source:MediaRow['source']) {
 const db=context.supabase;
 const table=source==='library'?'provider_media':source==='driver'?'driver_employee_documents':source==='vehicle'?'vehicle_media':'provider_credentials';
 const {data:row,error}=await db.from(table).select('*').eq('id',id).maybeSingle();
 if(error||!row)throw new Error('Private file unavailable.');
 if(source==='vehicle')await requireVehicleAccess(context,row.workspace_id,row.vehicle_id);else if(!(source==='credential'&&row.provider_user_id===context.userId))await requireMediaAccess(context,row.workspace_id,row.driver_id??null); // own credentials: row and storage rules decide, so documents saved before business linkage still open
 if(source==='driver' && row.storage_path?.startsWith(`${row.driver_id}/dropbox-`)){const {readDropboxEmployeeDocument}=await import('./dropbox-documents.server');return readDropboxEmployeeDocument(context,id);}
 if(source==='credential' && row.doc_path?.includes('/dropbox-')){const {readDropboxCredential}=await import('./dropbox-documents.server');return readDropboxCredential(context,id);}
 const {data,error:signError}=await db.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).createSignedUrl(source==='credential'?row.doc_path:row.storage_path,60);
 if(signError||!data?.signedUrl)throw new Error('Private file unavailable.');return {url:data.signedUrl};
}

const sourceMediaInput=z.object({
 source:z.enum(['driver','credential','vehicle']),id:z.string().uuid().optional(),driverId:z.string().uuid().optional(),vehicleId:z.string().uuid().optional(),slot:z.enum(['insurance','photo1','photo2','photo3']).optional(),storage:z.enum(['existing','dropbox']).default('existing'),
}).strict();
type Source= z.infer<typeof sourceMediaInput>['source'];
function extension(type:string){return type==='application/pdf'?'pdf':type==='image/png'?'png':type==='image/jpeg'?'jpg':'webp';}
async function storeSourceBytes(context:any,source:Source,storage:'existing'|'dropbox',workspace:string,driverId:string|null,path:string,file:File,bytes:Uint8Array){
 if(storage==='dropbox'){
  if(source==='vehicle')throw new Error('Dropbox is not available for vehicle slots.');
  const {writeDropboxSource}=await import('./dropbox-documents.server');await writeDropboxSource(context,source,workspace,driverId,path,file.type,bytes);return;
 }
 const {error}=await context.supabase.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).upload(path,file,{contentType:file.type,upsert:false});if(error)throw new Error('Private upload failed.');
}
async function removeSourceBytes(context:any,source:Source,workspace:string,driverId:string|null,path:string){
 if(source!=='vehicle'&&(source==='driver'?path.startsWith(`${driverId}/dropbox-`):path.includes('/dropbox-'))){
  const {removeDropboxSource}=await import('./dropbox-documents.server');await removeDropboxSource(context,source,workspace,driverId,path);return;
 }
 const {error}=await context.supabase.storage.from(source==='driver'?'driver-employee-docs':MEDIA_BUCKET).remove([path]);if(error)throw new Error('Private cleanup failed.');
}
async function authorizedSource(context:any,input:z.infer<typeof sourceMediaInput>){
 const db=context.supabase,{source,id}=input;
 if(source==='driver'){
  if(id){const {data:row,error}=await db.from('driver_employee_documents').select('*').eq('id',id).maybeSingle();if(error||!row)throw new Error('Private file unavailable.');if(input.driverId&&row.driver_id!==input.driverId)throw new Error('Private file unavailable.');await requireMediaAccess(context,row.workspace_id,row.driver_id);return {row,recordId:row.driver_id as string,workspace:row.workspace_id as string};}
  if(!input.driverId)throw new Error('Driver required.');const {data:driver,error}=await db.from('drivers').select('id,workspace_id').eq('id',input.driverId).maybeSingle();if(error||!driver?.workspace_id)throw new Error('Driver unavailable.');await requireMediaAccess(context,driver.workspace_id,input.driverId);return {row:null,recordId:input.driverId,workspace:driver.workspace_id as string};
 }
 if(source==='vehicle'){
  if(id){const {data:row,error}=await db.from('vehicle_media').select('*').eq('id',id).maybeSingle();if(error||!row)throw new Error('Private file unavailable.');if((input.vehicleId&&row.vehicle_id!==input.vehicleId)||(input.slot&&row.slot!==input.slot))throw new Error('Private file unavailable.');await requireVehicleAccess(context,row.workspace_id,row.vehicle_id);return {row,recordId:row.vehicle_id as string,workspace:row.workspace_id as string,slot:row.slot as VehicleSlot};}
  if(!input.vehicleId||!input.slot)throw new Error('Vehicle and file slot required.');const {data:vehicle,error}=await db.from('vehicles').select('id,workspace_id').eq('id',input.vehicleId).maybeSingle();if(error||!vehicle?.workspace_id)throw new Error('Vehicle unavailable.');await requireVehicleAccess(context,vehicle.workspace_id,input.vehicleId);return {row:null,recordId:input.vehicleId,workspace:vehicle.workspace_id as string,slot:input.slot};
 }
 if(!id)throw new Error('Save the credential before replacing its document.');
 const {data:row,error}=await db.from('provider_credentials').select('*').eq('id',id).maybeSingle();
 if(error||!row||row.provider_user_id!==context.userId)throw new Error('Private file unavailable.');
 if(row.workspace_id)await requireMediaAccess(context,row.workspace_id);else if(input.storage==='dropbox')throw new Error('Dropbox needs a credential linked to your business.');
 return {row,recordId:null,workspace:(row.workspace_id??'') as string};
}
export async function saveSourceMedia(context:any,form:FormData){
 const input=sourceMediaInput.parse(JSON.parse(String(form.get('record')))),file=form.get('file');if(!(file instanceof File))throw new Error('Choose a file.');
 const bytes=new Uint8Array(await file.arrayBuffer());validatePrivateDocument(file.type,bytes);
 if(input.source==='vehicle'&&input.slot!=='insurance'&&!file.type.startsWith('image/'))throw new Error('Vehicle photos must be PNG, JPEG or WebP images.');
 const {row,recordId,workspace,slot}=await authorizedSource(context,input),driverId=input.source==='driver'?recordId:null;
 const oldPath=input.source==='driver'||input.source==='vehicle'?row?.storage_path:row?.doc_path;
 const id=row?.id??crypto.randomUUID(),ext=extension(file.type);
 const path=input.source==='vehicle'
  ?`media/${workspace}/vehicles/${recordId}/${slot}/${id}/${crypto.randomUUID()}`
  :input.storage==='dropbox'
   ?input.source==='driver'?`${driverId}/dropbox-${crypto.randomUUID()}.${ext}`:`credentials/${context.userId}/dropbox-${workspace}-${crypto.randomUUID()}.${ext}`
   :input.source==='driver'?`${driverId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g,'_').slice(-80)}`:`credentials/${context.userId}/${new Date().toISOString().slice(0,10)}/${crypto.randomUUID()}.${ext}`;
 await storeSourceBytes(context,input.source,input.storage,workspace,driverId,path,file,bytes);
 const fileName=file.name.slice(0,200);
 try{
  if(input.source==='driver'){
   if(row){const {data,error}=await context.supabase.from('driver_employee_documents').update({file_name:fileName,storage_path:path,content_type:file.type}).eq('id',id).eq('storage_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('Document changed before replacement. Reload and retry.');}
   else{const {error}=await context.supabase.from('driver_employee_documents').insert({id,driver_id:recordId,file_name:fileName,storage_path:path,content_type:file.type});if(error)throw new Error('File record was not saved.');}
  }else if(input.source==='vehicle'){
   if(row){const {data,error}=await context.supabase.from('vehicle_media').update({file_name:fileName,storage_path:path,content_type:file.type}).eq('id',id).eq('storage_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('File changed before replacement. Reload and retry.');}
   else{const {error}=await context.supabase.from('vehicle_media').insert({id,workspace_id:workspace,vehicle_id:recordId,slot,file_name:fileName,storage_path:path,content_type:file.type});if(error)throw new Error('This vehicle slot may already have a file. Reload and retry.');}
  }else{
   let query=context.supabase.from('provider_credentials').update({doc_path:path,document_name:fileName}).eq('id',id).eq('provider_user_id',context.userId);if(oldPath)query=query.eq('doc_path',oldPath);
   const {data,error}=await query.select('id').maybeSingle();if(error||!data)throw new Error('Document changed before replacement. Reload and retry.');
  }
 }catch(e){try{await removeSourceBytes(context,input.source,workspace,driverId,path);}catch{throw new Error('File was not saved; private cleanup is pending. The previous file is unchanged.');}throw e;}
 let cleanupPending=false;if(oldPath&&oldPath!==path){try{await removeSourceBytes(context,input.source,workspace,driverId,oldPath);}catch{cleanupPending=true;}}
 return {id,fileName,path,cleanupPending};
}
export async function deleteSourceMedia(context:any,id:string,source:'driver'|'credential'|'vehicle'){
 const {row,workspace}=await authorizedSource(context,{source,id,storage:'existing'}),oldPath=source==='driver'||source==='vehicle'?row?.storage_path:row?.doc_path;if(!oldPath)return {ok:true,cleanupPending:false};
 if(source==='driver'||source==='vehicle'){
  const table=source==='driver'?'driver_employee_documents':'vehicle_media';
  const {data,error}=await context.supabase.from(table).delete().eq('id',id).eq('storage_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('File changed before deletion. Reload and retry.');
 }else{
  const {data,error}=await context.supabase.from('provider_credentials').update({doc_path:null,document_name:null}).eq('id',id).eq('provider_user_id',context.userId).eq('doc_path',oldPath).select('id').maybeSingle();if(error||!data)throw new Error('Document changed before deletion. Reload and retry.');
 }
 let cleanupPending=false;try{await removeSourceBytes(context,source,workspace,source==='driver'?row.driver_id:null,oldPath);}catch{cleanupPending=true;}return {ok:true,cleanupPending};
}
