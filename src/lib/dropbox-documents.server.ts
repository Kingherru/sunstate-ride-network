import {dropboxDocumentPath,validatePrivateDocument} from './private-document-rules';
const required=(name:string)=>{const v=process.env[name];if(!v)throw new Error('Dropbox is not configured. Add its app key, app secret and OAuth refresh token in Project Settings → Secrets.');return v;};
async function token(){const body=new URLSearchParams({grant_type:'refresh_token',refresh_token:required('DROPBOX_REFRESH_TOKEN'),client_id:required('DROPBOX_APP_KEY'),client_secret:required('DROPBOX_APP_SECRET')});const r=await fetch('https://api.dropboxapi.com/oauth2/token',{method:'POST',body});if(!r.ok)throw new Error(`Dropbox authorization failed (${r.status}). Reauthorize the app.`);const d=await r.json() as {access_token?:string};if(!d.access_token)throw new Error('Dropbox authorization unavailable.');return d.access_token;}
async function call(endpoint:string,path:string,body?:Uint8Array){const access=await token();const arg=endpoint==='upload'?{path,mode:'add',autorename:false,mute:true}: {path};const r=await fetch(`https://${endpoint==='delete_v2'?'api':'content'}.dropboxapi.com/2/files/${endpoint}`,{method:'POST',headers:{Authorization:`Bearer ${access}`,...(endpoint==='delete_v2'?{'Content-Type':'application/json'}:{'Dropbox-API-Arg':JSON.stringify(arg),'Content-Type':'application/octet-stream'})},body:endpoint==='delete_v2'?JSON.stringify(arg):body?new Blob([new Uint8Array(body)]):null});if(!r.ok)throw new Error(`Dropbox document operation failed (${r.status}).`);return r;}
/** Rechecks same-provider membership and record manage access before any remote call. */
export async function requireEmployeeDocumentAccess(context:any,driverId:string){
 const {data:driver,error}=await context.supabase.from('drivers').select('id,workspace_id').eq('id',driverId).maybeSingle();
 if(error||!driver?.workspace_id)throw new Error('Document unavailable.');
 const {data:member}=await context.supabase.from('workspace_members').select('role,is_contractor').eq('workspace_id',driver.workspace_id).eq('user_id',context.userId).is('removed_at',null).maybeSingle();
 const {data:allowed}=await context.supabase.rpc('business_record_access',{_ws:driver.workspace_id,_kind:'drivers',_id:driverId,_level:'manage'});
 if(!member||member.is_contractor||allowed!==true)throw new Error('Employee documents are private to authorized managers in the owning provider.');
 return driver.workspace_id as string;
}
export async function uploadDropboxEmployeeDocument(context:any,driverId:string,name:string,type:string,bytes:Uint8Array){
 const workspace=await requireEmployeeDocumentAccess(context,driverId);validatePrivateDocument(type,bytes);
 const extension=type==='application/pdf'?'pdf':type==='image/jpeg'?'jpg':type==='image/png'?'png':'webp';
 const stored=`${driverId}/dropbox-${crypto.randomUUID()}.${extension}`,path=dropboxDocumentPath(workspace,driverId,stored);
 await call('upload',path,bytes);
 const {error}=await context.supabase.from('driver_employee_documents').insert({driver_id:driverId,file_name:name.slice(0,200),storage_path:stored,content_type:type});
 if(error){try{await call('delete_v2',path);}catch{throw new Error('Document record failed; private Dropbox cleanup is pending. No file was shared.');}throw new Error('Document was not saved; uploaded file removed.');}
 return {ok:true};
}
export async function readDropboxEmployeeDocument(context:any,id:string){
 const {data:doc,error}=await context.supabase.from('driver_employee_documents').select('driver_id,storage_path,content_type,file_name').eq('id',id).maybeSingle();
 if(error||!doc)throw new Error('Document unavailable.');
 const workspace=await requireEmployeeDocumentAccess(context,doc.driver_id),path=dropboxDocumentPath(workspace,doc.driver_id,doc.storage_path);
 const r=await call('download',path);const bytes=new Uint8Array(await r.arrayBuffer());validatePrivateDocument(doc.content_type,bytes);
 return {base64:Buffer.from(bytes).toString('base64'),contentType:doc.content_type as string,fileName:doc.file_name as string};
}
/** For a caller the server has already verified as the driver this document belongs to (driver_own_license_file). Never call it with unverified input. */
export async function readDropboxEmployeeDocumentVerified(workspace:string,driverId:string,doc:{storage_path:string;content_type:string;file_name:string}){
 const r=await call('download',dropboxDocumentPath(workspace,driverId,doc.storage_path));const bytes=new Uint8Array(await r.arrayBuffer());validatePrivateDocument(doc.content_type,bytes);
 return {base64:Buffer.from(bytes).toString('base64'),contentType:doc.content_type,fileName:doc.file_name};
}

