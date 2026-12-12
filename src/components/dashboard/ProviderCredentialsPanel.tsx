import {saveDropboxCredential} from '@/lib/dropbox-documents.functions';
import {deleteSourceProviderMedia,openProviderMedia,saveSourceProviderMedia} from '@/lib/media-library.functions';
import {CompactUploadRow} from '@/components/portal/CompactUploadRow';
import {DsSelect} from '@/components/ds/controls';
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DsButton, DsCheckbox } from '@/components/ds/controls';
import {RecordTable} from '@/components/portal/RecordTable';
import {
  listMyCredentials, saveCredential, deleteCredential, myCredentialStatus,
} from "@/lib/medicaid.functions";

async function openResult(result:any,w:Window|null){let url:string|null='url'in result?result.url:null;if('base64'in result){url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.base64),c=>c.charCodeAt(0))],{type:result.contentType}));const local=url;setTimeout(()=>URL.revokeObjectURL(local),60000);}if(!url)throw new Error('Document unavailable.');if(w)w.location.href=url;else window.location.href=url;}

const KIND_OPTIONS = [
  {value: "driver_license", label: "Driver License (private)"},
  { value: "general_liability", label: "General Liability Insurance" },
  { value: "auto_insurance", label: "Auto/Commercial Insurance" },
  { value: "workers_comp", label: "Workers' Compensation" },
  { value: "business_license", label: "Business License" },
  { value: "w9", label: "W-9" },
  { value: "vehicle_registration", label: "Vehicle Registration" },
  { value: "transport_permit", label: "Transportation / Local Permit" },
  { value: "professional_liability", label: "Professional Liability" },
  { value: "cargo_insurance", label: "Cargo Coverage" },
  { value: "program_credential", label: "Program Credential" },
  { value: "background_check", label: "Background Check" },
  { value: "drug_screening", label: "Drug Screening" },
  { value: "first_aid_cpr", label: "First Aid / CPR" },
  { value: "hipaa_training", label: "HIPAA Training" },
  { value: "other", label: "Other" },
];

function daysUntil(d?: string | null): number | null {
  if (!d) return null;
  const diff = Math.floor((new Date(d).getTime() - Date.now()) / 86400000);
  return diff;
}

function badgeFor(days: number | null) {
  if (days === null) return { cls: "bg-muted text-muted-foreground", label: "No expiry" };
  if (days < 0) return { cls: "bg-red-100 text-red-700", label: "Expired" };
  if (days <= 30) return { cls: "bg-orange-100 text-orange-700", label: `Expires in ${days}d` };
  return { cls: "bg-accent/15 text-accent", label: `${days}d left` };
}

