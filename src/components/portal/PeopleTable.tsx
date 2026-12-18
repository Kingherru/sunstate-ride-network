import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { listContacts } from '@/lib/crm.functions';
import { listMyPayers } from '@/lib/payers.functions';
import { listSavedPatients } from '@/lib/saved-patients.functions';
import { setPayerLink } from '@/lib/people-links.functions';
import { savePatientPeople } from '@/lib/patient-people.functions';
import { buildPeople, contactName, formatPeopleLink, patientName, type PContact, type PPatient, type PPayer } from '@/lib/people-table';
import { ContactDialog } from '@/components/dashboard/ContactsPanel';
import { PayerDialog } from '@/components/dashboard/PayersPanel';
import { PatientManagement } from './PatientManagement';
import { RecordTable } from './RecordTable';
import { PatientItinerary } from './PatientItinerary';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { useRecordEditAccess } from './use-record-edit-access';

type Editing = { kind: 'patient' | 'contact' | 'payer'; row: Record<string, any> } | null;
type FamilyInput = { enabled: true; contactId: string; consentBasis: 'patient' | 'authorized_representative'; consentReference: string; categories: ('upcoming' | 'history' | 'day_before' | 'day_of' | 'schedule_change' | 'completion')[]; fields: ('reference' | 'status' | 'pickup_date' | 'pickup_time')[]; recipientConfirmed: boolean; reviewConfirmed: boolean };

/** Preserve an existing preparation rather than accidentally revoking it while changing only contact links. */
function familyInput(patient: PPatient): FamilyInput | null | undefined {
  const f = patient.family_update_preparation;
  if (!f || f.enabled !== true) return null;
  const categories = Array.isArray(f.categories) ? f.categories.filter((x): x is FamilyInput['categories'][number] => ['upcoming', 'history', 'day_before', 'day_of', 'schedule_change', 'completion'].includes(String(x))) : [];
  const fields = Array.isArray(f.fields) ? f.fields.filter((x): x is FamilyInput['fields'][number] => ['reference', 'status', 'pickup_date', 'pickup_time'].includes(String(x))) : [];
  if (typeof f.contactId !== 'string' || !['patient', 'authorized_representative'].includes(String(f.consentBasis)) || typeof f.consentReference !== 'string' || !categories.length || !fields.length) return undefined;
  return { enabled: true, contactId: f.contactId, consentBasis: f.consentBasis as FamilyInput['consentBasis'], consentReference: f.consentReference, categories, fields, recipientConfirmed: f.recipientConfirmed === true, reviewConfirmed: f.reviewConfirmed === true };
}

