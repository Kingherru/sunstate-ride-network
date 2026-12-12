import { describe, it, expect } from 'vitest';
import { buildPeople, formatPeopleLink } from '../src/lib/people-table';
const patients = [{ id: 'p1', first_name: 'A', last_name: 'One', default_payer_id: 'y1', relationship_links: { contactIds: ['c1', 'c2'] } }, { id: 'p2', first_name: 'B', last_name: 'Two' }];
const contacts = [{ id: 'c1', first_name: 'C', last_name: 'One', payer_id: 'y2' }, { id: 'c2', first_name: 'C', last_name: 'Two' }, { id: 'c3', company_name: 'Solo' }];
const payers = [{ id: 'y1', name: 'P1' }, { id: 'y2', name: 'P2' }, { id: 'y3', name: 'Free', phone: '555-0100', email: 'free@example.test' }, { id: 'y4', name: 'ViaPointer', linked_contact_id: 'c3' }];

describe('People table', () => {
  const r = buildPeople(patients, contacts, payers);
  it('creates exactly one row per patient, contact and payer, including standalone records', () => {
    expect(r.rows).toHaveLength(9);
    expect(r.rows.filter(x => x.kind === 'patient')).toHaveLength(2);
    expect(r.rows.filter(x => x.kind === 'contact')).toHaveLength(3);
    expect(r.rows.filter(x => x.kind === 'payer')).toHaveLength(4);
    expect(r.rows.find(x => x.key === 'payer:y3')?.links).toEqual([]);
    expect(r.rows.find(x => x.key === 'patient:p2')?.links).toEqual([]);
  });
  it('shows the same persisted contact relationship on both sides without duplicating either record', () => {
    expect(r.rows.find(x => x.key === 'patient:p1')?.links.filter(x => x.kind === 'contact').map(x => x.id)).toEqual(['c1', 'c2']);
    expect(r.rows.find(x => x.key === 'contact:c1')?.links.find(x => x.kind === 'patient')?.id).toBe('p1');
    expect(r.rows.find(x => x.key === 'contact:c2')?.links.find(x => x.kind === 'patient')?.id).toBe('p1');
  });
  it('shows payer links on patient, contact and payer rows, including legacy one-sided pointers', () => {
    expect(r.rows.find(x => x.key === 'patient:p1')?.links.some(x => x.id === 'y1')).toBe(true);
    expect(r.rows.find(x => x.key === 'contact:c1')?.links.some(x => x.id === 'y2')).toBe(true);
    expect(r.rows.find(x => x.key === 'payer:y2')?.links.some(x => x.id === 'c1')).toBe(true);
    expect(r.rows.find(x => x.key === 'payer:y4')?.links.some(x => x.id === 'c3')).toBe(true);
    expect(r.rows.find(x => x.key === 'contact:c3')?.links.some(x => x.id === 'y4')).toBe(true);
  });
  it('allows the same payer to remain linked to a patient and a contact simultaneously', () => {
    const shared = buildPeople([{ id: 'shared-p', default_payer_id: 'shared-y' }], [{ id: 'shared-c', payer_id: 'shared-y' }], [{ id: 'shared-y', name: 'Shared payer' }]);
    expect(shared.rows.find(x => x.key === 'payer:shared-y')?.links.map(x => x.id).sort()).toEqual(['shared-c', 'shared-p']);
    expect(shared.rows.find(x => x.key === 'patient:shared-p')?.links.some(x => x.id === 'shared-y')).toBe(true);
    expect(shared.rows.find(x => x.key === 'contact:shared-c')?.links.some(x => x.id === 'shared-y')).toBe(true);
  });
  it('labels linked records by their actual type', () => expect(formatPeopleLink({ kind: 'payer', id: 'y3', name: 'Free' })).toBe('Payer: Free'));
});
