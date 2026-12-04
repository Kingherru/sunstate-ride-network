import { describe, expect, it } from 'vitest';
import { resolveTripTimezone } from '../src/lib/schedule-timezone';
import { needsTimezoneReview, scheduleInterval } from '../src/lib/regional-projections';
import { conflictingSlots } from '../src/lib/trip-network-rules';
import { bookingLegs, legOverlaps, vehicleClashes, type ScheduleLeg } from '../src/lib/schedule-legs';
import { reservationQueryKey, reservationServerFilter } from '../src/lib/reservation-buckets';

const legacy = (o: Record<string, unknown>) => ({ id: 'x', pickup_state: 'FL', pickup_city: 'Orlando', pickup_date: '2026-12-04', pickup_time: '09:00', estimated_duration_seconds: 3600, ...o });

describe('timezone evidence', () => {
  it('resolves legacy Florida trips from pickup locality, Central panhandle included', () => {
    expect(resolveTripTimezone({ pickup_state: 'FL', pickup_city: 'Orlando' }).zone).toBe('America/New_York');
    expect(resolveTripTimezone({ pickup_state: 'FL', pickup_city: 'Pensacola' }).zone).toBe('America/Chicago');
    expect(resolveTripTimezone({ pickup_state: 'FL', pickup_county: 'Bay County' }).zone).toBe('America/Chicago');
  });
  it('flags only genuinely ambiguous trips for review', () => {
    expect(needsTimezoneReview(legacy({}))).toBe(false);
    expect(needsTimezoneReview(legacy({ pickup_county: 'Gulf', pickup_city: 'Port St. Joe' }))).toBe(true);
    expect(needsTimezoneReview(legacy({ pickup_state: null, pickup_city: null }))).toBe(true);
  });
  it('week/month conflicts no longer skip legacy rows without a manual timezone', () => {
    const rows = [legacy({ id: 'a', driver_id: 'd1' }), legacy({ id: 'b', driver_id: 'd1', pickup_time: '09:30' })];
    expect(scheduleInterval(rows[0] as never)).not.toBeNull();
    expect([...conflictingSlots(rows as never)].sort()).toEqual(['a', 'b']);
  });
  it('mixed Florida zones: 9:00 Central overlaps 10:15 Eastern', () => {
    const rows = [legacy({ id: 'a', driver_id: 'd1', pickup_city: 'Pensacola' }), legacy({ id: 'b', driver_id: 'd1', pickup_time: '10:15' })];
    expect(conflictingSlots(rows as never).size).toBe(2);
  });
});

const leg = (o: Partial<ScheduleLeg>): ScheduleLeg => ({ id: 'l', tripId: 't', key: 'outbound', index: 0, count: 1, type: 'one_way', date: '2026-12-04', start: '09:00', end: '10:00', driverId: 'd1', vehicleId: null, from: { address: '', city: '' }, to: { address: '', city: '' }, patient: '', referral: false, persisted: true, zone: 'America/New_York', ...o });

describe('leg overlaps (warn) and vehicle clashes (block)', () => {
  it('warns on sibling legs of one booking and on different bookings', () => {
    const legs = bookingLegs({ id: 't1', round_trip: true, pickup_state: 'FL', pickup_city: 'Tampa', pickup_date: '2026-12-04', pickup_time: '09:00', return_pickup_time: '09:30', return_dropoff_time: '10:30', driver_id: 'd1' });
    expect(legOverlaps(legs).get('t1:return')?.map(l => l.id)).toEqual(['t1:outbound']);
    const m = legOverlaps([leg({ id: 'a' }), leg({ id: 'b', tripId: 'u', start: '09:30', end: '10:30' })]);
    expect(m.get('a')?.[0]?.id).toBe('b');
  });
  it('catches cross-date overlaps past midnight', () => {
    const m = legOverlaps([leg({ id: 'a', start: '23:30', end: '00:45' }), leg({ id: 'b', date: '2026-12-05', start: '00:15', end: '01:00' })]);
    expect(m.has('b')).toBe(true);
  });
  it('compares mixed zones by real time', () => {
    const a = leg({ id: 'a', zone: 'America/Chicago', start: '09:00', end: '10:00' });
    expect(legOverlaps([a, leg({ id: 'b', start: '10:30', end: '11:00' })]).size).toBe(2);
    expect(legOverlaps([a, leg({ id: 'b', start: '11:00', end: '11:30' })]).size).toBe(0);
  });
  it('blocks vehicle double booking even without a timezone', () => {
    const legs = [leg({ id: 'a', vehicleId: 'v1', zone: null })];
    expect(vehicleClashes(leg({ id: 'c', driverId: 'd2', zone: null, start: '09:30' }), 'v1', legs)).toHaveLength(1);
    expect(vehicleClashes(leg({ id: 'c', zone: null, start: '10:00', end: '11:00' }), 'v1', legs)).toHaveLength(0);
  });
});

describe('Reservations Past vs Canceled', () => {
  it('uses distinct cache keys', () => {
    expect(reservationQueryKey('past', 'provider', 'u', true)).not.toEqual(reservationQueryKey('canceled', 'provider', 'u', true));
  });
  it('Canceled spans every state; Past and others exclude canceled', () => {
    expect(reservationServerFilter('canceled', false)).toMatchObject({ kind: 'canceled' });
    expect(reservationServerFilter('canceled', true)).toMatchObject({ kind: 'canceled' });
    const past = reservationServerFilter('past', true);
    expect(past.kind === 'state' && past.excludeStatuses.includes('canceled')).toBe(true);
    const booked = reservationServerFilter('booked', true);
    expect(booked.kind === 'state' && booked.bookedIncludesAcceptedReferrals).toBe(true);
  });
});
