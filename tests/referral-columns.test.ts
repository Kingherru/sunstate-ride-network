import { describe, expect, it } from 'vitest';
import type { ReferralLeg } from '@/lib/trip-network.functions';
import type { NetworkReferralRow } from '@/lib/network-referrals';
import { referralAddressPart, referralLegRows, referralRowView, type ReferralLegRow } from '@/components/portal/referral-columns';
import { legColumns } from '@/lib/leg-columns';

const address = (street: string | null, city: string, zip: string | null = null, unit: string | null = null, accessCode: string | null = null) => ({ street, city, state: 'FL', zip, unit, building: null, accessCode });
const leg = (number: number, pickup: ReturnType<typeof address>, dropoff: ReturnType<typeof address>, miles: number | null): ReferralLeg => ({ id: `leg-${number}`, key: `k${number}`, sequence: number - 1, number, legCount: 4, date: '2026-12-20', pickupTime: `1${number}:00:00`, appointmentTime: null, estimatedDropoffTime: `1${number}:45:00`, estimatedMiles: miles, pickup, dropoff });
const row = (legs: ReferralLeg[], status = 'pending') => ({ key: 'r1', direction: 'received', status, offer: { status, referral_legs: legs } }) as unknown as NetworkReferralRow;
const cell = (columns: ReturnType<typeof legColumns<ReferralLegRow>>, id: string, r: ReferralLegRow) => columns.find(c => c.id === id)!.render(r);

describe('referral worksheet columns', () => {
  it('withholds exact components before acceptance but keeps the general city and state', () => {
    const general = address(null, 'Tampa');
    expect(referralAddressPart(general, 'street')).toBe('Shared after acceptance');
    expect(referralAddressPart(general, 'zip')).toBe('Shared after acceptance');
    expect(referralAddressPart(general, 'access')).toBe('Shared after acceptance');
    expect(referralAddressPart(general, 'city')).toBe('Tampa');
    expect(referralAddressPart(general, 'state')).toBe('FL');
  });
  it('reports old data as not recorded instead of guessing', () => {
    expect(referralAddressPart(undefined, 'street')).toBe('Not recorded');
    expect(referralAddressPart(address('1 Legacy unsplit address text', ''), 'city')).toBe('Not recorded');
    expect(referralAddressPart(address('1 Legacy unsplit address text', ''), 'zip')).toBe('Not recorded');
  });
  it('gives each selected Multi Trip leg its own row with original numbering and split values', () => {
    const r = row([leg(2, address('300 A St', 'Tampa', '03360', null, null), address('400 B St', 'Brandon', '33511', 'Suite B', 'GATE-1'), 6.4), leg(4, address('500 C St', 'Riverview', '33578'), address('600 D St', 'Lithia', '33547'), null), leg(2, address('dup', 'dup'), address('dup', 'dup'), 1)], 'accepted');
    const rows = referralLegRows([r]);
    expect(rows.map(x => x.leg?.number)).toEqual([2, 4]); // each selected leg once, in booking order
    const columns = legColumns(referralRowView, { clock: '12', access: true });
    expect(new Set(columns.map(c => c.id)).size).toBe(columns.length);
    expect(cell(columns, 'leg_number', rows[0]!)).toBe('Leg 2 of 4 · Multi Trip stop');
    expect(cell(columns, 'leg_number', rows[1]!)).toBe('Leg 4 of 4 · Multi Trip stop');
    expect(cell(columns, 'leg_pickup_street', rows[0]!)).toBe('300 A St');
    expect(cell(columns, 'leg_pickup_zip', rows[0]!)).toBe('03360'); // ZIP stays text
    expect(cell(columns, 'leg_dropoff_access', rows[0]!)).toBe('Unit Suite B · Access code GATE-1');
    expect(cell(columns, 'leg_pickup_date', rows[0]!)).toBe('12/20/26');
    expect(cell(columns, 'leg_pickup_time', rows[0]!)).toBe('12:00 PM');
    expect(cell(columns, 'leg_dropoff_time', rows[0]!)).toBe('12:45 PM');
    expect(cell(columns, 'leg_dropoff_date', rows[0]!)).toBe('12/20/26');
    expect(cell(columns, 'leg_appointment', rows[0]!)).toBe('Not recorded');
    expect(cell(columns, 'leg_dropoff_city', rows[1]!)).toBe('Lithia');
    expect(cell(legColumns(referralRowView, { clock: '24' }), 'leg_pickup_time', rows[1]!)).toBe('14:00');
  });
  it('keeps a pending return-only referral on leg 2 with locality only and no sibling leg', () => {
    const rows = referralLegRows([row([{ ...leg(2, address(null, 'St. Petersburg'), address(null, 'Clearwater'), null), key: 'return', legCount: 2 }], 'pending')]);
    const columns = legColumns(referralRowView, { clock: '12', access: true });
    expect(rows).toHaveLength(1);
    expect(cell(columns, 'leg_number', rows[0]!)).toBe('Leg 2 of 2 · Return');
    expect(cell(columns, 'leg_pickup_city', rows[0]!)).toBe('St. Petersburg');
    expect(cell(columns, 'leg_pickup_state', rows[0]!)).toBe('FL');
    for (const id of ['leg_pickup_street', 'leg_pickup_zip', 'leg_pickup_access', 'leg_dropoff_street', 'leg_dropoff_zip', 'leg_dropoff_access']) expect(cell(columns, id, rows[0]!)).toBe('Shared after acceptance');
    // Nothing the server withheld can reach a cell, a sort key or a tooltip.
    expect(JSON.stringify(columns.map(c => [c.render(rows[0]!), c.sortValue?.(rows[0]!)]))).not.toMatch(/GATE|Suite|\d{3} [A-Z] St/);
  });
  it('reports an accepted leg with a missing street as not recorded, and an older referral as one honest row', () => {
    const columns = legColumns(referralRowView, { clock: '12' });
    const accepted = referralLegRows([row([leg(1, address(null, 'Tampa'), address('9 Z St', 'Tampa', '33602'), null)], 'accepted')]);
    expect(cell(columns, 'leg_pickup_street', accepted[0]!)).toBe('Not recorded');
    const legacy = referralLegRows([{ key: 'old', direction: 'received', status: 'pending', offer: { status: 'pending', pickup_area: 'Tampa, FL', destination_area: 'Brandon, FL', pickup_date: '2026-11-02', pickup_time: '09:15:00' } } as unknown as NetworkReferralRow]);
    expect(legacy).toHaveLength(1);
    expect(cell(columns, 'leg_number', legacy[0]!)).toBe('Not recorded');
    expect(cell(columns, 'leg_pickup_city', legacy[0]!)).toBe('Tampa, FL');
    expect(cell(columns, 'leg_pickup_date', legacy[0]!)).toBe('11/02/26');
    expect(cell(columns, 'leg_pickup_time', legacy[0]!)).toBe('9:15 AM');
    expect(cell(columns, 'leg_dropoff_time', legacy[0]!)).toBe('Not recorded');
  });
});
