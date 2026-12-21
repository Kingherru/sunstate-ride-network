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

/** Phone and email of the saved record itself; each is its own column. */
export const peopleContact = (r: PeopleRecord) => ({ phone: (r.patient ?? r.contact ?? r.payer)?.phone?.trim() ?? '', email: (r.patient ?? r.contact ?? r.payer)?.email?.trim() ?? '' });
/** Status is the saved record flag only; a record without one is never labelled active. */
export const peopleStatus = (r: PeopleRecord) => { const a = (r.patient ?? r.contact ?? r.payer)?.active; return a === true ? 'Active' : a === false ? 'Inactive' : 'Not recorded'; };
export type PeopleSortKey = 'name' | 'type' | 'phone' | 'email' | 'links' | 'status';
export type PeopleSort = { id: string; desc: boolean } | null;
export const PEOPLE_PAGE_SIZE = 20;
const sortText = (r: PeopleRecord, key: string): string => key === 'name' ? r.name : key === 'type' ? kindLabel(r.kind) : key === 'phone' ? peopleContact(r).phone.replace(/\D/g, '') : key === 'email' ? peopleContact(r).email.toLowerCase() : key === 'links' ? r.links.map(formatPeopleLink).join(', ') : key === 'status' ? peopleStatus(r) : '';
/** Search, type filter and sort run over every authorized record before paging, so no entry is unreachable and order spans the directory. Empty values sort last. */
export function peopleDirectory(all: PeopleRecord[], query: { search?: string; kind?: string; sort?: PeopleSort; page?: number }) {
  const needle = (query.search ?? '').trim().toLowerCase(), kind = query.kind ?? 'all';
  const filtered = all.filter(r => (kind === 'all' || r.kind === kind) && (!needle || [r.name, r.id, kindLabel(r.kind), peopleStatus(r), peopleContact(r).email, peopleContact(r).phone, peopleContact(r).phone.replace(/\D/g, ''), ...r.links.map(l => l.name)].filter(Boolean).join(' ').toLowerCase().includes(needle)));
  const sort = query.sort;
  const sorted = sort ? filtered.map((r, i) => ({ r, i, v: sortText(r, sort.id) })).sort((a, b) => {
    if (!a.v || !b.v) return !a.v === !b.v ? a.i - b.i : a.v ? -1 : 1;
    const result = a.v.localeCompare(b.v, undefined, { numeric: true, sensitivity: 'base' }) || a.i - b.i;
    return sort.desc ? -result : result;
  }).map(x => x.r) : filtered;
  const pages = Math.max(1, Math.ceil(sorted.length / PEOPLE_PAGE_SIZE)), page = Math.min(Math.max(0, query.page ?? 0), pages - 1);
  return { total: sorted.length, pages, page, rows: sorted.slice(page * PEOPLE_PAGE_SIZE, (page + 1) * PEOPLE_PAGE_SIZE) };
}