export function ProviderCredentialsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listMyCredentials);
  const save = useServerFn(saveCredential);
  const del = useServerFn(deleteCredential);
  const status = useServerFn(myCredentialStatus),saveDropbox=useServerFn(saveDropboxCredential),openMedia=useServerFn(openProviderMedia),saveSource=useServerFn(saveSourceProviderMedia),deleteSource=useServerFn(deleteSourceProviderMedia);
  const [storage,setStorage]=useState("existing"),[pendingFile,setPendingFile]=useState<File|null>(null);

  const credsQ = useQuery({ queryKey: ["my-credentials"], queryFn: () => list() });
  const statusQ = useQuery({ queryKey: ["my-credential-status"], queryFn: () => status() });

  const [editing, setEditing] = useState<any | null>(null);
  const [uploading, setUploading] = useState(false);

  const saveMut = useMutation({
    mutationFn: async (payload:any)=>{const record={ id: payload.id, kind: payload.kind, label: payload.label, expires_at: payload.expires_at || null, effective_at: payload.effective_at || null, business_name: payload.business_name ?? '', accuracy_attested: payload.accuracy_attested === true, doc_path: payload.doc_path ?? null, ...(payload.document_name?{document_name:payload.document_name}:{}), required: payload.required ?? true, notes: payload.notes ?? null, insurance_carrier: payload.insurance_carrier ?? '', policy_reference: payload.policy_reference ?? '', coverage_cents: payload.coverage_cents ?? null };if(storage==='dropbox'&&pendingFile){const data=new FormData();data.set('record',JSON.stringify(record));data.set('file',pendingFile);return saveDropbox({data});}return save({data:record});},
    onSuccess: () => {
      toast.success("Credential saved");
      setEditing(null);setPendingFile(null);
      qc.invalidateQueries({ queryKey: ["my-credentials"] });
      qc.invalidateQueries({ queryKey: ["my-credential-status"] });
      qc.invalidateQueries({ queryKey: ['verification-evidence'] });
      qc.invalidateQueries({ queryKey: ['provider-badges'] });
      qc.invalidateQueries({ queryKey: ['provider-media'] });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to save"),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-credentials"] });
      qc.invalidateQueries({ queryKey: ["my-credential-status"] });
      qc.invalidateQueries({ queryKey: ['provider-media'] });
    },
  });

  async function uploadDoc(file: File): Promise<{path:string;fileName:string}> {
    const MAX = 10 * 1024 * 1024;
    const OK_EXT = [".pdf", ".jpg", ".jpeg", ".png", ".webp"];
    if (file.size > MAX) throw new Error("File is larger than 10 MB.");
    if (!OK_EXT.some((e) => file.name.toLowerCase().endsWith(e))) throw new Error("Only PDF, JPG, PNG or WebP files are allowed.");
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) throw new Error("Not signed in");
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
      const id = crypto.randomUUID();
      const path = `credentials/${uid}/${new Date().toISOString().slice(0, 10)}/${id}.${ext}`;
      const { error } = await supabase.storage.from("provider-docs").upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;
      return {path,fileName:file.name.slice(0,200)};
    } finally { setUploading(false); }
  }

  async function refreshDocuments(){await Promise.all([qc.invalidateQueries({queryKey:['my-credentials']}),qc.invalidateQueries({queryKey:['my-credential-status']}),qc.invalidateQueries({queryKey:['provider-media']})]);}
  async function uploadDocument(file:File,replace:boolean){
    if(!editing)return;
    if(editing.id){
      const form=new FormData();form.set('file',file);form.set('record',JSON.stringify({source:'credential',id:editing.id,storage}));
      const result=await saveSource({data:form});setEditing({...editing,doc_path:result.path,document_name:result.fileName});setPendingFile(null);await refreshDocuments();
      toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'File saved; previous-file cleanup is pending.':replace?'Document replaced':'Document uploaded');return;
    }
    if(storage==='dropbox'){setPendingFile(file);setEditing({...editing,document_name:file.name.slice(0,200)});return;}
    const result=await uploadDoc(file),oldPath=editing.doc_path;
    setEditing({...editing,doc_path:result.path,document_name:result.fileName});
    if(oldPath){const {error}=await supabase.storage.from('provider-docs').remove([oldPath]);if(error)toast.warning('Replacement saved; previous-file cleanup is pending.');}
  }
  async function deleteDocument(){
    if(!editing)return;
    if(editing.id&&editing.doc_path){const result=await deleteSource({data:{id:editing.id,source:'credential',confirmed:true}});await refreshDocuments();toast[result.cleanupPending?'warning':'success'](result.cleanupPending?'Document removed; private file cleanup is pending.':'Document deleted');}
    else if(editing.doc_path){const {error}=await supabase.storage.from('provider-docs').remove([editing.doc_path]);if(error)throw new Error('Document was not deleted.');}
    setEditing({...editing,doc_path:null,document_name:null});setPendingFile(null);
  }
  async function showCredential(id:string){const w=window.open('','_blank');if(w)w.opener=null;try{await openResult(await openMedia({data:{id,source:'credential'}}),w);}catch(e){w?.close();toast.error(e instanceof Error?e.message:'Document unavailable.');}}
  async function showEditingDocument(){
    if(editing?.id&&editing.doc_path)return showCredential(editing.id);
    if(!editing?.doc_path){toast.error('Save this credential before opening the selected file.');return;}
    const w=window.open('','_blank');if(w)w.opener=null;const {data,error}=await supabase.storage.from('provider-docs').createSignedUrl(editing.doc_path,60);if(error||!data?.signedUrl){w?.close();toast.error('Document unavailable.');return;}if(w)w.location.href=data.signedUrl;else window.location.href=data.signedUrl;
  }

  const items = credsQ.data ?? [];
  const invalid = statusQ.data && !statusQ.data.valid;

  return (
    <div className="bg-card border border-border rounded-sm p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight">Credentials & Compliance</h3>
          <p className="text-xs text-muted-foreground">
            Private evidence is reviewed separately. Upload presence does not prove legal sufficiency or suitable insurance.
          </p>
        </div>
        <button className="portal-btn-primary px-3 py-2 text-sm"
          onClick={() => {setPendingFile(null);setEditing({ kind: "general_liability", label: "General Liability Insurance", required: true });}}>
          + Add credential
        </button>
      </div>

      {invalid && (
        <div className="border border-red-300 bg-red-50 text-red-700 px-3 py-2 rounded-sm text-sm font-bold">
          One or more of your required credentials is expired — dispatch cannot assign new trips to you until it's renewed.
        </div>
      )}

      {editing && (
        <div className="border border-border rounded-sm p-4 grid grid-cols-2 gap-3 bg-background">
          <label className="block col-span-2">
            <span className="portal-label">Type</span>
            <select className="portal-input" value={editing.kind}
              onChange={(e) => {
                const kv = KIND_OPTIONS.find((k) => k.value === e.target.value);
                setEditing({ ...editing, kind: e.target.value, label: kv?.label ?? editing.label });
              }}>
              {KIND_OPTIONS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
          <label className="block col-span-2">
            <span className="portal-label">Label</span>
            <input className="portal-input" value={editing.label ?? ""} onChange={(e) => setEditing({ ...editing, label: e.target.value })} />
          </label>
          <label className="block">
            <span className="portal-label">Expiration date</span>
            <input type="date" className="portal-input" value={editing.expires_at ?? ""} onChange={(e) => setEditing({ ...editing, expires_at: e.target.value })} />
          </label>
          <label className="block"><span className="portal-label">Effective date (when applicable)</span><input type="date" className="portal-input" value={editing.effective_at ?? ''} onChange={e => setEditing({ ...editing, effective_at: e.target.value })} /></label>
          <label className="block col-span-2"><span className="portal-label">Business name on document</span><input className="portal-input" maxLength={200} value={editing.business_name ?? ''} onChange={e => setEditing({ ...editing, business_name: e.target.value })} /></label>
          <label className="block col-span-2"><span className="portal-label">Insurance carrier (if applicable)</span><input className="portal-input" maxLength={200} value={editing.insurance_carrier ?? ''} onChange={e => setEditing({ ...editing, insurance_carrier: e.target.value })} /></label>
          <label className="block col-span-2"><span className="portal-label">Policy / reference number (private)</span><input type="password" autoComplete="off" className="portal-input" maxLength={160} value={editing.policy_reference ?? ''} onChange={e => setEditing({ ...editing, policy_reference: e.target.value })} /></label>
          <label className="block col-span-2"><span className="portal-label">Coverage amount (USD, optional)</span><input className="portal-input portal-money-input" type="number" min="0" step="0.01" value={editing.coverage_cents == null ? '' : editing.coverage_cents / 100} onChange={e => setEditing({ ...editing, coverage_cents: e.target.value === '' ? null : Math.round(Number(e.target.value) * 100) })} /></label>
          <div className="col-span-2"><DsCheckbox label="I attest that the document and entered business details are accurate." checked={editing.accuracy_attested === true} onChange={e => setEditing({ ...editing, accuracy_attested: e.target.checked })} /></div>
          <label className="block">
            <span className="portal-label">Required for dispatch?</span>
            <select className="portal-input" value={editing.required ? "yes" : "no"} onChange={(e) => setEditing({ ...editing, required: e.target.value === "yes" })}>
              <option value="yes">Yes — block trips if expired</option>
              <option value="no">No — informational only</option>
            </select>
          </label>
          <div className="col-span-2 space-y-2">
            <CompactUploadRow label="Document" fileName={editing.document_name??pendingFile?.name??(editing.doc_path?editing.doc_path.split('/').pop():null)} disabled={uploading} onOpen={showEditingDocument} onUpload={uploadDocument} onDelete={deleteDocument}/>
            <DsSelect aria-label="Business document storage" value={storage} onChange={e=>{setStorage(e.target.value);setPendingFile(null);}}><option value="existing">Existing private storage</option><option value="dropbox">Dropbox (private, up to 10 MB)</option></DsSelect>
            {pendingFile&&<p className="ds-support">Selected file is saved with this credential.</p>}
          </div>
          <label className="block col-span-2">
            <span className="portal-label">Notes</span>
            <textarea className="portal-input" rows={2} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} />
          </label>
          <div className="col-span-2 flex gap-2">
            <DsButton disabled={saveMut.isPending}
              onClick={() => saveMut.mutate(editing)}>
              {saveMut.isPending ? "Saving…" : "Save"}
            </DsButton>
            <button type="button" className="text-sm font-bold text-muted-foreground" onClick={() => {setEditing(null);setPendingFile(null);}}>Cancel</button>
          </div>
        </div>
      )}

      <RecordTable<any> tableId="provider-credentials" rows={items} rowKey={c=>c.id} empty="No credentials on file." columns={[
        {id:'credential',label:'Credential',width:260,wrap:true,render:c=><><div className="font-bold">{c.label}</div><div className="text-xs text-ds-text-2">{c.required?'Required':'Informational'}</div></>},
        {id:'expires',label:'Expires',width:170,render:c=>c.expires_at??'—'},
        {id:'status',label:'Status',minWidth:180,width:190,wrap:true,render:c=>{const b=badgeFor(daysUntil(c.expires_at));return <span className={`inline-flex text-xs font-bold uppercase px-2 py-1 rounded-sm ${b.cls}`}>{b.label}</span>;}},
        {id:'document',label:'Document',width:150,render:c=>c.doc_path?<DsButton size="sm" variant="ghost" onClick={()=>void showCredential(c.id)}>Open document</DsButton>:'—'},
        {id:'actions',label:'Actions',minWidth:150,width:170,wrap:true,render:c=><div className="portal-record-actions"><DsButton variant="ghost" size="sm" onClick={()=>{setPendingFile(null);setEditing(c);}}>Edit</DsButton><DsButton variant="ghost" size="sm" onClick={()=>confirm('Delete?')&&delMut.mutate(c.id)}>Delete</DsButton></div>},
      ]}/>
    </div>
  );
}
