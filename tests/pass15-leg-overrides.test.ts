import { describe, expect, it } from 'vitest';
import { legColumns } from '@/lib/leg-columns';
import { releasedReferralLegs, scheduleOnlyLegs, tripLegTableRows, type LegScheduleSource } from '@/lib/trip-table-legs';
import type { ReferralLeg } from '@/lib/trip-network.functions';

// Synthetic records only. Pure projection checks; the database redaction of pending referrals is covered in pass11-saved-booking-edit.
const trip = {
  id: 'trip-1', pickup_date: '2027-01-05', pickup_time: '09:00', appointment_time: '09:30',
  pickup_address: '1 Home St', pickup_city: 'Tampa', pickup_state: 'FL', pickup_zip: '33602',
  dropoff_address: '2 Clinic Ave', dropoff_city: 'Orlando', dropoff_state: 'FL', dropoff_zip: '32801',
  round_trip: true, return_date: '2027-01-05', return_pickup_time: '15:00', return_dropoff_time: '15:45', cost_total: 125,
};
const src = (id: string, tripId: string, key: string, seq: number, extra: Partial<LegScheduleSource> = {}): LegScheduleSource => ({
  id, trip_id: tripId, leg_key: key, sequence: seq, leg_date: '2027-01-05', start_time: '09:00', end_time: '09:45',
  booking_date: '2027-01-05', booking_start: '09:00', booking_end: '09:45', status: 'scheduled', retired_at: null, ...extra,
});
const col = (id: string, clock: '12' | '24' = '12') => legColumns<any>(row => row.view, { clock }).find(c => c.id === id)!;

