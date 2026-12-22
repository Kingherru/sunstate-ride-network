// Server-only. Current Schedule date/time of each leg for parents the caller's own read already returned.
import { scheduleOnlyLegs, type LegScheduleSource } from './trip-table-legs';
import type { LegRow } from './schedule-legs';

const COLUMNS = 'id,trip_id,leg_key,sequence,leg_date,start_time,end_time,booking_date,booking_start,booking_end,status,retired_at';
const chunks = <T,>(items: T[], size = 200) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

/**
 * Adds `schedule_legs` (date, times, position and status only) to rows that the caller's row-level rules already allowed.
 * `kind` says whether a row is a trip or the request a trip came from. The ids passed in are the only parents read, in batches;
 * no driver, vehicle, payout, address or referral field is selected. A failed read leaves the booking's own values in place.
 */
export async function attachLegSchedule<T extends { id: string }>(rows: T[], kind: 'trip' | 'request'): Promise<(T & { schedule_legs: LegRow[] })[]> {
  const ids = [...new Set(rows.map(row => row.id).filter(Boolean))];
  const empty = () => rows.map(row => ({ ...row, schedule_legs: [] as LegRow[] }));
  if (!ids.length) return empty();
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const parents: { parentId: string; tripId: string }[] = [];
    if (kind === 'trip') parents.push(...ids.map(id => ({ parentId: id, tripId: id })));
    else for (const part of chunks(ids)) {
      const { data, error } = await supabaseAdmin.from('trips').select('id,ride_request_id').in('ride_request_id', part);
      if (error) throw error;
      for (const trip of data ?? []) if (trip.ride_request_id) parents.push({ parentId: trip.ride_request_id, tripId: trip.id });
    }
    const source: LegScheduleSource[] = [];
    for (const part of chunks([...new Set(parents.map(p => p.tripId))])) {
      const { data, error } = await (supabaseAdmin as any).from('trip_schedule_legs').select(COLUMNS).in('trip_id', part).is('retired_at', null);
      if (error) throw error;
      source.push(...((data ?? []) as LegScheduleSource[]));
    }
    const allowed = new Set(ids), map = scheduleOnlyLegs(source, parents.filter(p => allowed.has(p.parentId)));
    return rows.map(row => ({ ...row, schedule_legs: map.get(row.id) ?? [] }));
  } catch {
    console.error('Leg schedule read failed; booking values shown');
    return empty();
  }
}
