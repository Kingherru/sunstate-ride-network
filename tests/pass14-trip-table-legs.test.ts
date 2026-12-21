import { describe, expect, it } from 'vitest';
import { legColumns } from '@/lib/leg-columns';
import { tripLegTableRows } from '@/lib/trip-table-legs';
import { historyColumnPatch, historyColumnsSchema } from '@/lib/pass4r-rules';
import type { LegRow } from '@/lib/schedule-legs';

const trip = {
  id: 'booking-1', pickup_date: '2026-12-20', pickup_time: '09:00', appointment_time: '09:30',
  pickup_address: '1 Home St', pickup_city: 'Tampa', pickup_state: 'FL', pickup_zip: '33602',
  dropoff_address: '2 Clinic Ave', dropoff_city: 'Orlando', dropoff_state: 'FL', dropoff_zip: '32801',
  round_trip: true, return_date: '2026-12-20', return_pickup_time: '15:00', return_dropoff_time: '15:45',
  driver_id: 'driver-1', cost_total: 125,
};
const legRow = (key: string, sequence: number, extra: Partial<LegRow> = {}): LegRow => ({
  trip_id: trip.id, leg_key: key, leg_date: '2026-12-20', driver_id: null, vehicle_id: null,
  start_time: '09:00', end_time: '09:45', sequence, ...extra,
});

describe('booking leg table rows', () => {
  it('expands a round trip in original order and marks booking totals/actions once', () => {
    const rows = tripLegTableRows(trip);
    expect(rows.map(row => row.key)).toEqual(['outbound', 'return']);
    expect(rows.map(row => row.id)).toEqual(['booking-1:outbound', 'booking-1:return']);
    expect(rows.filter(row => row.first)).toHaveLength(1);
    expect(rows[0]!.view.label).toBe('Leg 1 of 2 · Outbound');
    expect(rows[1]!.view.label).toBe('Leg 2 of 2 · Return');
    expect(rows[1]!.view.pickup?.street).toBe('2 Clinic Ave');
    expect(rows[1]!.view.dropoff?.street).toBe('1 Home St');
    expect(rows[1]!.view.dropoffTime).toBe('15:45');
  });

  it('keeps every original Multi Trip stop and its own recorded estimate', () => {
    const multi = { ...trip, round_trip: false, additional_stops: [
      { address: '3 Stop C', city: 'Ocala', state: 'FL', zip: '34470', pickupTime: '11:00', estimatedDropoffTime: '11:25' },
      { address: '4 Stop D', city: 'Gainesville', state: 'FL', zip: '32601', pickupTime: '13:00', estimatedDropoffTime: '13:35' },
    ] };
    const rows = tripLegTableRows(multi);
    expect(rows.map(row => row.key)).toEqual(['outbound', 'stop-0', 'stop-1']);
    expect(rows.map(row => row.view.label)).toEqual(['Leg 1 of 3', 'Leg 2 of 3', 'Leg 3 of 3']);
    expect(rows[1]!.view.pickup?.street).toBe('2 Clinic Ave');
    expect(rows[1]!.view.dropoff?.street).toBe('3 Stop C');
    expect(rows[1]!.view.dropoffTime).toBe('11:25');
    expect(rows[2]!.view.pickup?.street).toBe('3 Stop C');
  });

  it('return-only and nonconsecutive referrals receive only their released leg endpoints', () => {
    const other = '99 Unrelated Sibling Road';
    const scoped = { ...trip, pickup_address: other, additional_stops: [{ address: '88 Other Stop' }] };
    const returnOnly = tripLegTableRows(scoped, [legRow('return', 1, {
      start_time: '15:00', end_time: '00:20', from_address: '2 Clinic Ave', from_city: 'Orlando', to_address: '1 Home St', to_city: 'Tampa',
    })], { scopeToRows: true });
    expect(returnOnly).toHaveLength(1);
    expect(returnOnly[0]!.view.label).toBe('Leg 2 of 2 · Return');
    expect(JSON.stringify(returnOnly.map(row => row.view))).not.toContain(other);
    expect(JSON.stringify(returnOnly.map(row => row.view))).not.toContain('88 Other Stop');
    const columns = legColumns(row => row.view, { clock: '24' });
    expect(columns.find(column => column.id === 'leg_dropoff_date')!.render(returnOnly[0]!)).toBe('12/21/26');
    expect(columns.find(column => column.id === 'leg_dropoff_time')!.render(returnOnly[0]!)).toBe('00:20');

    const selected = tripLegTableRows({ ...trip, round_trip: false }, [
      legRow('stop-0', 1, { from_address: '2 Clinic Ave', to_address: '3 Stop C' }),
      legRow('stop-2', 3, { from_address: '4 Stop D', to_address: '5 Final Rd', end_time: null }),
    ], { scopeToRows: true });
    expect(selected.map(row => row.view.label)).toEqual(['Leg 2', 'Leg 4']);
    expect(selected.map(row => row.view.dropoff?.street)).toEqual(['3 Stop C', '5 Final Rd']);
    expect(columns.find(column => column.id === 'leg_dropoff_time')!.render(selected[1]!)).toBe('Not recorded');
  });
});

describe('history leg column preferences', () => {
  it('saves and restores new leg flags and widths together with old preferences', () => {
    const patch = historyColumnPatch(['route', 'leg_dropoff_street', 'payment', 'actions'], {
      route: 140, leg_pickup_street: 220, leg_dropoff_time: 125, actions: 200, unknown: 180,
    });
    expect(patch.hidden).toEqual(['route', 'leg_dropoff_street', 'payment']);
    expect(patch.widths).toEqual({ route: 140, leg_pickup_street: 220, leg_dropoff_time: 125 });
    const restored = historyColumnsSchema.parse(JSON.parse(JSON.stringify(patch)));
    expect(restored).toEqual(patch);
  });
});