function ContactPatientLinks({ contactId, patients, onChanged }: { contactId: string; patients: PPatient[]; onChanged: () => Promise<unknown> }) {
  const preview = usePortalPreview(), save = useServerFn(savePatientPeople); const [busy, setBusy] = useState(false);
  async function toggle(patient: PPatient, linked: boolean) {
    if (preview.active) return previewBlocked();
    const family = familyInput(patient);
    if (family === undefined) { toast.error('Review this patient’s saved family-update preparation before changing contact links.'); return; }
    setBusy(true);
    try {
      const current = patient.relationship_links?.contactIds ?? [];
      const contactIds = linked ? current.filter(id => id !== contactId) : [...new Set([...current, contactId])];
      await save({ data: { patientId: patient.id, links: { contactIds, businessIds: patient.relationship_links?.businessIds ?? [] }, family } });
      toast.success(linked ? 'Contact unlinked. Both records stay saved.' : 'Contact linked to patient.'); await onChanged();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Patient link not saved.'); } finally { setBusy(false); }
  }
  return <fieldset className="min-w-0 space-y-2 rounded-ds-sm border border-ds-border p-3 sm:col-span-2"><legend className="ds-label px-1 text-ds-primary">Linked patients</legend><p className="ds-caption">Changes save immediately and appear on both records. Existing family-update preparation is preserved.</p>{patients.length ? patients.map(p => { const linked = !!p.relationship_links?.contactIds?.includes(contactId); return <label key={p.id} className="ds-body flex items-center gap-2"><input type="checkbox" disabled={busy} checked={linked} onChange={() => void toggle(p, linked)} />{patientName(p)}</label>; }) : <p className="ds-support">Add a patient first, then reopen this contact to link it.</p>}</fieldset>;
}

function PayerPatientLinks({ payerId, patients, onChanged }: { payerId: string; patients: PPatient[]; onChanged: () => Promise<unknown> }) {
  const preview = usePortalPreview(), save = useServerFn(setPayerLink); const [busy, setBusy] = useState(false);
  async function toggle(patient: PPatient, linked: boolean) {
    if (preview.active) return previewBlocked(); setBusy(true);
    try {
      const result = await save({ data: { payerId, from: linked ? { kind: 'patient', id: patient.id } : null, to: linked ? null : { kind: 'patient', id: patient.id } } });
      if ('error' in result) throw new Error(result.error);
      toast.success(linked ? 'Payer unlinked. Both records stay saved.' : 'Payer linked to patient.'); await onChanged();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Patient link not saved.'); } finally { setBusy(false); }
  }
  return <fieldset className="min-w-0 space-y-2 rounded-ds-sm border border-ds-border p-3 sm:col-span-2"><legend className="ds-label px-1 text-ds-primary">Linked patients</legend><p className="ds-caption">Changes save immediately. Linking or unlinking a patient does not remove this payer’s contact link or special rates.</p>{patients.length ? patients.map(p => { const linked = p.default_payer_id === payerId; return <label key={p.id} className="ds-body flex items-center gap-2"><input type="checkbox" disabled={busy} checked={linked} onChange={() => void toggle(p, linked)} />{patientName(p)}</label>; }) : <p className="ds-support">Add a patient first, then reopen this payer to link it.</p>}</fieldset>;
}

/** Four-column provider/facility People list over the existing saved records. */
export function PeopleTable() {
  const preview = usePortalPreview(); const qc = useQueryClient();
  const canContact = useRecordEditAccess('contacts'), canPayer = useRecordEditAccess('payers');
  const pq = usePortalQuery({ queryKey: ['saved-patients'], queryFn: () => listSavedPatients() });
  const cq = usePortalQuery({ queryKey: ['contacts'], queryFn: () => listContacts() });
  const yq = usePortalQuery({ queryKey: ['my-payers'], queryFn: () => listMyPayers() });
  const patients = (pq.data as PPatient[] | undefined) ?? [], contacts = (cq.data as PContact[] | undefined) ?? [], payers = (yq.data as PPayer[] | undefined) ?? [];
  const activePatients = patients.filter(p => (p.kind ?? 'patient') === 'patient' && p.active !== false);
  const { rows: allRows } = buildPeople(patients, contacts, payers);
  const [search,setSearch]=useState(''),[kind,setKind]=useState('all'),[page,setPage]=useState(0),[selectedPatient,setSelectedPatient]=useState<PPatient|null>(null);
  const filtered=allRows.filter(r=>(kind==='all'||r.kind===kind)&&[r.name,r.id,r.patient?.email,r.contact?.email,r.payer?.email,r.patient?.phone,r.contact?.phone,r.payer?.phone,...r.links.map(l=>l.name)].filter(Boolean).join(' ').toLowerCase().includes(search.toLowerCase()));
  const rows=filtered.slice(page*20,(page+1)*20);
  const unassigned=allRows.filter(r=>r.kind==='payer'&&!r.links.some(l=>l.kind==='patient')); 
  const [editing, setEditing] = useState<Editing>(null);
  const payerOpts = payers.filter(p => p.active !== false).map(p => ({ id: p.id, name: p.name }));
  const contactOpts = contacts.filter(c => c.active !== false).map(c => ({ id: c.id, name: contactName(c) }));
  const refresh = () => Promise.all(['saved-patients', 'contacts', 'my-payers'].map(k => qc.invalidateQueries({ queryKey: [k] })));
  const saved = () => { setEditing(null); void refresh(); };
  const canEdit = (kind: 'patient' | 'contact' | 'payer', id: string) => kind === 'patient' || (kind === 'contact' ? canContact(id) : canPayer(id));
  const form: ReactNode = editing && (editing.kind === 'patient'
    ? <PatientManagement key={editing.row.id ?? 'new-patient'} inlineRecord={editing.row} onInlineDone={saved} onViewTrips={() => {setSelectedPatient(editing.row as PPatient);setEditing(null);}} />
    : editing.kind === 'contact'
      ? <ContactDialog inline key={editing.row.id ?? 'new-contact'} contact={editing.row} payers={payerOpts} onClose={() => setEditing(null)} onSaved={saved}>{editing.row.id && <ContactPatientLinks contactId={editing.row.id} patients={activePatients} onChanged={refresh} />}</ContactDialog>
      : <PayerDialog inline key={editing.row.id ?? 'new-payer'} payer={editing.row} contacts={contactOpts} onClose={() => setEditing(null)} onSaved={saved}>{editing.row.id && <PayerPatientLinks payerId={editing.row.id} patients={activePatients} onChanged={refresh} />}</PayerDialog>);
  const loading = pq.isLoading || cq.isLoading || yq.isLoading;

  if(selectedPatient)return <PatientItinerary key={selectedPatient.id} patientId={selectedPatient.id} patientName={patientName(selectedPatient)} onBack={()=>setSelectedPatient(null)}/>;
  return <section className="portal-business-section min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="ds-label uppercase text-ds-primary">People</h2>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'patient', row: {} })}>+ Add Patient</button>
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'contact', row: { contact_type: 'personal' } })}>+ Add Contact</button>
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'payer', row: { active: true, multi_load_ok: false } })}>+ Add Payer</button>
      </div>
    </div>
    {form}
    <div className="flex flex-wrap gap-3"><label className="ds-support">Search<input className="block rounded-ds-sm border border-ds-border bg-ds-surface px-3 py-2" aria-label="Search people" placeholder="Name, email or account ID" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><label className="ds-support">Type<select className="block rounded-ds-sm border border-ds-border bg-ds-surface px-3 py-2" aria-label="People type" value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="all">All people</option><option value="patient">Patients</option><option value="contact">Contacts</option><option value="payer">Payers</option></select></label></div>
    {loading ? <p role="status" className="ds-support">Loading…</p> : pq.isError || cq.isError || yq.isError ? <p role="alert" className="ds-support">People are unavailable right now.</p>
      : <RecordTable tableId="people-records" rows={rows} rowKey={r => r.key} empty="No people yet. Add a patient, contact or payer." columns={[
        { id: 'name', label: 'Name', width: 270, minWidth: 220, wrap: true, render: r => <div className="flex min-w-0 flex-wrap items-center gap-2"><span className="font-semibold">{r.kind==='patient'?<button className="text-ds-link underline" onClick={()=>setSelectedPatient(r.patient)}>{r.name}</button>:r.name}</span>{canEdit(r.kind, r.id) && <button type="button" className="fleet-btn" aria-label={`Edit ${r.kind} ${r.name}`} onClick={() => setEditing({ kind: r.kind, row: (r.patient ?? r.contact ?? r.payer)! })}>Edit</button>}</div> },
        { id: 'type', label: 'Type', width: 130, minWidth: 110, render: r => r.kind === 'patient' ? 'Patient' : r.kind === 'contact' ? 'Contact' : 'Payer' },
        { id: 'details', label: 'Contact details', width: 250, minWidth: 200, wrap: true, render: r => { const phone = r.patient?.phone ?? r.contact?.phone ?? r.payer?.phone, email = r.patient?.email ?? r.contact?.email ?? r.payer?.email; return phone || email ? <div className="space-y-0.5"><div>{phone || '—'}</div><div className="break-all">{email || '—'}</div></div> : <span className="text-ds-muted">—</span>; } },
        { id: 'links', label: 'Linked records', width: 360, minWidth: 280, wrap: true, render: r => r.links.length ? <ul className="space-y-1">{r.links.map(l => <li key={`${l.kind}:${l.id}`}>{formatPeopleLink(l)}</li>)}</ul> : <span className="text-ds-muted">None</span> },
      ]} />}
    <div className="flex items-center gap-3"><button className="fleet-btn" disabled={!page} onClick={()=>setPage(p=>p-1)}>Previous people</button><span className="ds-support">Page {page+1} of {Math.max(1,Math.ceil(filtered.length/20))} · {filtered.length} people</span><button className="fleet-btn" disabled={(page+1)*20>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next people</button></div>
    {!!unassigned.length&&<section className="space-y-2"><h3 className="ds-label text-ds-primary">Payers to Assign</h3>{unassigned.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ds-border py-2"><span>{r.name} · Available to link to a patient</span>{canPayer(r.id)&&<button className="fleet-btn" aria-label={`Assign payer ${r.name}`} onClick={()=>setEditing({kind:'payer',row:r.payer!})}>Assign payer</button>}</div>)}</section>}
    {preview.active && <p className="ds-caption">Synthetic records only. Open / Edit shows the real forms; saves and relationship changes are disabled.</p>}
  </section>;
}
