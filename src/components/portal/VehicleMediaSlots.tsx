import {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import {deleteSourceProviderMedia,listVehicleSourceMedia,openProviderMedia,saveSourceProviderMedia} from '@/lib/media-library.functions';
import type {VehicleSlot} from '@/lib/media-library-rules';
import {CompactUploadRow} from './CompactUploadRow';
import {usePortalPreview} from './preview-data';

type VehicleMedia={id:string;vehicle_id:string;slot:VehicleSlot;file_name:string;storage_path:string;content_type:string;created_at:string};
const SLOT_LABELS:Record<VehicleSlot,string>={insurance:'Vehicle insurance document',photo1:'Vehicle photo 1',photo2:'Vehicle photo 2',photo3:'Vehicle photo 3'};
const SLOTS=Object.keys(SLOT_LABELS) as VehicleSlot[];
const DEMO:Partial<Record<VehicleSlot,VehicleMedia>>={
 insurance:{id:'00000000-0000-4000-8000-0000000000e1',vehicle_id:'preview-vehicle',slot:'insurance',file_name:'Vehicle insurance.pdf',storage_path:'preview/insurance',content_type:'application/pdf',created_at:'2026-12-12T02:10:00Z'},
 photo1:{id:'00000000-0000-4000-8000-0000000000e2',vehicle_id:'preview-vehicle',slot:'photo1',file_name:'Vehicle photo 1.png',storage_path:'preview/photo1',content_type:'image/png',created_at:'2026-12-12T02:11:00Z'},
};
/** Independent optional files on the saved vehicle. No upload is part of the vehicle form submission. */
export function VehicleMediaSlots({vehicleId}:{vehicleId?:string}){
 const preview=usePortalPreview(),qc=useQueryClient(),save=useServerFn(saveSourceProviderMedia),remove=useServerFn(deleteSourceProviderMedia),open=useServerFn(openProviderMedia);
 const [demo,setDemo]=useState<Partial<Record<VehicleSlot,VehicleMedia>>>(vehicleId&&preview.examples!==false?DEMO:{});
 const key=['vehicle-media',vehicleId];
 const q=useQuery({queryKey:key,enabled:!!vehicleId&&!preview.active,queryFn:()=>listVehicleSourceMedia({data:{vehicleId:vehicleId!}})});
 const rows:VehicleMedia[]=preview.active?Object.values(demo):q.data??[];
 async function refresh(){await Promise.all([qc.invalidateQueries({queryKey:key}),qc.invalidateQueries({queryKey:['provider-media']})]);}
 async function upload(slot:VehicleSlot,file:File,replace:boolean){
  if(!vehicleId)throw new Error('Save the vehicle before adding files.');
  const current=rows.find(r=>r.slot===slot);
  if(preview.active){setDemo(old=>({...old,[slot]:{id:replace&&current?current.id:crypto.randomUUID(),vehicle_id:vehicleId,slot,file_name:file.name,storage_path:`preview/${file.name}`,content_type:file.type,created_at:new Date().toISOString()}}));toast.info(replace?'Preview file replaced — nothing saved.':'Preview file added — nothing saved.');return;}
  const form=new FormData();form.set('file',file);form.set('record',JSON.stringify({source:'vehicle',vehicleId,slot,id:replace?current?.id:undefined,storage:'existing'}));
  const result=await save({data:form});await refresh();toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'File saved; previous-file cleanup is pending.':replace?'File replaced':'File added');
 }
 async function show(row:VehicleMedia){
  if(preview.active){toast.info('Preview reference — no private file opened.');return;}
  const w=window.open('','_blank');if(w)w.opener=null;
  try{const result=await open({data:{id:row.id,source:'vehicle'}});let url:string;if('url'in result)url=result.url;else{const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:result.contentType}));setTimeout(()=>URL.revokeObjectURL(url),60000);}if(w)w.location.href=url;else window.location.href=url;}catch(e){w?.close();toast.error(e instanceof Error?e.message:'File unavailable.');}
 }
 async function deleteFile(slot:VehicleSlot){
  const current=rows.find(r=>r.slot===slot);if(!current)return;
  if(preview.active){setDemo(old=>{const next={...old};delete next[slot];return next;});toast.info('Preview file removed — nothing saved.');return;}
  const result=await remove({data:{id:current.id,source:'vehicle',confirmed:true}});await refresh();toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'File removed; private cleanup is pending.':'File deleted');
 }
 return <section className="portal-dialog-section sm:col-span-2 space-y-3" aria-label="Vehicle documents and photos">
  <div><h3 className="ds-label text-ds-primary">Vehicle documents and photos</h3><p className="ds-caption">All four slots are optional. No photo angles or expiration dates are required.</p></div>
  {SLOTS.map(slot=>{const current=rows.find(r=>r.slot===slot)??null;return <CompactUploadRow key={slot} label={SLOT_LABELS[slot]} fileName={current?.file_name??null} accept={slot==='insurance'?'application/pdf,image/png,image/jpeg,image/webp':'image/png,image/jpeg,image/webp'} disabled={!vehicleId||(!preview.active&&(q.isLoading||q.isError))} onOpen={()=>current?show(current):undefined} onUpload={(file,replace)=>upload(slot,file,replace)} onDelete={()=>deleteFile(slot)}/>;})}
  {!vehicleId?<p className="ds-caption">Save the vehicle before adding optional files.</p>:<Link to="/portal/media" search={{driver:null}} className="ds-caption inline-block text-ds-link underline">Vehicle files in Media Library</Link>}
  {!preview.active&&q.isError&&<p role="alert" className="ds-support text-ds-error">Vehicle files couldn’t load. Vehicle details can still be saved.</p>}
 </section>;
}
