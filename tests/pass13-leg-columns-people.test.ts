import { describe, expect, it } from 'vitest';
import { legColumns, legDateText, legDropoffDate, legPlacePart, legTimeText, type LegView } from '@/lib/leg-columns';
import { driverLegView, type DriverLeg } from '@/lib/driver-portal';
import { buildPeople, peopleDirectory, PEOPLE_PAGE_SIZE } from '@/lib/people-table';

describe('shared leg columns', () => {
  it('formats stored local dates and times without shifting the day, honoring the 24-hour preference', () => {
    expect(legDateText('2026-12-31')).toBe('12/31/26');
    expect(legDateText(null)).toBe('Not recorded');
    expect(legTimeText('15:30:00')).toBe('3:30 PM');
    expect(legTimeText('15:30:00', '24')).toBe('15:30');
    expect(legTimeText('00:05', '12')).toBe('12:05 AM');
    expect(legTimeText('')).toBe('Not recorded');
  });
  it('puts an after-midnight drop-off on the next day and leaves it unknown without a recorded time', () => {
    expect(legDropoffDate('2026-12-31', '23:40:00', '00:20:00')).toBe('2027-01-01');
    expect(legDropoffDate('2026-12-20', '09:00', '09:45')).toBe('2026-12-20');
    expect(legDropoffDate('2026-12-20', '09:00', null)).toBeNull();
  });
  it('distinguishes a withheld part from a missing one', () => {
    expect(legPlacePart({ city: 'Tampa' }, 'street', true)).toBe('Shared after acceptance');
    expect(legPlacePart({ city: 'Tampa' }, 'street', false)).toBe('Not recorded');
    expect(legPlacePart({ city: 'Tampa' }, 'state', true)).toBe('Not recorded');
  });
  it('presents an older trip row that only stored a date, time and cities', () => {
    const columns = legColumns<LegView>(l => l, { leg: false, dropoffTime: false });
    const old: LegView = { pickupDate: '2025-03-04', pickupTime: '08:00:00', pickup: { street: '1 Old Rd', city: 'Ocala' }, dropoff: { city: 'Gainesville' } };
    const text = (id: string) => columns.find(c => c.id === id)!.render(old);
    expect(columns.map(c => c.id)).toEqual(['leg_pickup_date', 'leg_pickup_time', 'leg_pickup_street', 'leg_pickup_city', 'leg_pickup_state', 'leg_pickup_zip', 'leg_appointment', 'leg_dropoff_street', 'leg_dropoff_city', 'leg_dropoff_state', 'leg_dropoff_zip']);
    expect(text('leg_pickup_date')).toBe('03/04/25');
    expect(text('leg_pickup_state')).toBe('Not recorded');
    expect(text('leg_appointment')).toBe('Not recorded');
    expect(text('leg_dropoff_street')).toBe('Not recorded');
  });
  it('shows a driver only the assigned leg, and nothing of a former assignment', () => {
    const base = { id: 'l', trip_id: 't', leg_key: 'return', leg_date: '2026-12-31', start_time: '23:40:00', end_time: '00:20:00', status: 'scheduled', completed_at: null, payout_cents: 2500, payout_kind: null, patient: 'Pat', provider_name: 'Prov', driver_id: 'd' } as const;
    const live = driverLegView({ ...base, from_address: '5 Clinic Way', from_city: 'Tampa', to_address: '7 Home St', to_city: 'Brandon', from_parts: { street: null, city: null, state: 'FL', zip: '33602', unit: 'B', building: null, accessCode: '4321' }, to_parts: null } as DriverLeg);
    const columns = legColumns<LegView>(l => l, { appointment: false, access: true });
    const text = (l: LegView, id: string) => columns.find(c => c.id === id)!.render(l);
    expect(text(live, 'leg_number')).toBe('Return');
    expect(text(live, 'leg_pickup_zip')).toBe('33602');
    expect(text(live, 'leg_pickup_access')).toBe('Unit B · Access code 4321');
    expect(text(live, 'leg_dropoff_date')).toBe('01/01/27');
    expect(text(live, 'leg_dropoff_state')).toBe('Not recorded');
    const former = driverLegView({ ...base, response_status: 'withdrawn', from_address: null, from_city: null, to_address: null, to_city: null } as DriverLeg);
    for (const id of ['leg_pickup_street', 'leg_pickup_zip', 'leg_pickup_access', 'leg_dropoff_street']) expect(text(former, id)).toBe('No longer assigned');
  });
});

describe('People directory beyond 30 entries', () => {
  const patients = Array.from({ length: 35 }, (_, i) => ({ id: `p${i}`, first_name: 'Pat', last_name: `N${String(34 - i).padStart(2, '0')}`, phone: i % 2 ? `813-555-${String(1000 + i)}` : null, email: i % 3 ? `p${String(i).padStart(2, '0')}@example.test` : null, active: true }));
  const { rows: all } = buildPeople(patients, [{ id: 'c1', first_name: 'Zed', last_name: 'Contact', phone: '111-000-0000' }], [{ id: 'y1', name: 'Alpha Payer', email: 'a@example.test' }]);
  it('reaches every authorized entry through paging', () => {
    expect(all).toHaveLength(37);
    const first = peopleDirectory(all, {}), second = peopleDirectory(all, { page: 1 });
    expect(first.total).toBe(37); expect(first.pages).toBe(2);
    expect(first.rows).toHaveLength(PEOPLE_PAGE_SIZE); expect(second.rows).toHaveLength(17);
    expect(new Set([...first.rows, ...second.rows].map(r => r.key)).size).toBe(37);
    expect(peopleDirectory(all, { page: 99 }).page).toBe(1);
  });
  it('sorts across the whole directory, not within one page, with empty values last', () => {
    const byName = [0, 1].flatMap(page => peopleDirectory(all, { sort: { id: 'name', desc: false }, page }).rows.map(r => r.name));
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })));
    expect(byName[0]).toBe('Alpha Payer'); expect(byName.at(-1)).toBe('Zed Contact');
    const byPhone = [0, 1].flatMap(page => peopleDirectory(all, { sort: { id: 'phone', desc: true }, page }).rows);
    expect(byPhone[0]!.patient?.phone).toBe('813-555-1033');
    const blanks = byPhone.findIndex(r => !(r.patient ?? r.contact ?? r.payer)?.phone);
    expect(byPhone.slice(blanks).every(r => !(r.patient ?? r.contact ?? r.payer)?.phone)).toBe(true);
    const byEmail = peopleDirectory(all, { sort: { id: 'email', desc: false } }).rows;
    expect(byEmail[0]!.name).toBe('Alpha Payer');
  });
  it('searches phone and email independently and filters by type', () => {
    expect(peopleDirectory(all, { search: '8135551033' }).rows.map(r => r.id)).toEqual(['p33']);
    expect(peopleDirectory(all, { search: 'p34@example' }).total).toBe(1);
    expect(peopleDirectory(all, { kind: 'payer' }).rows.map(r => r.name)).toEqual(['Alpha Payer']);
  });
});
