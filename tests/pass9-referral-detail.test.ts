import { expect, it } from 'vitest';
import { legDirectionLabel, referralLegTotals, selectedReferralLegs } from '../src/components/portal/ReferralLegs';
import type { ReferralLeg } from '../src/lib/trip-network.functions';
const general = { street: null, city: 'Tampa', state: 'FL', zip: null, unit: null, building: null, accessCode: null };
const leg = (number: number, key: string, legCount: number, extra: Partial<ReferralLeg> = {}): ReferralLeg => ({ id: `leg-${number}`, key, sequence: number - 1, number, legCount, date: '2026-12-22', pickupTime: '09:00:00', appointmentTime: null, estimatedDropoffTime: null, estimatedMiles: null, pickup: general, dropoff: general, ...extra });
it('a return-only referral keeps its original leg number 2', () => expect(legDirectionLabel(leg(2, 'return', 2))).toBe('Leg 2 of 2 · Return'));
it('two selected legs of a Multi Trip list only those original numbers, once each, in booking order', () => {
  const rows = selectedReferralLegs([leg(4, 'leg_4', 4), leg(2, 'leg_2', 4), leg(4, 'leg_4', 4), leg(2, 'leg_2', 4)]);
  expect(rows.map(l => l.number)).toEqual([2, 4]);
  expect(rows.map(legDirectionLabel)).toEqual(['Leg 2 of 4 · Multi Trip stop', 'Leg 4 of 4 · Multi Trip stop']);
});
it('appointment and mileage come from the recorded selected legs; missing values stay unknown instead of zero', () => {
  expect(referralLegTotals([leg(1, 'outbound', 2)], null)).toMatchObject({ appointment: 'Not recorded', mileage: 'Not recorded' });
  expect(referralLegTotals([leg(1, 'outbound', 2, { estimatedMiles: 6.2 })], 14)).toMatchObject({ appointment: 'Not recorded', mileage: '6.2 mi (selected legs)' });
  expect(referralLegTotals([leg(2, 'leg_2', 4, { appointmentTime: '10:15:00', estimatedMiles: 5.5 }), leg(4, 'leg_4', 4, { estimatedMiles: null })], 14)).toMatchObject({ appointment: '10:15 AM', mileage: '14 mi (referral)' });
  expect(referralLegTotals(undefined, undefined)).toEqual({ dateTime: 'Not recorded', appointment: 'Not recorded', mileage: 'Not recorded' });
});
