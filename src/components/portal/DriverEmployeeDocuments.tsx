import {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import {supabase} from '@/integrations/supabase/client';
import {deleteSourceProviderMedia,openProviderMedia,saveSourceProviderMedia} from '@/lib/media-library.functions';
import {DsSelect} from '@/components/ds/controls';
import {CompactUploadRow} from './CompactUploadRow';
import {usePortalPreview} from './preview-data';

type DriverDocument={id:string;file_name:string;storage_path:string;created_at:string};
const DEMO_DOCUMENT:DriverDocument={id:'00000000-0000-4000-8000-0000000000d1',file_name:'Driver identification.pdf',storage_path:'preview/driver-identification.pdf',created_at:'2026-12-12T02:10:00Z'};
/** Private per-driver identification. Row-level and storage rules limit every operation to authorized managers in the owning business. */
export function DriverEmployeeDocuments({driverId}:{driverId:string}){
 const preview=usePortalPreview(),qc=useQueryClient(),save=useServerFn(saveSourceProviderMedia),remove=useServerFn(deleteSourceProviderMedia),open=useServerFn(openProviderMedia);
 const [storage,setStorage]=useState<'existing'|'dropbox'>('existing'),[demo,setDemo]=useState<DriverDocument|null>(preview.examples===false?null:DEMO_DOCUMENT);
 const key=['driver-employee-docs',driverId];
 const q=useQuery({queryKey:key,enabled:!preview.active,queryFn:async()=>{
  const {data,error}=await (supabase as any).from('driver_employee_documents').select('id,file_name,storage_path,created_at').eq('driver_id',driverId).order('created_at',{ascending:false});
  if(error)throw error;return (data??[]) as DriverDocument[];
 }});
 const current=preview.active?demo:(q.data??[])[0]??null;
 async function refresh(){await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:['provider-media']})]);}
 async function upload(file:File,replace:boolean){
  if(preview.active){setDemo(old=>({id:replace&&old?old.id:crypto.randomUUID(),file_name:file.name,storage_path:`preview/${file.name}`,created_at:new Date().toISOString()}));toast.info(replace?'Preview file replaced — nothing saved.':'Preview file added — nothing saved.');return;}
  const form=new FormData();form.set('file',file);form.set('record',JSON.stringify({source:'driver',driverId,id:replace?current?.id:undefined,storage}));
  const result=await save({data:form});await refresh();toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'File saved; previous-file cleanup is pending.':replace?'Document replaced':'Document added');
 }
 async function show(){
  if(preview.active){toast.info('Preview reference — no private file opened.');return;}if(!current)return;
  const w=window.open('','_blank');if(w)w.opener=null;
  try{const result=await open({data:{id:current.id,source:'driver'}});let url:string;if('url'in result)url=result.url;else{const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:result.contentType}));setTimeout(()=>URL.revokeObjectURL(url),60000);}if(w)w.location.href=url;else window.location.href=url;}catch(e){w?.close();toast.error(e instanceof Error?e.message:'Document unavailable.');}
 }
 async function deleteFile(){
  if(preview.active){setDemo(null);toast.info('Preview file removed — nothing saved.');return;}if(!current)return;
  const result=await remove({data:{id:current.id,source:'driver',confirmed:true}});await refresh();toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'Document removed; private file cleanup is pending.':'Document deleted');
 }
 return <section className="portal-dialog-section sm:col-span-2 space-y-2" aria-label="Employee documents">
  <CompactUploadRow label="Driver’s license" fileName={current?.file_name??null} disabled={!preview.active&&(q.isLoading||q.isError)} onOpen={show} onUpload={upload} onDelete={deleteFile}/>
  <Link to="/portal/media" search={{driver:driverId}} className="ds-caption text-ds-link underline">Identification files in Media Library</Link>
  <p className="ds-caption text-muted-foreground">Visible only to people who manage this driver in your business. Separate from business insurance; never shared with referral partners.</p>
  <DsSelect aria-label="Employee document storage" value={storage} onChange={e=>setStorage(e.target.value as 'existing'|'dropbox')}><option value="existing">Existing private storage</option><option value="dropbox">Dropbox (private)</option></DsSelect>
  {!preview.active&&q.isError&&<p role="alert" className="ds-support text-ds-error">Documents couldn’t load.</p>}
  {!preview.active&&(q.data??[]).length>1&&<p className="ds-caption">Earlier identification files remain available through Media Library.</p>}
 </section>;
}
