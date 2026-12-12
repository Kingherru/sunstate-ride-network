import {useServerFn} from '@tanstack/react-start';
import {Link} from '@tanstack/react-router';
import {uploadDropboxDocument,openDropboxDocument} from '@/lib/dropbox-documents.functions';
import {validatePrivateDocument} from '@/lib/private-document-rules';
import {DsButton,DsSelect} from '@/components/ds/controls';
import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { usePortalPreview } from './preview-data';

const BUCKET = 'driver-employee-docs';
/** Private per-driver employee files. Row-level and storage rules limit them to people who manage this driver in the owning business; never business insurance, never shared partners. */
export function DriverEmployeeDocuments({ driverId }: { driverId: string }) {
  const preview = usePortalPreview(), qc = useQueryClient(), input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false),[storage,setStorage]=useState("existing");
  const uploadDropbox=useServerFn(uploadDropboxDocument),openDropbox=useServerFn(openDropboxDocument);
  const key = ['driver-employee-docs', driverId];
  const q = useQuery({ queryKey: key, enabled: !preview.active, queryFn: async () => {
    const { data, error } = await (supabase as any).from('driver_employee_documents').select('id,file_name,storage_path,created_at').eq('driver_id', driverId).order('created_at', { ascending: false });
    if (error) throw error; return (data ?? []) as { id: string; file_name: string; storage_path: string; created_at: string }[];
  } });
  const upload = async (file: File) => {
    if(preview.active)return;
    if (file.size > 10 * 1024 * 1024) return toast.error('Files must be 10 MB or smaller.');
    setBusy(true);
    const path = `${driverId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`;
    try {
      validatePrivateDocument(file.type,new Uint8Array(await file.arrayBuffer()));
      if(storage==="dropbox"){const form=new FormData();form.set("driverId",driverId);form.set("file",file);await uploadDropbox({data:form});toast.success("Private document added to Dropbox");void qc.invalidateQueries({queryKey:key});return;}
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
      if (up.error) throw up.error;
      const { error } = await (supabase as any).from('driver_employee_documents').insert({ driver_id: driverId, file_name: file.name.slice(0, 200), storage_path: path, content_type: file.type || null });
      if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error; }
      toast.success('Document added'); void qc.invalidateQueries({ queryKey: key });
    } catch(e) { toast.error(e instanceof Error?e.message:"Document not saved."); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const open = async (path: string,id:string) => {
    if(preview.active)return;
    if(path.startsWith(`${driverId}/dropbox-`)){const w=window.open("","_blank");if(w)w.opener=null;try{const d=await openDropbox({data:{id}});const bytes=Uint8Array.from(atob(d.base64),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:d.contentType}));if(w)w.location.href=url;else window.location.href=url;setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){w?.close();toast.error(e instanceof Error?e.message:"Document unavailable.");}return;}
    const w = window.open('', '_blank');if(w)w.opener=null;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
    if (error || !data?.signedUrl) { w?.close(); return toast.error('Document could not be opened.'); }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };
  return <section className="portal-dialog-section sm:col-span-2 space-y-2" aria-label="Employee documents">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h3 className="ds-label font-bold text-ds-primary">Identification</h3>
      <DsButton type="button" size="sm" disabled={preview.active || busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : '+ Add document'}</DsButton>
    </div>
    <Link to="/portal/media" search={{driver:driverId}} className="ds-caption text-ds-link underline">Identification files</Link>
    <p className="ds-caption text-muted-foreground">Visible only to people who manage this driver in your business. Separate from business insurance; never shared with referral partners.</p>
    <DsSelect aria-label="Employee document storage" value={storage} onChange={e=>setStorage(e.target.value)}><option value="existing">Existing private storage</option><option value="dropbox">Dropbox (private)</option></DsSelect>
    <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" aria-label="Choose employee document" onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    {preview.active ? <p className="ds-support">Preview only — documents are not loaded or saved.</p>
      : q.isError ? <p role="alert" className="ds-support text-ds-error">Documents couldn't load.</p>
      : (q.data ?? []).length === 0 ? <p className="ds-support">{q.isLoading ? 'Loading…' : 'No employee documents yet.'}</p>
      : <ul className="divide-y divide-border text-sm">{(q.data??[]).map(d => <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-1.5">
          <DsButton type="button" size="sm" variant="ghost" className="justify-start" onClick={() => void open(d.storage_path,d.id)}>{d.file_name}</DsButton>
          <DsButton type="button" size="sm" variant="ghost" onClick={() => void open(d.storage_path,d.id)}>Open</DsButton>
        </li>)}</ul>}
  </section>;
}
