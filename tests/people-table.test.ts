import { describe, it, expect } from 'vitest';
import { buildPeople } from '../src/lib/people-table';
const patients = [{ id: 'p1', first_name: 'A', last_name: 'One', default_payer_id: 'y1', relationship_links: { contactIds: ['c1', 'c2'] } }, { id: 'p2', first_name: 'B', last_name: 'Two' }];
const contacts = [{ id: 'c1', first_name: 'C', last_name: 'One', payer_id: 'y2' }, { id: 'c2', first_name: 'C', last_name: 'Two' }, { id: 'c3', company_name: 'Solo' }];
const payers = [{ id: 'y1', name: 'P1' }, { id: 'y2', name: 'P2' }, { id: 'y3', name: 'Free' }, { id: 'y4', name: 'ViaPointer', linked_contact_id: 'c3' }];
describe('People table', () => {
  const r = buildPeople(patients, contacts, payers);
  it('puts linked contacts beside their patient with the patient payer', () => {
    const p1 = r.rows.filter(x => x.patient?.id === 'p1');
    expect(p1.map(x => x.contact?.id)).toEqual(['c1', 'c2']);
    expect(p1[0]!.patientPayer?.id).toBe('y1'); expect(p1[0]!.span).toBe(2); expect(p1[1]!.first).toBe(false);
  });
  it('shows a contact payer only beside that contact', () => {
    expect(r.rows.find(x => x.contact?.id === 'c1')!.contactPayer?.id).toBe('y2');
    expect(r.rows.find(x => x.contact?.id === 'c2')!.contactPayer).toBeNull();
  });
  it('gives unlinked patients and independent contacts their own rows', () => {
    expect(r.rows.find(x => x.patient?.id === 'p2')!.contact).toBeNull();
    const solo = r.rows.find(x => x.contact?.id === 'c3')!; expect(solo.patient).toBeNull(); expect(solo.contactPayer?.id).toBe('y4');
  });
  it('lists only payers with neither link to assign', () => expect(r.unassigned.map(p => p.id)).toEqual(['y3']));
  it('moves a payer out of Payers to Assign once linked', () => {
    const after = buildPeople([...patients.slice(0, 1), { ...patients[1]!, default_payer_id: 'y3' }], contacts, payers);
    expect(after.unassigned).toEqual([]); expect(after.rows.find(x => x.patient?.id === 'p2')!.patientPayer?.id).toBe('y3');
  });
});
