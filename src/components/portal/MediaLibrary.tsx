import {useEffect,useRef,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {Upload,FileText,Image as ImageIcon,LayoutGrid,List} from 'lucide-react';
import {DsButton,DsInput,DsSelect} from '@/components/ds/controls';
import {RecordTable,type RecordColumn} from './RecordTable';
import {usePortalPreview,usePortalQuery} from './preview-data';
import {MEDIA_CATEGORIES,filterMedia,mediaStatus,type MediaAlert,type MediaRow} from '@/lib/media-library-rules';
import {validatePrivateDocument} from '@/lib/private-document-rules';
import {listProviderMedia,uploadProviderMedia,openProviderMedia,replaceProviderMedia} from '@/lib/media-library.functions';
import {MediaExpiryAlerts,useMediaExpiryAlerts} from './MediaExpiryAlerts';

const DEMO:MediaRow[]=[
 {id:'demo-id',name:'Driver identification.pdf',type:'application/pdf',category:'Driver Identification',uploadedAt:'2026-12-12T02:10:00Z',expiresOn:'2027-12-01',source:'driver',driverId:'preview-driver-2'},
 {id:'demo-image',name:'Vehicle inspection.png',type:'image/png',category:'Fleet',uploadedAt:'2026-12-11T15:34:00Z',expiresOn:null,source:'library',previewUrl:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"%3E%3Crect width="320" height="180" fill="%23F3F7FB"/%3E%3Cpath d="M55 120h210l-18-55H85z" fill="%2313335A"/%3E%3Ccircle cx="105" cy="128" r="18" fill="%23E07A1F"/%3E%3Ccircle cx="220" cy="128" r="18" fill="%23E07A1F"/%3E%3C/svg%3E'},
 {id:'demo-expired',name:'Previous insurance.pdf',type:'application/pdf',category:'Insurance',uploadedAt:'2026-12-10T13:05:00Z',expiresOn:'2026-12-10',source:'credential'},
];

function PrivateImage({row,preview}:{row:MediaRow;preview:boolean}){
 const open=useServerFn(openProviderMedia),[url,setUrl]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true,objectUrl:string|null=null;
  setUrl(null);setFailed(false);
  if(preview){setUrl(row.previewUrl??null);return()=>{active=false;};}
  void open({data:{id:row.id,source:row.source}}).then(result=>{
   let next:string;
   if('url' in result)next=result.url;
   else{const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));objectUrl=URL.createObjectURL(new Blob([bytes],{type:result.contentType}));next=objectUrl;}
   if(active)setUrl(next);else if(objectUrl)URL.revokeObjectURL(objectUrl);
  }).catch(()=>{if(active)setFailed(true);});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[row.id,row.source,row.previewUrl,preview]);
 return <div className="flex aspect-video items-center justify-center overflow-hidden rounded-ds-sm bg-ds-subtle" aria-label={failed?'Private image preview unavailable':undefined}>
  {url?<img src={url} alt="" className="size-full object-cover"/>:<ImageIcon className="size-9 text-ds-primary" aria-hidden/>}
 </div>;
}

