/** Pure grouping rules for the Fleet & Drivers table (client-safe). */
export type FleetDriver = { id: string; first_name: string; last_name: string; phone?: string | null; email?: string | null; status?: string | null; employment_type?: string | null; availability?: unknown; vacation_start?: string | null; vacation_end?: string | null; primary_vehicle_id?: string | null; workspace_id?: string | null };
export type FleetVehicle = { id: string; name: string; plate?: string | null; vehicle_type?: string | null; status?: string | null; assigned_driver_id?: string | null };

/** W-9 contractors are orange, everyone else in the business is a provider (W-2) driver. */
export function driverKind(employment?: string | null): "provider" | "contractor" {
  return employment === "independent_contractor" ? "contractor" : "provider";
}

/** A driver's vehicles: every vehicle naming them as primary driver, plus their own primary vehicle, each once. */
export function fleetRows(drivers: FleetDriver[], vehicles: FleetVehicle[]) {
  return drivers.map(driver => ({
    driver,
    vehicles: vehicles.filter(v => v.assigned_driver_id === driver.id || (v.id === driver.primary_vehicle_id && !v.assigned_driver_id)),
  }));
}

export function vehiclesWithoutDriver(drivers: FleetDriver[], vehicles: FleetVehicle[]) {
  const claimed = new Set(fleetRows(drivers, vehicles).flatMap(r => r.vehicles.map(v => v.id)));
  return vehicles.filter(v => !claimed.has(v.id));
}

export function isOnVacation(d: Pick<FleetDriver, "vacation_start" | "vacation_end">, today: string) {
  return Boolean(d.vacation_start && d.vacation_end && today >= d.vacation_start.slice(0, 10) && today <= d.vacation_end.slice(0, 10));
}
