import type { LegView } from './leg-columns';
import { patientBooking } from './patient-itinerary';
import type { LegRow } from './schedule-legs';

export type TripLegTableRow<T extends { id: string }> = {
  /** Unique table row id; booking actions still use booking.id only on the first row. */
  id: string;
  booking: T;
  key: string;
  first: boolean;
  driverId: string | null;
  view: LegView;
};

function fullLegView(leg: ReturnType<typeof patientBooking>['legs'][number], count: number): LegView {
  const name = leg.name === `Leg ${leg.number}` ? null : leg.name;
  return {
    label: `Leg ${leg.number} of ${count}${name ? ` · ${name}` : ''}`,
    order: leg.number,
    pickupDate: leg.date,
    pickupTime: leg.pickupTime,
    appointmentTime: leg.appointmentTime,
    dropoffDate: leg.arrivalDate || null,
    dropoffTime: leg.arrivalTime,
    pickup: { ...leg.pickup, accessCode: leg.pickup.code },
    dropoff: { ...leg.dropoff, accessCode: leg.dropoff.code },
  };
}

/** Only rows released by the server's leg rules are projected here; sibling booking endpoints are never consulted. */
function scopedLegRows<T extends { id: string }>(trip: T, rows: LegRow[]): TripLegTableRow<T>[] {
  const visible = rows.filter(row => row.trip_id === trip.id && !row.retired_at).sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  if (!visible.length) {
    return [{ id: `${trip.id}:unknown`, booking: trip, key: 'unknown', first: true, driverId: null, view: {
      label: 'Leg 1', order: 1, pickupDate: String((trip as any).pickup_date ?? '') || null,
      pickupTime: String((trip as any).pickup_time ?? '') || null,
    } }];
  }
  return visible.map((row, index) => {
    const number = (row.sequence ?? index) + 1;
    const returning = row.leg_key === 'return';
    const count = (trip as any).round_trip === true ? 2 : null;
    const name = returning ? 'Return' : count === 2 && number === 1 ? 'Outbound' : null;
    return {
      id: `${trip.id}:${row.leg_key}`, booking: trip, key: row.leg_key, first: index === 0,
      driverId: row.driver_id ?? null,
      view: {
        label: `Leg ${number}${count ? ` of ${count}` : ''}${name ? ` · ${name}` : ''}`,
        order: number, pickupDate: String(row.leg_date ?? '').slice(0, 10) || null,
        pickupTime: row.start_time, dropoffTime: row.end_time,
        pickup: { street: row.from_address ?? null, city: row.from_city ?? null },
        dropoff: { street: row.to_address ?? null, city: row.to_city ?? null },
      },
    };
  });
}

/** One table row per original leg, with booking-level values marked once. Full bookings use the itinerary endpoint projection. */
export function tripLegTableRows<T extends { id: string }>(trip: T, rows: LegRow[] = [], options: { scopeToRows?: boolean } = {}): TripLegTableRow<T>[] {
  if (options.scopeToRows) return scopedLegRows(trip, rows);
  const booking = patientBooking({ ...(trip as any), trip_identity: trip.id }, rows);
  return booking.legs.map((leg, index) => ({
    id: `${trip.id}:${leg.key}`, booking: trip, key: leg.key, first: index === 0,
    driverId: rows.find(row => row.trip_id === trip.id && row.leg_key === leg.key && !row.retired_at)?.driver_id ?? (trip as any).driver_id ?? null,
    view: fullLegView(leg, booking.legs.length),
  }));
}
