import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { usePortalPreview } from './preview-data';

const BUCKET = 'driver-employee-docs';
/** Private per-driver employee files. Row-level and storage rules limit them to people who manage this driver in the owning business; never business insurance, never shared partners. */
export function DriverEmployeeDocuments({ driverId }: { driverId: string }) {
  const preview = usePortalPreview(), qc = useQueryClient(), input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const key = ['driver-employee-docs', driverId];
  const q = useQuery({ queryKey: key, enabled: !preview.active, queryFn: async () => {
    const { data, error } = await (supabase as any).from('driver_employee_documents').select('id,file_name,storage_path,created_at').eq('driver_id', driverId).order('created_at', { ascending: false });
    if (error) throw error; return (data ?? []) as { id: string; file_name: string; storage_path: string; created_at: string }[];
  } });
  const upload = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) return toast.error('Files must be 10 MB or smaller.');
    setBusy(true);
    const path = `${driverId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`;
    try {
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
      if (up.error) throw up.error;
      const { error } = await (supabase as any).from('driver_employee_documents').insert({ driver_id: driverId, file_name: file.name.slice(0, 200), storage_path: path, content_type: file.type || null });
      if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error; }
      toast.success('Document added'); void qc.invalidateQueries({ queryKey: key });
    } catch { toast.error('Document not saved. Only people who manage this driver can add files (PDF or image).'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const open = async (path: string) => {
    const w = window.open('', '_blank');
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
    if (error || !data?.signedUrl) { w?.close(); return toast.error('Document could not be opened.'); }
    if (w) w.location.href = data.signedUrl; else window.location.href = data.signedUrl;
  };
  return <section className="portal-dialog-section sm:col-span-2 space-y-2" aria-label="Employee documents">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h3 className="ds-label font-bold text-ds-primary">Employee documents (private)</h3>
      <button type="button" className="fleet-btn" disabled={preview.active || busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : '+ Add document'}</button>
    </div>
    <p className="ds-caption text-muted-foreground">Visible only to people who manage this driver in your business. Separate from business insurance; never shared with referral partners.</p>
    <input ref={input} type="file" accept="application/pdf,image/*" className="sr-only" aria-label="Choose employee document" onChange={e => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    {preview.active ? <p className="ds-support">Preview only — documents are not loaded or saved.</p>
      : q.isError ? <p role="alert" className="ds-support text-ds-error">Documents couldn't load.</p>
      : (q.data ?? []).length === 0 ? <p className="ds-support">{q.isLoading ? 'Loading…' : 'No employee documents yet.'}</p>
      : <ul className="divide-y divide-border text-sm">{q.data!.map(d => <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-1.5">
          <span className="truncate">{d.file_name}</span>
          <button type="button" className="underline text-ds-primary" onClick={() => void open(d.storage_path)}>Open</button>
        </li>)}</ul>}
  </section>;
}
