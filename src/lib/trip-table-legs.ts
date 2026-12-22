import { legDropoffDate, type LegView } from './leg-columns';
import { patientBooking } from './patient-itinerary';
import type { LegRow } from './schedule-legs';
import type { NetworkOffer, ReferralLeg } from './trip-network.functions';

/** Raw schedule facts of one leg as read by the server for an already-authorized parent. */
export type LegScheduleSource = { id: string; trip_id: string; leg_key: string; sequence: number | null; leg_date: string; start_time: string | null; end_time: string | null; booking_date: string | null; booking_start: string | null; booking_end: string | null; status?: string | null; retired_at: string | null };
/**
 * Schedule-only legs for the parents a caller was already allowed to list (a trip, or the request a trip came from).
 * Only date, times, position and status leave the server: never a driver, vehicle, payout, address or referral field.
 * A leg whose trip is not in `parents`, a retired leg, and a parent or trip claimed twice are dropped, so the booking's own values stay in use.
 */
export function scheduleOnlyLegs(source: LegScheduleSource[], parents: { parentId: string; tripId: string }[]): Map<string, LegRow[]> {
  const tripsOfParent = new Map<string, Set<string>>(), parentsOfTrip = new Map<string, Set<string>>();
  for (const { parentId, tripId } of parents) {
    tripsOfParent.set(parentId, (tripsOfParent.get(parentId) ?? new Set()).add(tripId));
    parentsOfTrip.set(tripId, (parentsOfTrip.get(tripId) ?? new Set()).add(parentId));
  }
  const out = new Map<string, LegRow[]>();
  for (const leg of source) {
    if (leg.retired_at) continue;
    const owners = parentsOfTrip.get(leg.trip_id);
    if (!owners || owners.size !== 1) continue;
    const parentId = [...owners][0]!;
    if (tripsOfParent.get(parentId)?.size !== 1) continue;
    out.set(parentId, [...out.get(parentId) ?? [], {
      id: leg.id, trip_id: parentId, leg_key: leg.leg_key, sequence: leg.sequence, leg_date: leg.leg_date, start_time: leg.start_time, end_time: leg.end_time,
      booking_date: leg.booking_date, booking_start: leg.booking_start, booking_end: leg.booking_end,
      status: (leg.status ?? undefined) as LegRow['status'], driver_id: null, vehicle_id: null, retired_at: null,
    }]);
  }
  return out;
}

/** Accepted referral legs exactly as the server released them to this receiver, per distribution. Pending, declined and other workspaces' offers never pass. */
export type ReleasedReferralLegs = { distributionId: string; legs: ReferralLeg[] };
const RELEASED_OFFER = new Set(['accepted', 'awarded', 'completed']);
export function releasedReferralLegs(offers: Pick<NetworkOffer, 'distribution_id' | 'status' | 'provider_workspace_id' | 'referral_legs'>[], wanted: ReadonlySet<string>, allowedWorkspace: (workspaceId: string) => boolean): ReleasedReferralLegs[] {
  const out = new Map<string, ReferralLeg[]>();
  for (const offer of offers) {
    if (!wanted.has(offer.distribution_id) || !RELEASED_OFFER.has(offer.status) || !allowedWorkspace(offer.provider_workspace_id)) continue;
    if (out.has(offer.distribution_id)) { out.set(offer.distribution_id, []); continue; } // two accepted offers for one referral is a conflict: release nothing
    out.set(offer.distribution_id, Array.isArray(offer.referral_legs) ? offer.referral_legs : []);
  }
  return [...out].filter(([, legs]) => legs.length).map(([distributionId, legs]) => ({ distributionId, legs }));
}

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

function releasedView(leg: ReferralLeg): LegView {
  const name = leg.key === 'outbound' && leg.legCount > 1 ? 'Outbound' : leg.key === 'return' ? 'Return' : null;
  return {
    label: `Leg ${leg.number} of ${leg.legCount}${name ? ` · ${name}` : ''}`, order: leg.number,
    pickupDate: String(leg.date ?? '').slice(0, 10) || null, pickupTime: leg.pickupTime, appointmentTime: leg.appointmentTime,
    dropoffTime: leg.estimatedDropoffTime, dropoffDate: legDropoffDate(leg.date, leg.pickupTime, leg.estimatedDropoffTime),
    pickup: leg.pickup, dropoff: leg.dropoff,
  };
}

/** Only rows released by the server's leg rules are projected here; sibling booking endpoints are never consulted. Accepted-referral detail is matched by the leg's stable id, never by position. */
function scopedLegRows<T extends { id: string }>(trip: T, rows: LegRow[], released: ReferralLeg[]): TripLegTableRow<T>[] {
  const visible = rows.filter(row => row.trip_id === trip.id && !row.retired_at).sort((a, b) => (a.sequence ?? 0) - (b.sequence ?? 0));
  if (!visible.length) {
    return [{ id: `${trip.id}:unknown`, booking: trip, key: 'unknown', first: true, driverId: null, view: {
      label: 'Leg 1', order: 1, pickupDate: String((trip as any).pickup_date ?? '') || null,
      pickupTime: String((trip as any).pickup_time ?? '') || null,
    } }];
  }
  return visible.map((row, index) => {
    const detail = row.id ? released.find(leg => leg.id === row.id) : undefined;
    if (detail) return { id: `${trip.id}:${row.leg_key}`, booking: trip, key: row.leg_key, first: index === 0, driverId: row.driver_id ?? null, view: releasedView(detail) };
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
        pickupTime: row.start_time, dropoffTime: row.end_time, dropoffDate: legDropoffDate(String(row.leg_date ?? '').slice(0, 10), row.start_time, row.end_time),
        pickup: { street: row.from_address ?? null, city: row.from_city ?? null },
        dropoff: { street: row.to_address ?? null, city: row.to_city ?? null },
      },
    };
  });
}

/** One table row per original leg, with booking-level values marked once. Full bookings use the itinerary endpoint projection. */
export function tripLegTableRows<T extends { id: string }>(trip: T, rows: LegRow[] = [], options: { scopeToRows?: boolean; released?: ReferralLeg[] } = {}): TripLegTableRow<T>[] {
  if (options.scopeToRows) return scopedLegRows(trip, rows, options.released ?? []);
  const own = rows.filter(row => row.trip_id === trip.id && !row.retired_at);
  const booking = patientBooking({ ...(trip as any), trip_identity: trip.id }, own);
  return booking.legs.map((leg, index) => ({
    id: `${trip.id}:${leg.key}`, booking: trip, key: leg.key, first: index === 0,
    driverId: own.find(row => row.leg_key === leg.key)?.driver_id ?? (trip as any).driver_id ?? null,
    view: fullLegView(leg, booking.legs.length),
  }));
}
