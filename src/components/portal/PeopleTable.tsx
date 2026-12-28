import { useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { listContacts } from '@/lib/crm.functions';
import { listMyPayers } from '@/lib/payers.functions';
import { listSavedPatients } from '@/lib/saved-patients.functions';
import { setPayerLink } from '@/lib/people-links.functions';
import { savePatientPeople } from '@/lib/patient-people.functions';
import { buildPeople, contactName, formatPeopleLink, patientName, peopleContact, peopleStatus, type PContact, type PPatient, type PPayer, type PeopleRecord } from '@/lib/people-table';
import { updateSavedPatient } from '@/lib/saved-patients.functions';
import { listProviderPatientItinerary } from '@/lib/patient-itinerary.functions';
import { addressText, itineraryDate, itineraryTime, upcomingBookings, legSelectionKey, selectItineraryLegs, type PatientBooking } from '@/lib/patient-itinerary';
import type { ExportColumn } from '@/lib/table-export';
import { ContactDialog } from '@/components/dashboard/ContactsPanel';
import { PayerDialog } from '@/components/dashboard/PayersPanel';
import { PatientManagement, PATIENT_FIELD_GROUPS } from './PatientManagement';
import { SplitBoard, SplitProfile, SplitGroup, SplitFacts, SplitActions, SplitTabs, type CsvRows } from './SplitView';
import { useLegClock } from './use-leg-clock';
import { legTimeText } from '@/lib/leg-columns';
import { StatusPill } from '@/components/ds/status';
import { PatientItinerary } from './PatientItinerary';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { listDrivers } from '@/lib/fleet.functions';
import { usePortalPreview, usePortalQuery, previewBlocked, previewFixtureFor } from './preview-data';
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
const CATEGORY = { patient: 'Patients', facility: 'Facilities', broker: 'Brokers', contact: 'Contacts', payer: 'Payers' } as const;
type Category = keyof typeof CATEGORY;
/** Tab for one record, from its saved type: broker payers and broker or facility contacts get their own tabs. */
export function peopleCategory(r: PeopleRecord): Category {
  if (r.kind === 'patient') return 'patient';
  const kind = String((r.payer as { payer_type?: string | null } | null)?.payer_type ?? (r.contact as { contact_type?: string | null } | null)?.contact_type ?? '').toLowerCase();
  return kind.includes('broker') ? 'broker' : kind.includes('facil') ? 'facility' : r.kind;
}
const singular = (c: Category) => c === 'facility' ? 'Facility' : CATEGORY[c].slice(0, -1);
type Trips = { upcoming: PatientBooking[]; history: PatientBooking[] };
/** One linked patient's bookings from the existing authorized itinerary read, split into upcoming and earlier. */
function usePatientTrips(patientId: string): Trips & { loading: boolean; error: boolean } {
  const get = useServerFn(listProviderPatientItinerary);
  const q = usePortalQuery({ queryKey: ['provider-patient-itinerary', patientId], queryFn: () => get({ data: { patientId } }) });
  const all = (q.data ?? []) as PatientBooking[], upcoming = upcomingBookings(all), ids = new Set(upcoming.map(b => b.id));
  return { upcoming, history: all.filter(b => !ids.has(b.id)), loading: q.isLoading, error: q.isError };
}
const legRows = (bookings: PatientBooking[]) => bookings.flatMap(b => b.legs.map(l => ({ b, l })));
function PatientTrips({ patientId, name, mode, heading, onData }: { patientId: string; name: string; mode: keyof Trips | 'next'; heading: boolean; onData: (id: string, t: Trips) => void }) {
  const clock = useLegClock();
  const time = (s: string) => legTimeText(s, clock);
  const [picked, setPicked] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const t = usePatientTrips(patientId); onData(patientId, t);
  if (t.loading) return <p role="status" className="ds-support">Loading trips…</p>;
  if (t.error) return <p role="alert" className="ds-support">Trips for {name} are unavailable right now.</p>;
  if (mode === 'next') { const next = legRows(t.upcoming)[0]; return <SplitGroup tone="route" title={heading ? name : 'Next trip'}>{next ? <><p className="ds-body font-semibold">{itineraryDate(next.l.date)} · {next.b.type} · {next.b.service} · Leg {next.l.number} of {next.b.legs.length}</p><SplitFacts items={[["Pickup", time(next.l.pickupTime)], ["Street", next.l.pickup.street || "Not recorded"], ["Unit", next.l.pickup.unit || "Not recorded"], ["City", next.l.pickup.city || "Not recorded"], ["State", next.l.pickup.state || "Not recorded"], ["ZIP", next.l.pickup.zip || "Not recorded"]]} /><h3 className="psv-eyebrow">Going to</h3><SplitFacts items={[["Appointment", time(next.l.appointmentTime)], ["Street", next.l.dropoff.street || "Not recorded"], ["Unit", next.l.dropoff.unit || "Not recorded"], ["City", next.l.dropoff.city || "Not recorded"], ["State", next.l.dropoff.state || "Not recorded"], ["ZIP", next.l.dropoff.zip || "Not recorded"]]} /></> : <p className="ds-support">No upcoming trips.</p>}</SplitGroup>; }
  const rows = legRows(t[mode]), pick = mode === 'upcoming', keys = rows.map(({ b, l }) => legSelectionKey(b, l)), chosen = picked.filter(k => keys.includes(k));
  const download = async (format: 'pdf' | 'xlsx') => { setBusy(true); try { const { downloadPatientItinerary } = await import('@/lib/patient-itinerary-export'); await downloadPatientItinerary(selectItineraryLegs(t.upcoming, chosen), format); } catch { toast.error('Itinerary download unavailable.'); } finally { setBusy(false); } };
  return <div className="min-w-0">{heading && <h3 className="psv-eyebrow mb-2">{name}</h3>}{rows.length ? <>{pick && <div className="psv-actions mb-2" data-testid="leg-selection"><label className="ds-support flex items-center gap-2"><input type="checkbox" checked={chosen.length === keys.length} onChange={e => setPicked(e.target.checked ? keys : [])} />Select all legs</label><span role="status" className="ds-support">{chosen.length} of {keys.length} selected</span><button type="button" className="psv-btn" disabled={!chosen.length || busy} onClick={() => void download('pdf')}>Download selected PDF</button><button type="button" className="psv-btn" disabled={!chosen.length || busy} onClick={() => void download('xlsx')}>Download selected Excel</button></div>}<table className="psv-trips"><thead><tr>{pick && <th><span className="sr-only">Select</span></th>}<th>Date</th><th>Pickup</th><th>Appointment</th><th>Type</th><th>Pickup address</th><th>Drop-off address</th><th>Leg</th></tr></thead><tbody>{rows.map(({ b, l }) => <tr key={`${b.id}:${l.key}`}>{pick && <td><input type="checkbox" aria-label={`Select ${b.reference || 'trip'} leg ${l.number} of ${b.legs.length}`} checked={chosen.includes(legSelectionKey(b, l))} onChange={e => setPicked(p => e.target.checked ? [...p, legSelectionKey(b, l)] : p.filter(k => k !== legSelectionKey(b, l)))} /></td>}<td>{itineraryDate(l.date)}</td><td>{time(l.pickupTime)}</td><td>{time(l.appointmentTime)}</td><td>{b.type === 'Multi Trip' ? 'Multi Trip' : l.key === 'return' ? 'Return' : 'Pickup'}</td><td>{addressText(l.pickup)}</td><td>{addressText(l.dropoff)}</td><td>{l.number} of {b.legs.length}</td></tr>)}</tbody></table></> : <p className="ds-support">{mode === 'upcoming' ? 'No upcoming trips.' : 'No earlier trips recorded.'}</p>}</div>;
}

function PatientNotes({ patient, onSaved }: { patient: PPatient; onSaved: () => Promise<unknown> }) {
  const preview = usePortalPreview(), save = useServerFn(updateSavedPatient), saved = (patient as { notes?: string | null }).notes ?? '';
  const [value, setValue] = useState(saved), [busy, setBusy] = useState(false);
  async function go() { if (preview.active) return previewBlocked(); setBusy(true);
    try { await save({ data: { ...patient, notes: value } as never }); toast.success('Note saved.'); await onSaved(); } catch { toast.error('Note not saved. Nothing has changed.'); } finally { setBusy(false); } }
  return <><label className="ds-support block">Notes<textarea rows={4} maxLength={2000} value={value} onChange={e => setValue(e.target.value)} placeholder="Add a note for this patient" /></label><SplitActions><button type="button" className="psv-btn psv-btn-primary" disabled={busy || value === saved} onClick={() => void go()}>Save note</button></SplitActions></>;
}

/** Provider/facility People: one split view over the existing saved patients, contacts and payers. */
export function PeopleTable() {
  const preview = usePortalPreview(); const qc = useQueryClient();
  const canContact = useRecordEditAccess('contacts'), canPayer = useRecordEditAccess('payers');
  const pq = usePortalQuery({ queryKey: ['saved-patients'], queryFn: () => listSavedPatients() });
  const cq = usePortalQuery({ queryKey: ['contacts'], queryFn: () => listContacts() });
  const yq = usePortalQuery({ queryKey: ['my-payers'], queryFn: () => listMyPayers() });
  const patients = (pq.data as PPatient[] | undefined) ?? [], contacts = (cq.data as PContact[] | undefined) ?? [], payers = (yq.data as PPayer[] | undefined) ?? [];
  const activePatients = patients.filter(p => (p.kind ?? 'patient') === 'patient' && p.active !== false);
  const { rows: allRows } = buildPeople(patients, contacts, payers);
  const [tab, setTab] = useState('all'), [selectedPatient, setSelectedPatient] = useState<PPatient | null>(null);
  const trips = useRef<Record<string, Trips>>({});
  const unassigned = allRows.filter(r => r.kind === 'payer' && !r.links.some(l => l.kind === 'patient'));
  const [editing, setEditing] = useState<Editing>(null);
  const [summary, setSummary] = useState<PeopleRecord | null>(null);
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
  const record = (r: PeopleRecord) => (r.patient ?? r.contact ?? r.payer) as Record<string, any>;
  const notes = (r: PeopleRecord) => String(record(r)?.['notes'] ?? '');
  // Trips come from the patient record itself, or from the patients linked to a facility, broker, contact or payer.
  const tripPatients = (r: PeopleRecord) => r.kind === 'patient' ? [{ id: r.id, name: r.name }] : r.links.filter(l => l.kind === 'patient').map(l => ({ id: l.id, name: l.name }));
  const keep = (id: string, t: Trips) => { trips.current[id] = t; };
  const place = (r: PeopleRecord) => { const x = record(r) ?? {}; return [x['city'] ?? x['default_pickup_city'] ?? x['billing_city'], x['state'] ?? x['billing_state'], x['zip'] ?? x['billing_zip']].filter(Boolean).join(', '); };
  const count = (c: Category) => allRows.filter(r => peopleCategory(r) === c).length;
  const rows = tab === 'all' ? allRows : tab === 'assign' ? unassigned : allRows.filter(r => peopleCategory(r) === tab);
  const columns: ExportColumn<PeopleRecord>[] = [
    { label: 'Name', value: r => r.name }, { label: 'Category', value: r => singular(peopleCategory(r)) }, { label: 'Phone', value: r => peopleContact(r).phone }, { label: 'Email', value: r => peopleContact(r).email },
    { label: 'Location', value: place }, { label: 'Status', value: peopleStatus }, { label: 'Linked records', value: r => r.links.map(formatPeopleLink).join('; ') },
  ];
  const tripCsv = (title: string, name: string, bookings: PatientBooking[]): CsvRows => legRows(bookings).map(({ b, l }) => [title, name, b.reference, itineraryDate(l.date), itineraryTime(l.pickupTime), `Leg ${l.number} · ${l.name}`, addressText(l.pickup), addressText(l.dropoff), b.status, l.fareCents == null ? '' : (l.fareCents / 100).toFixed(2)]);
  const recordCsv = async (r: PeopleRecord): Promise<CsvRows> => { for (const p of tripPatients(r)) { const all = preview.active ? previewFixtureFor(['provider-patient-itinerary', p.id]) as PatientBooking[] : await listProviderPatientItinerary({ data: { patientId: p.id } }); const upcoming = upcomingBookings(all), ids = new Set(upcoming.map(b => b.id)); trips.current[p.id] = { upcoming, history: all.filter(b => !ids.has(b.id)) }; } return [...(r.patient ? PATIENT_FIELD_GROUPS.flatMap(g => g.fields.map(f => [f.label, record(r)[f.key] ?? ''])) : []), ['Notes', notes(r)], [], ['Trips', 'Patient', 'Booking', 'Date', 'Pickup time', 'Leg', 'Pickup', 'Drop-off', 'Status', 'Fare'], ...tripPatients(r).flatMap(p => { const t = trips.current[p.id]; return t ? [...tripCsv('Upcoming', p.name, t.upcoming), ...tripCsv('History', p.name, t.history)] : []; })]; };
  const detail = (r: PeopleRecord, tools?: { exportRecord: () => void; busy: boolean }) => {
    if (editing?.row.id === r.id && editing.kind === r.kind) return <>{form}</>;
    const linked = tripPatients(r), contact = peopleContact(r), editable = canEdit(r.kind, r.id), edit = () => setEditing({ kind: r.kind, row: record(r) });
    const tripList = (mode: keyof Trips | 'next') => linked.length ? <>{linked.map(p => <PatientTrips key={`${mode}:${p.id}`} patientId={p.id} name={p.name} mode={mode} heading={r.kind !== 'patient'} onData={keep} />)}</> : <p className="ds-support">No patient is linked to this record, so there are no trips to show.</p>;
    return <>
      <SplitProfile name={r.name} sub={[place(r), singular(peopleCategory(r))].filter(Boolean).join(' · ')} pill={<StatusPill status={String(peopleStatus(r))} />} actions={<>{r.patient && <button type="button" className="psv-btn psv-small" onClick={() => setSummary(r)}>View patient summary</button>}{editable ? <button type="button" className="psv-btn psv-small" aria-label={`Edit ${r.kind} ${r.name}`} onClick={edit}>{tab === 'assign' ? 'Assign payer' : 'Edit'}</button> : <span className="text-ds-muted">View only</span>}</>} />
      <SplitTabs label={`${r.name} record`} tabs={[
        { id: 'overview', label: 'Overview', content: go => <><SplitFacts items={[['Phone', contact.phone || 'Not recorded'], ['Email', contact.email || 'Not recorded'], ['Location', place(r) || 'Not recorded'], ['Account type', singular(peopleCategory(r))], ['Status', peopleStatus(r)], ['Linked records', r.links.length || 'None']]} />{tripList('next')}<SplitActions><button type="button" className="psv-btn psv-btn-primary" onClick={() => go('upcoming')}>View upcoming trips</button>{tools && <button type="button" className="psv-btn psv-small" data-export-record disabled={tools.busy} onClick={tools.exportRecord}>Download this record (CSV)</button>}</SplitActions></> },
        { id: 'upcoming', label: 'Upcoming trips', content: () => tripList('upcoming') },
        { id: 'history', label: 'Trip history', content: () => tripList('history') },
        { id: 'contacts', label: 'Contacts', content: () => <><SplitFacts items={[['Primary', r.name], ['Phone', contact.phone || 'Not recorded'], ['Email', contact.email || 'Not recorded']]} /><SplitActions>{editable && <button type="button" className="psv-btn" onClick={edit}>Add / unlink contacts</button>}</SplitActions><SplitGroup title="Linked records">{r.links.length ? <ul className="ds-body space-y-0.5 font-semibold">{r.links.map(l => { const other = allRows.find(o => o.kind === l.kind && o.id === l.id), c = other ? peopleContact(other) : null; return <li key={`${l.kind}:${l.id}`}>{formatPeopleLink(l)}{c && (c.phone || c.email) && <span className="ds-support font-normal"> · {[c.phone, c.email].filter(Boolean).join(' · ')}</span>}</li>; })}</ul> : <p className="ds-support">{r.kind === 'patient' ? 'Self-pay · no linked records' : 'Standalone · no linked records'}</p>}</SplitGroup></> },
        { id: 'notes', label: 'Notes', content: () => r.kind === 'patient' ? <PatientNotes key={r.id} patient={r.patient!} onSaved={refresh} /> : <><SplitGroup title="Saved notes"><p className="ds-body whitespace-pre-wrap" data-text-wrap>{notes(r) || 'No notes recorded.'}</p></SplitGroup>{editable && <SplitActions><button type="button" className="psv-btn" onClick={edit}>Edit notes</button></SplitActions>}</> },
      ]} />
    </>; };

  const summaryDialog = summary?.patient ? <Dialog open onOpenChange={o => { if (!o) setSummary(null); }}><DialogContent className="psv-board psv-sheet-dialog" aria-describedby={undefined}><DialogTitle>Patient summary</DialogTitle>
    <SplitProfile name={summary.name} sub={[place(summary), 'Patient'].filter(Boolean).join(' · ')} pill={<StatusPill status={String(peopleStatus(summary))} />} actions={canEdit(summary.kind, summary.id) ? <button type="button" className="psv-btn psv-btn-primary psv-small" onClick={() => { const r = summary; setSummary(null); setEditing({ kind: r.kind, row: record(r) }); }}>Edit</button> : undefined} />
    <section className="psv-sheet"><h3>Preferred driver</h3><PreferredDriverFact id={record(summary)['preferred_driver_id'] as string | null | undefined} /><p className="psv-note">Change the preferred driver in Edit. It is a suggestion for new assignments; existing assignments stay in place.</p></section>
    {PATIENT_FIELD_GROUPS.map(g => <section key={g.title} className="psv-sheet"><h3>{g.title}</h3><div className="psv-sheetgrid">{g.fields.map(f => <div key={String(f.key)}><small>{f.label}</small><b>{String(record(summary)[f.key] ?? '') || '—'}</b></div>)}</div></section>)}
    <section className="psv-sheet"><h3>Linked contacts &amp; payers</h3>{summary.links.length ? <ul className="space-y-1">{summary.links.map(l => <li key={`${l.kind}:${l.id}`}><b>{formatPeopleLink(l)}</b></li>)}</ul> : <p className="psv-note">Self-pay · no linked records</p>}</section>
    {(['upcoming', 'history'] as const).map(m => <details key={m} className="psv-sheet"><summary>{m === 'upcoming' ? 'Upcoming trips' : 'Trip history'}</summary><PatientTrips patientId={summary.patient!.id} name={summary.name} mode={m} heading={false} onData={keep} /></details>)}
  </DialogContent></Dialog> : null;
  if(selectedPatient)return <PatientItinerary key={selectedPatient.id} patientId={selectedPatient.id} patientName={patientName(selectedPatient)} onBack={()=>setSelectedPatient(null)}/>;
  return <>{summaryDialog}<SplitBoard<PeopleRecord> title="People" sub="Open a record to see trips, contacts and notes." label="People"
    actions={<><button type="button" className="psv-btn" onClick={() => setEditing({ kind: 'payer', row: { active: true, multi_load_ok: false } })}>+ Add Payer</button><button type="button" className="psv-btn" onClick={() => setEditing({ kind: 'contact', row: { contact_type: 'personal' } })}>+ Add Contact</button><button type="button" className="psv-btn psv-btn-primary" onClick={() => setEditing({ kind: 'patient', row: {} })}>+ Add Patient</button></>}
    banner={<>{editing && !editing.row.id && <div className="psv-banner">{form}</div>}{preview.active && <p className="ds-caption mt-2">Synthetic records only. Edit shows the real forms; saves and relationship changes are disabled.</p>}</>}
    tabs={[{ id: 'all', label: 'All', count: allRows.length }, ...(Object.keys(CATEGORY) as Category[]).map(c => ({ id: c, label: CATEGORY[c], count: count(c) })), ...(unassigned.length ? [{ id: 'assign', label: 'Payers to assign', count: unassigned.length }] : [])]}
    tab={tab} onTab={setTab} rows={rows} rowKey={r => r.key}
    item={r => ({ title: r.name, pill: <span className="ds-caption font-semibold">{singular(peopleCategory(r))}</span>, sub: [place(r), peopleContact(r).phone || peopleContact(r).email].filter(Boolean).join(' · ') || 'No phone or email recorded', sub2: r.links.length ? r.links.map(formatPeopleLink).join(', ') : r.kind === 'patient' ? 'Self-pay · no linked records' : 'Standalone · no linked records' })} detail={detail}
    searchPlaceholder="Search by primary details or city" searchText={r => [r.name, kindText(r.kind), singular(peopleCategory(r)), peopleContact(r).phone, peopleContact(r).email, place(r), ...r.links.map(l => l.name)].join(' ')} filterLabel="All statuses" filterOf={r => String(peopleStatus(r))}
    note="Select a record to view details" empty="No people yet. Add a patient, contact or payer."
    body={loading ? <p role="status" className="ds-support">Loading…</p> : pq.isError || cq.isError || yq.isError ? <p role="alert" className="ds-support">People are unavailable right now.</p> : undefined}
    csv={{ file: 'people', columns, record: recordCsv, recordButton: false }} /></>;
}

function PreferredDriverFact({ id }: { id?: string | null }) {
  const q = usePortalQuery({ queryKey: ['drivers'], queryFn: () => listDrivers() });
  const d = (q.data ?? []).find(x => x.id === id);
  return <p><b>{!id ? 'No preference' : d ? `${d.first_name} ${d.last_name}` : q.isLoading ? 'Loading…' : 'Saved driver · not in your current driver list'}</b></p>;
}
