import { expect, it } from 'vitest';
import { settlementLedgerSide, settlementHoldLabel, settlementDate, NOT_RECORDED } from '../src/lib/network-settlement-rules';
import { referralDate, referralTime, referralLegTotals } from '../src/components/portal/ReferralLegs';
import type { ReferralLeg } from '../src/lib/trip-network.functions';

it('the workspace that is owed sees Receivable and the workspace that owes sees Payable', () => {
  expect(settlementLedgerSide('receiver')).toBe('Receivable');
  expect(settlementLedgerSide('sender')).toBe('Payable');
  expect(settlementLedgerSide('admin')).toBe(NOT_RECORDED);
});
it('a known zero hold is None and an unknown hold is Not recorded', () => {
  expect(settlementHoldLabel(0)).toBe('None');
  expect(settlementHoldLabel(null)).toBe(NOT_RECORDED);
  expect(settlementHoldLabel(undefined)).toBe(NOT_RECORDED);
  expect(settlementHoldLabel(4)).toBe('4 days');
});
it('settlement dates show MM/DD/YY in the operating timezone', () => {
  expect(settlementDate('2026-12-20T03:30:00Z')).toBe('12/19/26');
  expect(settlementDate('2026-12-20T15:00:00Z')).toBe('12/20/26');
  expect(settlementDate(null)).toBe(NOT_RECORDED);
});
it('referral dates stay on their original day and times are 12-hour unless 24-hour is chosen', () => {
  expect(referralDate('2026-12-22')).toBe('12/22/26');
  expect(referralDate(null)).toBe('Not recorded');
  expect(referralTime('14:05:00')).toBe('2:05 PM');
  expect(referralTime('14:05:00', '24')).toBe('14:05');
  expect(referralTime(null)).toBe('Not recorded');
  const general = { street: null, city: 'Tampa', state: 'FL', zip: null, unit: null, building: null, accessCode: null };
  const leg: ReferralLeg = { id: 'l2', key: 'return', sequence: 1, number: 2, legCount: 2, date: '2026-12-22', pickupTime: '00:10:00', appointmentTime: '13:30:00', estimatedDropoffTime: null, estimatedMiles: null, pickup: general, dropoff: general };
  expect(referralLegTotals([leg], null)).toMatchObject({ dateTime: '12/22/26 · 12:10 AM', appointment: '1:30 PM' });
  expect(referralLegTotals([leg], null, '24')).toMatchObject({ dateTime: '12/22/26 · 00:10', appointment: '13:30' });
});
