import { describe, expect, it } from 'vitest';
import { bookingLegs, dayLegs, driverKind, legOverlaps, movedLeg } from '../src/lib/schedule-legs';
const base = { id: 't1', pickup_date: '2026-12-04', pickup_time: '09:00', assignment_end_time: '10:00', pickup_address: 'A St', pickup_city: 'Orlando', dropoff_address: 'B St', dropoff_city: 'Winter Park', patient_first_name: 'Pat', patient_last_name: 'Demo' };
describe('schedule legs', () => {
  it('round trip is two independent legs with the return reversed', () => {
    const legs = bookingLegs({ ...base, round_trip: true, return_pickup_time: '13:00', return_dropoff_time: '13:45' });
    expect(legs.map(l => l.key)).toEqual(['outbound', 'return']);
    expect(legs[1]!.from.address).toBe('B St'); expect(legs[1]!.to.address).toBe('A St'); expect(legs[1]!.type).toBe('round_trip');
  });
  it('A→B→C→D multi trip is three legs keeping the booking type', () => {
    const legs = bookingLegs({ ...base, additional_stops: [{ address: 'C St', city: 'Ocoee', pickupTime: '11:00' }, { address: 'D St', city: 'Apopka', pickupTime: '12:00' }] });
    expect(legs.map(l => `${l.from.address}>${l.to.address}`)).toEqual(['A St>B St', 'B St>C St', 'C St>D St']);
    expect(legs.every(l => l.type === 'multi')).toBe(true);
  });
  it('moving one persisted leg leaves its sibling on the booking driver', () => {
    const t = { ...base, round_trip: true, return_pickup_time: '13:00', driver_id: 'd1' };
    const legs = bookingLegs(t, [{ trip_id: 't1', leg_key: 'return', leg_date: '2026-12-04', driver_id: 'd2', vehicle_id: null, start_time: '14:00:00', end_time: '14:30:00' }]);
    expect(legs[0]!.driverId).toBe('d1'); expect(legs[1]!.driverId).toBe('d2'); expect(legs[1]!.start).toBe('14:00');
  });
  it('unscheduling one leg keeps the other scheduled', () => {
    const legs = bookingLegs({ ...base, round_trip: true, return_pickup_time: '13:00', driver_id: 'd1' }, [{ trip_id: 't1', leg_key: 'outbound', leg_date: '2026-12-04', driver_id: null, vehicle_id: null, start_time: '09:00', end_time: '10:00' }]);
    expect(legs.map(l => l.driverId)).toEqual([null, 'd1']);
  });
  it('same-driver overlaps are reported, not removed', () => {
    const legs = dayLegs([{ ...base, driver_id: 'd1' }, { ...base, id: 't2', pickup_time: '09:30', assignment_end_time: '10:30', driver_id: 'd1' }], [], '2026-12-04');
    expect(legs).toHaveLength(2); expect(legOverlaps(legs).get('t1:outbound')?.[0]?.tripId).toBe('t2');
  });
  it('moving keeps leg duration and driver types follow classification only', () => {
    const [leg] = bookingLegs(base); expect(movedLeg(leg!, '15:15')).toEqual({ start: '15:15', end: '16:15' });
    expect(driverKind({ employment_type: 'independent_contractor' })).toBe('contractor');
    expect(driverKind({ employment_type: 'employee_w2' })).toBe('provider');
    expect(driverKind({ referral: true })).toBe('referral');
  });
});