describe('current Schedule leg times on admin and customer tables', () => {
  it('reads only authorized parents, drops retired and ambiguous rows, and never carries driver or address fields', () => {
    const raw = [
      { ...src('l1', 'trip-1', 'outbound', 0), driver_id: 'driver-secret', vehicle_id: 'van-secret', from_address: '1 Home St', payout_cents: 4000 } as LegScheduleSource,
      src('l2', 'trip-1', 'return', 1, { retired_at: '2027-01-01T00:00:00Z' }),
      src('l3', 'trip-other', 'outbound', 0),
      src('l4', 'trip-a', 'outbound', 0), src('l5', 'trip-b', 'outbound', 0),
    ];
    const map = scheduleOnlyLegs(raw, [{ parentId: 'request-1', tripId: 'trip-1' }, { parentId: 'request-2', tripId: 'trip-a' }, { parentId: 'request-2', tripId: 'trip-b' }]);
    expect([...map.keys()]).toEqual(['request-1']);
    const legs = map.get('request-1')!;
    expect(legs.map(l => l.leg_key)).toEqual(['outbound']);
    expect(legs[0]!.trip_id).toBe('request-1');
    expect(legs[0]!.driver_id).toBeNull();
    expect(JSON.stringify(legs)).not.toMatch(/driver-secret|van-secret|Home St|4000|trip-other/);
  });

  it('a rescheduled return shows its new date and times, overnight included, while booking totals and actions stay once', () => {
    const request = { ...trip, id: 'request-1' };
    const legs = scheduleOnlyLegs([
      src('l1', 'trip-1', 'outbound', 0),
      src('l2', 'trip-1', 'return', 1, { leg_date: '2027-01-07', start_time: '23:30', end_time: '00:20', booking_date: '2027-01-05', booking_start: '15:00', booking_end: '15:45' }),
    ], [{ parentId: 'request-1', tripId: 'trip-1' }]).get('request-1')!;
    const rows = tripLegTableRows(request, legs);
    expect(rows.map(r => r.view.label)).toEqual(['Leg 1 of 2 · Outbound', 'Leg 2 of 2 · Return']);
    expect(rows.filter(r => r.first)).toHaveLength(1);
    expect(col('leg_pickup_date').render(rows[1]!)).toBe('01/07/27');
    expect(col('leg_pickup_time').render(rows[1]!)).toBe('11:30 PM');
    expect(col('leg_pickup_time', '24').render(rows[1]!)).toBe('23:30');
    expect(col('leg_dropoff_date').render(rows[1]!)).toBe('01/08/27');
    expect(col('leg_dropoff_time', '24').render(rows[1]!)).toBe('00:20');
    // The unmoved outbound keeps the booking's own recorded values.
    expect(col('leg_pickup_date').render(rows[0]!)).toBe('01/05/27');
    expect(rows[0]!.view.appointmentTime).toBe('09:30');
    // After a refresh with the leg moved back, the booking values return.
    const back = tripLegTableRows(request, scheduleOnlyLegs([src('l2', 'trip-1', 'return', 1, { leg_date: '2027-01-05', start_time: '15:00', end_time: '15:45', booking_start: '15:00', booking_end: '15:45' })], [{ parentId: 'request-1', tripId: 'trip-1' }]).get('request-1')!);
    expect(col('leg_pickup_date').render(back[1]!)).toBe('01/05/27');
    expect(back[1]!.view.dropoffTime).toBe('15:45');
  });

  it('Multi Trip: only the moved stop changes; older bookings without leg rows or recorded booking times keep their values', () => {
    const multi = { ...trip, round_trip: false, additional_stops: [
      { address: '3 Stop C', city: 'Ocala', state: 'FL', zip: '34470', pickupTime: '11:00', estimatedDropoffTime: '11:25' },
      { address: '4 Stop D', city: 'Gainesville', state: 'FL', zip: '32601', pickupTime: '13:00', estimatedDropoffTime: '13:35' },
    ] };
    const legs = scheduleOnlyLegs([
      src('m1', 'trip-1', 'outbound', 0), src('m2', 'trip-1', 'stop-0', 1, { start_time: '11:00', end_time: '12:00', booking_start: '11:00', booking_end: '12:00' }),
      src('m3', 'trip-1', 'stop-1', 2, { leg_date: '2027-01-06', start_time: '08:15', end_time: '08:50', booking_start: '13:00', booking_end: '14:00' }),
    ], [{ parentId: 'trip-1', tripId: 'trip-1' }]).get('trip-1')!;
    const rows = tripLegTableRows(multi, legs);
    expect(rows.map(r => r.view.label)).toEqual(['Leg 1 of 3', 'Leg 2 of 3', 'Leg 3 of 3']);
    expect(rows[1]!.view.dropoffTime).toBe('11:25');
    expect([rows[2]!.view.pickupDate, rows[2]!.view.pickupTime, rows[2]!.view.dropoffTime]).toEqual(['2027-01-06', '08:15', '08:50']);
    expect(rows[2]!.view.dropoff?.street).toBe('4 Stop D');
    const legacy = tripLegTableRows(multi, [{ trip_id: 'trip-1', leg_key: 'stop-1', leg_date: '2027-01-05', start_time: '13:00', end_time: '14:00', driver_id: null, vehicle_id: null }]);
    expect(legacy[2]!.view.dropoffTime).toBe('13:35');
    expect(tripLegTableRows(multi)[2]!.view.pickupTime).toBe('13:00');
  });
});

const addr = (street: string | null, city: string, zip: string | null) => ({ street, city, state: 'FL', zip, unit: null, building: null, accessCode: null });
const released = (id: string, key: string, number: number, count: number, extra: Partial<ReferralLeg> = {}): ReferralLeg => ({
  id, key, sequence: number - 1, number, legCount: count, date: '2027-01-05', pickupTime: '15:00', appointmentTime: null, estimatedDropoffTime: '15:45', estimatedMiles: 12,
  pickup: addr('2 Clinic Ave', 'Orlando', '32801'), dropoff: addr('1 Home St', 'Tampa', '33602'), ...extra,
});
const offer = (distribution_id: string, status: string, provider_workspace_id: string, referral_legs: ReferralLeg[]) => ({ distribution_id, status, provider_workspace_id, referral_legs });

