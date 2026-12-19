import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { listContacts } from '@/lib/crm.functions';
import { listMyPayers } from '@/lib/payers.functions';
import { listSavedPatients } from '@/lib/saved-patients.functions';
import { setPayerLink } from '@/lib/people-links.functions';
import { savePatientPeople } from '@/lib/patient-people.functions';
import { buildPeople, contactName, formatPeopleLink, patientName, type PContact, type PPatient, type PPayer, type PeopleRecord } from '@/lib/people-table';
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

const kindText = (k: 'patient' | 'contact' | 'payer') => k === 'patient' ? 'Patient' : k === 'contact' ? 'Contact' : 'Payer';
const contactOf = (r: PeopleRecord) => ({ phone: r.patient?.phone ?? r.contact?.phone ?? r.payer?.phone ?? '', email: r.patient?.email ?? r.contact?.email ?? r.payer?.email ?? '' });
/** Status is the saved record flag only; a record without one is never labelled active. */
const statusOf = (r: PeopleRecord) => { const a = (r.patient ?? r.contact ?? r.payer)?.active; return a === true ? 'Active' : a === false ? 'Inactive' : 'Not recorded'; };
/** Six-column provider/facility People grid over the existing saved records. */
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
  const filtered=allRows.filter(r=>(kind==='all'||r.kind===kind)&&[r.name,r.id,kindText(r.kind),statusOf(r),contactOf(r).email,contactOf(r).phone,contactOf(r).phone.replace(/\D/g,''),...r.links.map(l=>l.name)].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const lastPage=Math.max(0,Math.ceil(filtered.length/20)-1),shown=Math.min(page,lastPage);const rows=filtered.slice(shown*20,(shown+1)*20);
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
    <div className="people-table-actions"><label className="ds-support">Search<input className="block rounded-ds-sm border border-ds-border bg-ds-surface px-3 py-2" aria-label="Search people" placeholder="Name, phone, email or linked record" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label><label className="ds-support">Type<select className="block rounded-ds-sm border border-ds-border bg-ds-surface px-3 py-2" aria-label="People type" value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="all">All people</option><option value="patient">Patients</option><option value="contact">Contacts</option><option value="payer">Payers</option></select></label></div>
    {loading ? <p role="status" className="ds-support">Loading…</p> : pq.isError || cq.isError || yq.isError ? <p role="alert" className="ds-support">People are unavailable right now.</p>
      : <RecordTable tableId="people-records" rows={rows} rowKey={r => r.key} empty="No people match. Add a patient, contact or payer." columns={[
        { id: 'name', label: 'Name', width: 220, minWidth: 160, wrap: true, sortValue: r => r.name, render: r => r.kind === 'patient' ? <button type="button" className="people-name-link" aria-label={`Upcoming trips for ${r.name}`} onClick={() => { setEditing(null); setSelectedPatient(r.patient); }}>{r.name}</button> : <span className="font-semibold">{r.name}</span> },
        { id: 'type', label: 'Type', width: 110, minWidth: 90, render: r => kindText(r.kind) },
        { id: 'details', label: 'Contact', width: 230, minWidth: 170, wrap: true, render: r => { const { phone, email } = contactOf(r); return phone || email ? <div className="space-y-0.5"><div>{phone || '—'}</div><div className="break-all">{email || '—'}</div></div> : <span className="text-ds-muted">Not recorded</span>; } },
        { id: 'links', label: 'Relationship', width: 300, minWidth: 200, wrap: true, render: r => r.links.length ? <ul className="space-y-0.5">{r.links.map(l => <li key={`${l.kind}:${l.id}`}>{formatPeopleLink(l)}</li>)}</ul> : <span className="text-ds-muted">{r.kind === 'patient' ? 'Self-pay · no linked records' : 'Standalone · no linked records'}</span> },
        { id: 'status', label: 'Status', width: 120, minWidth: 100, render: r => statusOf(r) },
        { id: 'edit', label: 'Edit', width: 96, minWidth: 84, render: r => canEdit(r.kind, r.id) ? <button type="button" className="fleet-btn" aria-label={`Edit ${r.kind} ${r.name}`} onClick={() => setEditing({ kind: r.kind, row: (r.patient ?? r.contact ?? r.payer)! })}>Edit</button> : <span className="text-ds-muted">View only</span> },
      ]} />}
    <div className="people-table-actions"><button type="button" className="fleet-btn" disabled={!shown} onClick={()=>setPage(shown-1)}>Previous people</button><span className="ds-support" role="status">Page {shown+1} of {Math.max(1,Math.ceil(filtered.length/20))} · {filtered.length} people</span><button type="button" className="fleet-btn" disabled={shown>=lastPage} onClick={()=>setPage(shown+1)}>Next people</button></div>
    {!!unassigned.length&&<section className="space-y-2 pt-2" aria-label="Payers to Assign"><h3 className="ds-label uppercase text-ds-primary">Payers to Assign</h3>
      <RecordTable tableId="payers-to-assign" rows={unassigned} rowKey={r => r.key} columns={[
        { id: 'payer', label: 'Payer', width: 260, minWidth: 180, wrap: true, render: r => <span className="font-semibold">{r.name}</span> },
        { id: 'relationship', label: 'Relationship', width: 380, minWidth: 220, wrap: true, render: r => r.links.length ? `No patient linked · ${r.links.map(formatPeopleLink).join(', ')}` : 'No patient or contact linked' },
        { id: 'action', label: 'Action', width: 150, minWidth: 130, render: r => canPayer(r.id) ? <button type="button" className="fleet-btn" aria-label={`Assign payer ${r.name}`} onClick={()=>setEditing({kind:'payer',row:r.payer!})}>Assign payer</button> : <span className="text-ds-muted">View only</span> },
      ]} /></section>}
    {preview.active && <p className="ds-caption">Synthetic records only. Open / Edit shows the real forms; saves and relationship changes are disabled.</p>}
  </section>;
}
