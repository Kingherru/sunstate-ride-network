import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Settings } from 'lucide-react';
import { toast } from 'sonner';
import { listContacts } from '@/lib/crm.functions';
import { listMyPayers } from '@/lib/payers.functions';
import { listSavedPatients } from '@/lib/saved-patients.functions';
import { setPayerLink } from '@/lib/people-links.functions';
import { buildPeople, contactName, patientName, type PContact, type PPatient, type PPayer } from '@/lib/people-table';
import { ContactDialog } from '@/components/dashboard/ContactsPanel';
import { PayerDialog } from '@/components/dashboard/PayersPanel';
import { PatientManagement } from './PatientManagement';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { useRecordEditAccess } from './use-record-edit-access';

type Target = { kind: 'patient' | 'contact'; id: string };
type Editing = { kind: 'patient' | 'contact' | 'payer'; row: Record<string, any> } | null;

function Gear({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className="ml-1 inline-grid h-6 w-6 shrink-0 place-items-center rounded-ds-sm align-middle text-ds-primary hover:bg-ds-sky focus-visible:outline-2"><Settings className="h-3.5 w-3.5" aria-hidden /></button>;
}

/** Combined provider People table over existing saved patients, contacts and payers. */
export function PeopleTable() {
  const preview = usePortalPreview(); const qc = useQueryClient();
  const link = useServerFn(setPayerLink);
  const canContact = useRecordEditAccess('contacts'), canPayer = useRecordEditAccess('payers');
  const pq = usePortalQuery({ queryKey: ['saved-patients'], queryFn: () => listSavedPatients() });
  const cq = usePortalQuery({ queryKey: ['contacts'], queryFn: () => listContacts() });
  const yq = usePortalQuery({ queryKey: ['my-payers'], queryFn: () => listMyPayers() });
  const patients = (pq.data as PPatient[] | undefined) ?? [], contacts = (cq.data as PContact[] | undefined) ?? [], payers = (yq.data as PPayer[] | undefined) ?? [];
  const { rows, unassigned } = buildPeople(patients, contacts, payers);
  const [editing, setEditing] = useState<Editing>(null);
  const [assign, setAssign] = useState<{ payer: PPayer; from: Target | null; key: string } | null>(null);
  const [choice, setChoice] = useState(''); const [busy, setBusy] = useState(false);
  const payerOpts = payers.filter(p => p.active !== false).map(p => ({ id: p.id, name: p.name }));
  const contactOpts = contacts.filter(c => c.active !== false).map(c => ({ id: c.id, name: contactName(c) }));
  const refresh = () => Promise.all(['saved-patients', 'contacts', 'my-payers'].map(k => qc.invalidateQueries({ queryKey: [k] })));
  const saved = () => { setEditing(null); void refresh(); };

  async function saveLink() {
    if (!assign) return; if (preview.active) return previewBlocked();
    const [kind, id] = choice.split(':') as ['patient' | 'contact' | 'none', string];
    if (!choice || (kind === 'none' && !assign.from)) return;
    setBusy(true);
    try {
      const r = await link({ data: { payerId: assign.payer.id, from: assign.from, to: kind === 'none' ? null : { kind, id } } });
      if ('error' in r) throw new Error(r.error);
      toast.success(kind === 'none' ? 'Payer unlinked. The payer stays saved.' : 'Payer linked.');
      setAssign(null); setChoice(''); await refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Link not saved.'); } finally { setBusy(false); }
  }
  const openAssign = (payer: PPayer, from: Target | null, key: string) => { setAssign({ payer, from, key }); setChoice(''); };
  const assignForm = (key: string) => assign?.key === key && <div role="group" aria-label={`Link ${assign.payer.name}`} className="mt-1 flex flex-wrap items-center gap-1.5 whitespace-normal">
    <select aria-label={`Link ${assign.payer.name} to`} className="portal-input h-8 min-w-0 max-w-[14rem] text-xs" value={choice} onChange={e => setChoice(e.target.value)}>
      <option value="">Choose…</option>
      {assign.from && <option value="none">Unlink</option>}
      <optgroup label="Patients">{patients.filter(p => (p.kind ?? 'patient') === 'patient' && p.active !== false).map(p => <option key={p.id} value={`patient:${p.id}`}>{patientName(p)}</option>)}</optgroup>
      <optgroup label="Contacts">{contactOpts.map(c => <option key={c.id} value={`contact:${c.id}`}>{c.name}</option>)}</optgroup>
    </select>
    <button type="button" className="fleet-btn" disabled={busy || !choice} onClick={() => void saveLink()}>Save</button>
    <button type="button" className="fleet-btn" disabled={busy} onClick={() => setAssign(null)}>Cancel</button>
  </div>;
  const payerInner = (p: PPayer | null, from: Target, key: string) => <>{p ? <span className="inline-flex max-w-full items-center"><span className="truncate">{p.name}</span>
    {canPayer(p.id) && <><Gear label={`Edit payer ${p.name}`} onClick={() => setEditing({ kind: 'payer', row: p })} /><button type="button" aria-label={`Change link for ${p.name}`} className="ds-caption ml-1 underline" onClick={() => openAssign(p, from, key)}>Link</button></>}</span> : <span className="text-muted-foreground">—</span>}{p && assignForm(key)}</>;

  const form = editing && (editing.kind === 'patient'
    ? <PatientManagement key={editing.row.id ?? 'new-patient'} inlineRecord={editing.row} onInlineDone={saved} />
    : editing.kind === 'contact'
      ? <ContactDialog inline key={editing.row.id ?? 'new-contact'} contact={editing.row} payers={payerOpts} onClose={() => setEditing(null)} onSaved={saved} />
      : <PayerDialog inline key={editing.row.id ?? 'new-payer'} payer={editing.row} contacts={contactOpts} onClose={() => setEditing(null)} onSaved={saved} />);
  const loading = pq.isLoading || cq.isLoading || yq.isLoading;

  return <section className="portal-business-section min-w-0 space-y-3">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h2 className="ds-label truncate uppercase text-ds-primary">People</h2>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'patient', row: {} })}>+ Add Patient</button>
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'contact', row: { contact_type: 'personal' } })}>+ Add Contact</button>
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: 'payer', row: { active: true, multi_load_ok: false } })}>+ Add Payer</button>
      </div>
    </div>
    {form}
    {unassigned.length > 0 && <div role="region" aria-label="Payers to Assign" className="rounded-ds-sm border border-ds-sky-border bg-ds-bg px-3 py-2">
      <h3 className="ds-caption font-bold uppercase text-ds-primary">Payers to Assign</h3>
      <ul className="mt-1 divide-y divide-ds-border">{unassigned.map(p => <li key={p.id} className="py-1.5 text-[13px]"><span className="inline-flex max-w-full items-center"><span className="truncate font-semibold">{p.name}</span>
        {canPayer(p.id) && <><Gear label={`Edit payer ${p.name}`} onClick={() => setEditing({ kind: 'payer', row: p })} /><button type="button" className="fleet-btn ml-2" onClick={() => openAssign(p, null, `u:${p.id}`)}>Assign</button></>}</span>{assignForm(`u:${p.id}`)}</li>)}</ul>
    </div>}
    {loading ? <p role="status" className="ds-support">Loading…</p> : pq.isError || cq.isError || yq.isError ? <p role="alert" className="ds-support">People are unavailable right now.</p>
      : <div className="min-w-0 overflow-x-auto"><table className="fleet-table people-table" aria-label="People">
        <thead><tr><th>Patient</th><th>Patient phone</th><th>Patient payer</th><th>Contact</th><th>Contact phone</th><th>Contact email</th><th>Contact payer</th></tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={7} className="text-muted-foreground">No people yet.</td></tr>}
          {rows.map(r => <tr key={r.key}>
            {r.first && (r.patient ? <><td rowSpan={r.span}><span className="inline-flex max-w-full items-center"><span className="truncate font-semibold">{patientName(r.patient)}</span><Gear label={`Edit patient ${patientName(r.patient)}`} onClick={() => setEditing({ kind: 'patient', row: r.patient! })} /></span></td>
              <td rowSpan={r.span}>{r.patient.phone || '—'}</td>
              <td rowSpan={r.span}>{payerInner(r.patientPayer, { kind: 'patient', id: r.patient.id }, `p:${r.patient.id}`)}</td></>
              : <><td className="text-muted-foreground">—</td><td /><td /></>)}
            {r.contact ? <><td><span className="inline-flex max-w-full items-center"><span className="truncate font-semibold">{contactName(r.contact)}</span>{canContact(r.contact.id) && <Gear label={`Edit contact ${contactName(r.contact)}`} onClick={() => setEditing({ kind: 'contact', row: r.contact! })} />}</span></td>
              <td>{r.contact.phone || '—'}</td><td>{r.contact.email || '—'}</td><td>{payerInner(r.contactPayer, { kind: 'contact', id: r.contact.id }, `c:${r.key}`)}</td></>
              : <><td className="text-muted-foreground">—</td><td /><td /><td /></>}
          </tr>)}</tbody></table></div>}
  </section>;
}