describe('accepted leg-scoped referrals', () => {
  const mine = (ws: string) => ws === 'ws-receiver';
  it('only accepted offers of the caller\'s own workspace for the named referrals are released', () => {
    const pendingLeg = released('p1', 'return', 2, 2, { pickup: addr(null, 'Orlando', null), dropoff: addr(null, 'Tampa', null) });
    const out = releasedReferralLegs([
      offer('d-accepted', 'accepted', 'ws-receiver', [released('a1', 'return', 2, 2)]),
      offer('d-pending', 'pending', 'ws-receiver', [pendingLeg]),
      offer('d-other', 'accepted', 'ws-other', [released('o1', 'outbound', 1, 2, { pickup: addr('7 Other Business Rd', 'Miami', '33101') })]),
      offer('d-unasked', 'accepted', 'ws-receiver', [released('u1', 'outbound', 1, 1)]),
    ], new Set(['d-accepted', 'd-pending', 'd-other']), mine);
    expect(out.map(r => r.distributionId)).toEqual(['d-accepted']);
    expect(JSON.stringify(out)).not.toMatch(/Other Business|"p1"|"u1"/);
    // Two accepted offers for one referral is a conflict: nothing is released.
    expect(releasedReferralLegs([offer('d', 'accepted', 'ws-receiver', [released('x', 'return', 2, 2)]), offer('d', 'awarded', 'ws-receiver', [released('y', 'return', 2, 2)])], new Set(['d']), mine)).toEqual([]);
  });

  it('return-only shows Leg 2 of 2 with state, ZIP, appointment-free return, estimated drop-off date and time, and no sibling leg', () => {
    const sibling = '99 Unrelated Sibling Road';
    const scoped = { ...trip, pickup_address: sibling };
    const row = { id: 'a1', trip_id: 'trip-1', leg_key: 'return', sequence: 1, leg_date: '2027-01-05', start_time: '23:40', end_time: '00:25', driver_id: 'my-driver', vehicle_id: null, from_address: '2 Clinic Ave', from_city: 'Orlando', to_address: '1 Home St', to_city: 'Tampa' };
    const rows = tripLegTableRows(scoped, [row], { scopeToRows: true, released: [released('a1', 'return', 2, 2, { pickupTime: '23:40', estimatedDropoffTime: '00:25' })] });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.view.label).toBe('Leg 2 of 2 · Return');
    expect([rows[0]!.view.pickup?.state, rows[0]!.view.pickup?.zip, rows[0]!.view.dropoff?.zip]).toEqual(['FL', '32801', '33602']);
    expect(col('leg_dropoff_date').render(rows[0]!)).toBe('01/06/27');
    expect(col('leg_dropoff_time').render(rows[0]!)).toBe('12:25 AM');
    expect(JSON.stringify(rows.map(r => r.view))).not.toContain(sibling);
    // Without a released match (pending, lapsed access or an older referral) the earlier limited row stays.
    const limited = tripLegTableRows(scoped, [row], { scopeToRows: true, released: [released('someone-else', 'return', 2, 2)] });
    expect(limited[0]!.view.pickup?.zip).toBeUndefined();
    expect(limited[0]!.view.label).toBe('Leg 2 of 2 · Return');
  });

  it('selected legs 2 and 4 keep their original positions and count; legs 1 and 3 never appear', () => {
    const multi = { ...trip, round_trip: false, pickup_address: '99 Unrelated Sibling Road' };
    const mk = (id: string, seq: number) => ({ id, trip_id: 'trip-1', leg_key: `stop-${seq - 1}`, sequence: seq, leg_date: '2027-01-05', start_time: '10:00', end_time: '10:30', driver_id: null, vehicle_id: null });
    const rows = tripLegTableRows(multi, [mk('s4', 3), mk('s2', 1)], { scopeToRows: true, released: [
      released('s2', 'stop-0', 2, 4, { appointmentTime: '10:15', pickup: addr('20 Second St', 'Ocala', '34470') }), released('s4', 'stop-2', 4, 4, { pickup: addr('40 Fourth St', 'Gainesville', '32601') }),
    ] });
    expect(rows.map(r => r.view.label)).toEqual(['Leg 2 of 4', 'Leg 4 of 4']);
    expect(rows[0]!.view.appointmentTime).toBe('10:15');
    expect(rows.filter(r => r.first)).toHaveLength(1);
    expect(JSON.stringify(rows.map(r => r.view))).not.toMatch(/Sibling|Leg 1 |Leg 3 /);
  });
});
