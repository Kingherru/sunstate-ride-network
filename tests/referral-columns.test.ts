import { describe, expect, it } from 'vitest';
import type { ReferralLeg } from '@/lib/trip-network.functions';
import type { NetworkReferralRow } from '@/lib/network-referrals';
import { referralAddressPart, referralLegColumns } from '@/components/portal/referral-columns';

const address = (street: string | null, city: string, zip: string | null = null, unit: string | null = null, accessCode: string | null = null) => ({ street, city, state: 'FL', zip, unit, building: null, accessCode });
const leg = (number: number, pickup: ReturnType<typeof address>, dropoff: ReturnType<typeof address>, miles: number | null): ReferralLeg => ({ id: `leg-${number}`, key: `k${number}`, sequence: number - 1, number, legCount: 4, date: '2026-12-20', pickupTime: `1${number}:00:00`, appointmentTime: null, estimatedDropoffTime: `1${number}:45:00`, estimatedMiles: miles, pickup, dropoff });
const row = (legs: ReferralLeg[]) => ({ offer: { referral_legs: legs } }) as unknown as NetworkReferralRow;
const legsFor = (r: NetworkReferralRow) => r.offer.referral_legs ?? [];
const cell = (columns: ReturnType<typeof referralLegColumns>, id: string, r: NetworkReferralRow) => columns.find(c => c.id === id)!.render(r);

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
  it('gives each nonconsecutive Multi Trip leg its own keys with original numbering and actual values', () => {
    const r = row([leg(2, address('300 A St', 'Tampa', '03360', null, null), address('400 B St', 'Brandon', '33511', 'Suite B', 'GATE-1'), 6.4), leg(4, address('500 C St', 'Riverview', '33578'), address('600 D St', 'Lithia', '33547'), null)]);
    const columns = referralLegColumns(2, legsFor);
    expect(new Set(columns.map(c => c.id)).size).toBe(columns.length);
    expect(columns.every(c => c.hideable && c.sortValue)).toBe(true);
    expect(cell(columns, 'leg1_number', r)).toBe('Pick Up 2 / Drop Off 2');
    expect(cell(columns, 'leg2_number', r)).toBe('Pick Up 4 / Drop Off 4');
    expect(cell(columns, 'leg1_pickup_zip', r)).toBe('03360'); // ZIP stays text
    expect(cell(columns, 'leg1_dropoff_unit', r)).toBe('Suite B');
    expect(cell(columns, 'leg1_dropoff_access', r)).toBe('GATE-1');
    expect(cell(columns, 'leg1_pickup_time', r)).toBe('12:00');
    expect(cell(columns, 'leg1_dropoff_time', r)).toBe('12:45');
    expect(cell(columns, 'leg1_appointment', r)).toBe('Not recorded');
    expect(cell(columns, 'leg1_miles', r)).toBe('6.4 mi');
    expect(cell(columns, 'leg2_pickup_street', r)).toBe('500 C St');
    expect(cell(columns, 'leg2_dropoff_city', r)).toBe('Lithia');
    expect(cell(columns, 'leg2_miles', r)).toBe('Not recorded');
  });
  it('leaves a second-leg slot empty for a return-only referral and never shows a sibling leg', () => {
    const r = row([leg(2, address(null, 'St. Petersburg'), address(null, 'Clearwater'), null)]);
    const columns = referralLegColumns(2, legsFor);
    expect(cell(columns, 'leg1_number', r)).toBe('Pick Up 2 / Drop Off 2');
    expect(cell(columns, 'leg2_pickup_street', r)).toBe('—');
    expect(cell(columns, 'leg2_number', r)).toBe('—');
  });
});
