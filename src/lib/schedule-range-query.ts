/** Exact leg dates plus legacy stop dates; all reads remain subject to trip RLS. */
export function scheduleRangeQuery(start: string, end: string, tripIds: string[] = []) {
  const terms = [`and(pickup_date.gte.${start},pickup_date.lte.${end})`, `and(return_date.gte.${start},return_date.lte.${end})`];
  for (let d = Date.parse(`${start}T00:00:00Z`); d <= Date.parse(`${end}T00:00:00Z`); d += 86400000) {
    terms.push(`additional_stops.cs.${JSON.stringify([{ date: new Date(d).toISOString().slice(0, 10) }])}`);
  }
  const ids = [...new Set(tripIds)].filter(id => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length) terms.push(`id.in.(${ids.join(',')})`);
  return terms.join(',');
}
/** Explicit day override, including No vehicle, outranks a driver's usual vehicle. */
export function dayVehicleFor(driver: { id: string; primary_vehicle_id?: string | null }, overrides: Record<string, string | null>) {
  return Object.prototype.hasOwnProperty.call(overrides, driver.id) ? overrides[driver.id] ?? null : driver.primary_vehicle_id ?? null;
}
export function matchesVehicle(filter: string, vehicle: string | null | undefined) {
  return filter === 'all' || (filter === 'none' ? !vehicle : filter === vehicle);
}
