/** Pure People-table builder: patients beside linked contacts and payers, standalone rows, unassigned payers. */
export type PPatient = { id: string; first_name?: string | null; last_name?: string | null; phone?: string | null; email?: string | null; active?: boolean | null; kind?: string | null; default_payer_id?: string | null; relationship_links?: { contactIds?: string[] } | null };
export type PContact = { id: string; first_name?: string | null; last_name?: string | null; company_name?: string | null; phone?: string | null; email?: string | null; active?: boolean | null; payer_id?: string | null };
export type PPayer = { id: string; name: string; active?: boolean | null; linked_contact_id?: string | null };
export type PeopleRow = { key: string; patient: PPatient | null; patientPayer: PPayer | null; contact: PContact | null; contactPayer: PPayer | null; span: number; first: boolean };
export const contactName = (c: PContact) => c.company_name || `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim() || 'Unnamed contact';
export const patientName = (p: PPatient) => `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || 'Unnamed patient';

export function buildPeople(patients: PPatient[], contacts: PContact[], payers: PPayer[]) {
  const pay = new Map(payers.filter(p => p.active !== false).map(p => [p.id, p]));
  const act = contacts.filter(c => c.active !== false); const cById = new Map(act.map(c => [c.id, c]));
  const contactPayer = (c: PContact) => (c.payer_id && pay.get(c.payer_id)) || payers.find(p => p.active !== false && p.linked_contact_id === c.id) || null;
  const pts = patients.filter(p => (p.kind ?? 'patient') === 'patient' && p.active !== false);
  const linked = new Set<string>(); const rows: PeopleRow[] = [];
  for (const p of pts) {
    const cs = (p.relationship_links?.contactIds ?? []).map(id => cById.get(id)).filter((c): c is PContact => !!c);
    const pp = (p.default_payer_id && pay.get(p.default_payer_id)) || null;
    if (!cs.length) rows.push({ key: p.id, patient: p, patientPayer: pp, contact: null, contactPayer: null, span: 1, first: true });
    cs.forEach((c, i) => { linked.add(c.id); rows.push({ key: `${p.id}:${c.id}`, patient: p, patientPayer: pp, contact: c, contactPayer: contactPayer(c), span: cs.length, first: i === 0 }); });
  }
  for (const c of act) if (!linked.has(c.id)) rows.push({ key: `c:${c.id}`, patient: null, patientPayer: null, contact: c, contactPayer: contactPayer(c), span: 1, first: true });
  const used = new Set<string>();
  pts.forEach(p => p.default_payer_id && used.add(p.default_payer_id));
  act.forEach(c => { const x = contactPayer(c); if (x) used.add(x.id); });
  const unassigned = [...pay.values()].filter(p => !used.has(p.id));
  return { rows, unassigned };
}