async function ownerBusiness(context:any){
 const {data:members,error}=await context.supabase.from('workspace_members').select('workspace_id,workspaces!inner(account_type,status)').eq('user_id',context.userId).eq('role','owner').eq('is_contractor',false).is('removed_at',null);
 if(error)throw new Error('Document ownership unavailable.');
 const owners=(members??[]).filter((m:any)=>m.workspaces.account_type==='provider'&&m.workspaces.status==='active');
 if(owners.length!==1)throw new Error('One active owning provider is required for private Dropbox documents.');
 return owners[0].workspace_id as string;
}
function credentialPath(context:any,workspace:string,stored:string){
 const prefix=`credentials/${context.userId}/dropbox-${workspace}-`;
 if(!stored.startsWith(prefix)||stored.includes('..')||stored.split('/').length!==3||!/^[-a-zA-Z0-9_./]+$/.test(stored))throw new Error('Document unavailable.');
 return `/providers/${workspace}/${stored}`;
}
export async function saveDropboxCredentialRecord(context:any,data:any,file:File){
 const workspace=await ownerBusiness(context);const bytes=new Uint8Array(await file.arrayBuffer());validatePrivateDocument(file.type,bytes);
 const extension=file.type==='application/pdf'?'pdf':file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
 const stored=`credentials/${context.userId}/dropbox-${workspace}-${crypto.randomUUID()}.${extension}`;
 const path=credentialPath(context,workspace,stored);
 // Verify an existing record before uploading; never turn a denied edit into an insert.
 if(data.id){const {data:row}=await context.supabase.from('provider_credentials').select('id').eq('id',data.id).eq('provider_user_id',context.userId).maybeSingle();if(!row)throw new Error('Credential unavailable.');}
 await call('upload',path,bytes);
 try{const {saveCredentialRecord}=await import('./credential-record.server');return await saveCredentialRecord(context,{...data,doc_path:stored});}
 catch(e){try{await call('delete_v2',path);}catch{throw new Error('Credential save failed; private Dropbox cleanup is pending.');}throw e;}
}
export async function readDropboxCredential(context:any,id:string){
 const {data:doc}=await context.supabase.from('provider_credentials').select('provider_user_id,workspace_id,doc_path,label').eq('id',id).eq('provider_user_id',context.userId).maybeSingle();
 if(!doc||doc.provider_user_id!==context.userId)throw new Error('Document unavailable.');
 const workspace=await ownerBusiness(context);if(doc.workspace_id!==workspace)throw new Error('Document unavailable.');
 const path=credentialPath(context,workspace,doc.doc_path),r=await call('download',path),bytes=new Uint8Array(await r.arrayBuffer());
 const type=doc.doc_path.endsWith('.pdf')?'application/pdf':doc.doc_path.endsWith('.jpg')?'image/jpeg':doc.doc_path.endsWith('.png')?'image/png':'image/webp';validatePrivateDocument(type,bytes);
 return {base64:Buffer.from(bytes).toString('base64'),contentType:type,fileName:doc.label as string};
}

/** Internal source-file writes recheck the same owning provider before any remote call. */
export async function writeDropboxSource(context:any,source:'driver'|'credential',workspace:string,driverId:string|null,stored:string,type:string,bytes:Uint8Array){
 validatePrivateDocument(type,bytes);
 if(source==='driver'){
  if(!driverId)throw new Error('Document unavailable.');
  const owning=await requireEmployeeDocumentAccess(context,driverId);if(owning!==workspace)throw new Error('Document unavailable.');
  await call('upload',dropboxDocumentPath(workspace,driverId,stored),bytes);return;
 }
 const owning=await ownerBusiness(context);if(owning!==workspace)throw new Error('Document unavailable.');
 await call('upload',credentialPath(context,workspace,stored),bytes);
}
export async function removeDropboxSource(context:any,source:'driver'|'credential',workspace:string,driverId:string|null,stored:string){
 if(source==='driver'){
  if(!driverId)throw new Error('Document unavailable.');
  const owning=await requireEmployeeDocumentAccess(context,driverId);if(owning!==workspace)throw new Error('Document unavailable.');
  await call('delete_v2',dropboxDocumentPath(workspace,driverId,stored));return;
 }
 const owning=await ownerBusiness(context);if(owning!==workspace)throw new Error('Document unavailable.');
 await call('delete_v2',credentialPath(context,workspace,stored));
}
