/** One row per saved record, with reciprocal relationship labels and no duplicates. */
export type PPatient = { id: string; first_name?: string | null; last_name?: string | null; phone?: string | null; email?: string | null; active?: boolean | null; kind?: string | null; default_payer_id?: string | null; relationship_links?: { contactIds?: string[]; businessIds?: string[] } | null; family_update_preparation?: Record<string, unknown> | null };
export type PContact = { id: string; first_name?: string | null; last_name?: string | null; company_name?: string | null; phone?: string | null; email?: string | null; active?: boolean | null; payer_id?: string | null };
export type PPayer = { id: string; name: string; phone?: string | null; email?: string | null; active?: boolean | null; linked_contact_id?: string | null };
export type PeopleKind = 'patient' | 'contact' | 'payer';
export type PeopleLink = { kind: PeopleKind; id: string; name: string };
export type PeopleRecord = { key: string; kind: PeopleKind; id: string; name: string; patient: PPatient | null; contact: PContact | null; payer: PPayer | null; links: PeopleLink[] };
export const contactName = (c: PContact) => c.company_name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim() || 'Unnamed contact';
export const patientName = (p: PPatient) => `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || 'Unnamed patient';
const kindLabel = (kind: PeopleKind) => kind === 'patient' ? 'Patient' : kind === 'contact' ? 'Contact' : 'Payer';
const link = (kind: PeopleKind, id: string, name: string): PeopleLink => ({ kind, id, name });

/** Patients, contacts and payers each remain standalone, including unlinked payers. */
export function buildPeople(patients: PPatient[], contacts: PContact[], payers: PPayer[]) {
  const pts = patients.filter(p => (p.kind ?? 'patient') === 'patient' && p.active !== false);
  const act = contacts.filter(c => c.active !== false);
  const pay = payers.filter(p => p.active !== false);
  const payById = new Map(pay.map(p => [p.id, p]));
  const contactPayer = (c: PContact) => (c.payer_id && payById.get(c.payer_id)) || pay.find(p => p.linked_contact_id === c.id) || null;
  const patientContacts = (p: PPatient) => (p.relationship_links?.contactIds ?? []).map(id => act.find(c => c.id === id)).filter((c): c is PContact => !!c);
  const rows: PeopleRecord[] = [
    ...pts.map(p => {
      const payer = p.default_payer_id ? payById.get(p.default_payer_id) : null;
      return { key: `patient:${p.id}`, kind: 'patient' as const, id: p.id, name: patientName(p), patient: p, contact: null, payer: null,
        links: [...patientContacts(p).map(c => link('contact', c.id, contactName(c))), ...(payer ? [link('payer', payer.id, payer.name)] : [])] };
    }),
    ...act.map(c => {
      const payer = contactPayer(c);
      return { key: `contact:${c.id}`, kind: 'contact' as const, id: c.id, name: contactName(c), patient: null, contact: c, payer: null,
        links: [...pts.filter(p => p.relationship_links?.contactIds?.includes(c.id)).map(p => link('patient', p.id, patientName(p))), ...(payer ? [link('payer', payer.id, payer.name)] : [])] };
    }),
    ...pay.map(p => ({ key: `payer:${p.id}`, kind: 'payer' as const, id: p.id, name: p.name, patient: null, contact: null, payer: p,
      links: [...pts.filter(x => x.default_payer_id === p.id).map(x => link('patient', x.id, patientName(x))), ...act.filter(c => contactPayer(c)?.id === p.id).map(c => link('contact', c.id, contactName(c)))] })),
  ];
  return { rows };
}

export function formatPeopleLink(item: PeopleLink) { return `${kindLabel(item.kind)}: ${item.name}`; }