export function MediaLibrary({workspaceId,driverId=null}:{workspaceId:string;driverId?:string|null}){
 const preview=usePortalPreview(),input=useRef<HTMLInputElement>(null),upload=useServerFn(uploadProviderMedia),open=useServerFn(openProviderMedia),demoUrls=useRef<string[]>([]);
 useEffect(()=>()=>{for(const url of demoUrls.current)URL.revokeObjectURL(url);},[]);
 const [mode,setMode]=useState('all'),[category,setCategory]=useState('all'),[search,setSearch]=useState(''),[expiry,setExpiry]=useState(''),[uploadCategory,setUploadCategory]=useState(driverId?'Driver Identification':'General'),[busy,setBusy]=useState(false),[demo,setDemo]=useState<MediaRow[]>([]),[view,setView]=useState<'gallery'|'list'>('gallery');
 const q=usePortalQuery({queryKey:['provider-media',workspaceId],queryFn:()=>listProviderMedia({data:{workspaceId}})});
 const replaceFn=useServerFn(replaceProviderMedia),replaceInput=useRef<HTMLInputElement>(null),replaceTarget=useRef<MediaRow|null>(null),alertState=useMediaExpiryAlerts();
 const today=new Date().toISOString().slice(0,10);
 // Preview uploads with a past date join the shared preview alert list; the real record is per person in the database.
 const extraDemo:MediaAlert[]=demo.filter(r=>!!r.expiresOn).map(r=>({source:'library' as const,id:r.id,name:r.name,category:r.category,expiresOn:r.expiresOn as string}));
 async function replace(file:File){const target=replaceTarget.current;if(!target)return;setBusy(true);try{validatePrivateDocument(file.type,new Uint8Array(await file.arrayBuffer()));if(preview.active){toast.info('Preview only — the file was not replaced.');return;}const form=new FormData();form.set('file',file);form.set('record',JSON.stringify(expiry?{id:target.id,expiresOn:expiry}:{id:target.id}));const r=await replaceFn({data:form});await Promise.all([q.refetch(),alertState.refresh()]);toast.success(r.cleanupPending?'File replaced; removal of the previous file is pending.':'Private file replaced');}catch(e){toast.error(e instanceof Error?e.message:'Replacement failed.');}finally{setBusy(false);replaceTarget.current=null;if(replaceInput.current)replaceInput.current.value='';}}
 const replaceButton=(r:MediaRow)=>r.source==='library'?<DsButton variant="ghost" size="sm" disabled={busy} aria-label={`Replace ${r.name}`} onClick={()=>{replaceTarget.current=r;replaceInput.current?.click();}}>Replace</DsButton>:null;
 const rows=filterMedia(preview.active?[...(preview.examples===false?[]:DEMO),...demo]:(q.data??[]),mode,category,search).filter(r=>!driverId||r.driverId===driverId);
 async function add(file:File){setBusy(true);try{validatePrivateDocument(file.type,new Uint8Array(await file.arrayBuffer()));if(preview.active){const previewUrl=file.type.startsWith('image/')?URL.createObjectURL(file):undefined;if(previewUrl)demoUrls.current.push(previewUrl);setDemo(v=>[...v,{id:crypto.randomUUID(),name:file.name,type:file.type,category:uploadCategory,uploadedAt:new Date().toISOString(),expiresOn:expiry||null,source:'library',driverId,previewUrl}]);toast.info('Preview file added — nothing saved or sent.');}else{const form=new FormData();form.set('file',file);form.set('record',JSON.stringify({workspaceId,driverId,category:uploadCategory,expiresOn:expiry||null}));await upload({data:form});await Promise.all([q.refetch(),alertState.refresh()]);toast.success('Private file uploaded');}}catch(e){toast.error(e instanceof Error?e.message:'Upload failed.');}finally{setBusy(false);if(input.current)input.current.value='';}}
 async function show(r:MediaRow){if(preview.active){toast.info('Preview reference — no private file opened.');return;}const w=window.open('','_blank');if(w)w.opener=null;try{const result=await open({data:{id:r.id,source:r.source}});let url:string;if('url' in result)url=result.url;else{const bytes=Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:result.contentType}));setTimeout(()=>URL.revokeObjectURL(url),60000);}if(w)w.location.href=url;else window.location.href=url;}catch(e){w?.close();toast.error(e instanceof Error?e.message:'File unavailable.');}}
 const columns:RecordColumn<MediaRow>[]=[{id:'file',label:'File',width:260,minWidth:180,render:r=><DsButton variant="ghost" size="sm" onClick={()=>void show(r)} title={r.name}>{r.type.startsWith('image/')?<ImageIcon className="size-4 shrink-0"/>:<FileText className="size-4 shrink-0"/>}{r.name}</DsButton>},{id:'category',label:'Category',width:170,render:r=>r.category},{id:'uploaded',label:'Uploaded',width:175,render:r=>new Date(r.uploadedAt).toLocaleString('en-US',{month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})},{id:'expiry',label:'Expiration',width:125,render:r=>r.expiresOn??'—'},{id:'status',label:'Status',width:135,render:r=><span data-media-status className={mediaStatus(r.expiresOn,today)==='Expired'?'text-ds-warning':'text-ds-primary'}>{mediaStatus(r.expiresOn,today)}</span>},{id:'replace',label:'Replace',width:110,minWidth:95,render:r=>replaceButton(r)??<span className="ds-caption">At its source</span>}];
 const uploaded=(r:MediaRow)=>new Date(r.uploadedAt).toLocaleString('en-US',{month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
 return <section className="min-w-0 space-y-4" aria-label="Media Library">
  <MediaExpiryAlerts extraDemo={extraDemo}/>
  <div className="flex flex-wrap items-center justify-between gap-2"><nav className="flex flex-wrap gap-1" aria-label="Media filters">{[['all','All'],['documents','Documents'],['images','Images']].map(([value,label])=><DsButton key={value} variant="ghost" size="sm" aria-pressed={mode===value} className={mode===value?'underline':''} onClick={()=>setMode(value??'all')}>{label}</DsButton>)}</nav><span className="ds-caption text-ds-primary">{rows.length} files</span></div>
  <div className="grid gap-3 sm:grid-cols-2"><DsInput aria-label="Search media" placeholder="Search files" value={search} onChange={e=>setSearch(e.target.value)}/><DsSelect aria-label="Media category" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{MEDIA_CATEGORIES.map(c=><option key={c}>{c}</option>)}</DsSelect></div>
  <div className="media-upload-row" role="group" aria-label="Upload a file"><label className="portal-label min-w-0">Category<DsSelect aria-label="Upload category" value={uploadCategory} onChange={e=>setUploadCategory(e.target.value)}>{MEDIA_CATEGORIES.map(c=><option key={c}>{c}</option>)}</DsSelect></label><label className="portal-label min-w-0">Expiration (optional)<DsInput aria-label="File expiration date" type="date" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label><DsButton disabled={busy} onClick={()=>input.current?.click()}><Upload className="size-4"/>{busy?'Uploading…':'Upload'}</DsButton><input ref={replaceInput} className="sr-only" type="file" aria-label="Replacement file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void replace(f);}}/><input ref={input} className="sr-only" type="file" aria-label="Upload media file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void add(f);}}/></div>
  <div className="flex gap-2" role="group" aria-label="Media layout"><DsButton size="sm" variant={view==='gallery'?'secondary':'ghost'} aria-pressed={view==='gallery'} onClick={()=>setView('gallery')}><LayoutGrid className="size-4"/>Gallery View</DsButton><DsButton size="sm" variant={view==='list'?'secondary':'ghost'} aria-pressed={view==='list'} onClick={()=>setView('list')}><List className="size-4"/>List View</DsButton></div>
  {!preview.active&&q.isError?<p role="alert" className="text-ds-error">Media Library requires its approved private-storage update.</p>:view==='list'?<RecordTable tableId="media-library" rows={rows} columns={columns} rowKey={r=>`${r.source}:${r.id}`} empty={q.isLoading&&!preview.active?'Loading files…':'No files match these filters.'}/>:<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Media gallery">
   {rows.map(r=><article key={`${r.source}:${r.id}`} className="min-w-0 rounded-ds bg-ds-subtle p-3">
    {r.type.startsWith('image/')?<PrivateImage row={r} preview={preview.active}/>:<div className="flex aspect-video items-center justify-center rounded-ds-sm bg-ds-surface"><FileText className="size-12 text-ds-primary" aria-hidden/></div>}
    <div className="mt-3 min-w-0"><DsButton variant="ghost" size="sm" className="max-w-full justify-start" onClick={()=>void show(r)} title={r.name}>{r.name}</DsButton><p className="ds-caption">{r.category} · {uploaded(r)}</p><p className="ds-support mt-1">{r.expiresOn?`Expires ${r.expiresOn}`:'No expiration date'} · <span data-media-status className={mediaStatus(r.expiresOn,today)==='Expired'?'text-ds-warning':'text-ds-primary'}>{mediaStatus(r.expiresOn,today)}</span></p>{replaceButton(r)}</div>
   </article>)}
   {!rows.length&&<p className="ds-support col-span-full py-5">{q.isLoading&&!preview.active?'Loading files…':'No files match these filters.'}</p>}
  </div>}
 </section>;
}
