import {useRef,useState} from 'react';
import {toast} from 'sonner';
import {DsButton} from '@/components/ds/controls';
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';

export function CompactUploadRow({label,fileName,disabled=false,accept='application/pdf,image/png,image/jpeg,image/webp',onOpen,onUpload,onDelete}:{
 label:string;
 fileName:string|null;
 disabled?:boolean;
 accept?:string;
 onOpen:()=>Promise<void>|void;
 onUpload:(file:File,replace:boolean)=>Promise<void>;
 onDelete:()=>Promise<void>;
}){
 const input=useRef<HTMLInputElement>(null);
 const [editing,setEditing]=useState(false),[confirming,setConfirming]=useState(false),[busy,setBusy]=useState<'upload'|'replace'|'delete'|null>(null);
 async function choose(file:File|undefined){
  if(!file||busy)return;
  const action=fileName?'replace':'upload';setBusy(action);
  try{await onUpload(file,!!fileName);setEditing(false);}catch(e){toast.error(e instanceof Error?e.message:'File was not saved. The previous file is unchanged.');}
  finally{setBusy(null);if(input.current)input.current.value='';}
 }
 async function remove(){
  if(busy)return;setBusy('delete');
  try{await onDelete();setConfirming(false);setEditing(false);}catch(e){toast.error(e instanceof Error?e.message:'File was not deleted.');}finally{setBusy(null);}
 }
 return <div className="min-w-0 space-y-2" role="group" aria-label={`${label} upload slot`}>
  <div className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-2">
   <span className="ds-label min-w-0 text-ds-primary">{label}</span>
   <div className="flex min-w-0 items-center justify-end gap-1">
    {fileName?<><DsButton type="button" variant="ghost" size="sm" className="max-w-56 min-w-0 justify-end" title={fileName} disabled={!!busy} onClick={()=>void onOpen()}>{fileName}</DsButton><DsButton type="button" variant="ghost" size="sm" className="shrink-0" disabled={disabled||!!busy} aria-expanded={editing} onClick={()=>setEditing(v=>!v)}>Edit</DsButton></>:<DsButton type="button" size="sm" disabled={disabled||!!busy} onClick={()=>input.current?.click()}>{busy==='upload'?'Uploading…':'Upload'}</DsButton>}
   </div>
  </div>
  {editing&&fileName&&<div className="flex flex-wrap justify-end gap-2" aria-label={`${label} file actions`}><DsButton type="button" size="sm" variant="secondary" disabled={!!busy} onClick={()=>input.current?.click()}>{busy==='replace'?'Replacing…':'Replace file'}</DsButton><DsButton type="button" size="sm" variant="ghost" disabled={!!busy} onClick={()=>setConfirming(true)}>Delete</DsButton></div>}
  {busy==='replace'&&<p role="status" className="ds-caption text-right">Replacing… the previous file stays available until the new file is saved.</p>}
  <input ref={input} type="file" className="sr-only" aria-label={`${fileName?'Replace':'Upload'} ${label}`} accept={accept} disabled={disabled||!!busy} onChange={e=>void choose(e.target.files?.[0])}/>
  <Dialog open={confirming} onOpenChange={open=>{if(!busy)setConfirming(open);}}><DialogContent className="theme-portal"><DialogTitle>Delete {label}?</DialogTitle><DialogDescription>This removes the private file from this field and Media Library. The previous file cannot be restored after deletion.</DialogDescription><div className="flex flex-wrap justify-end gap-2"><DsButton type="button" variant="secondary" disabled={!!busy} onClick={()=>setConfirming(false)}>Cancel</DsButton><DsButton type="button" disabled={!!busy} onClick={()=>void remove()}>{busy==='delete'?'Deleting…':'Confirm delete'}</DsButton></div></DialogContent></Dialog>
 </div>;
}
