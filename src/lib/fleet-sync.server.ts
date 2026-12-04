/** Keeps driver.primary_vehicle_id and vehicle.assigned_driver_id consistent without unassigning a driver's other vehicles. */
type Db = { from: (t: string) => any };

/** Driver form changed its primary vehicle: claim that vehicle only; other vehicles stay with the driver. */
export async function syncDriverPrimary(db: Db, workspaceId: string, driverId: string, vehicleId: string | null) {
  if (!vehicleId) return;
  await db.from("drivers").update({ primary_vehicle_id: null }).eq("workspace_id", workspaceId).eq("primary_vehicle_id", vehicleId).neq("id", driverId);
  await db.from("vehicles").update({ assigned_driver_id: driverId }).eq("id", vehicleId).eq("workspace_id", workspaceId);
}

/** Vehicle form set or cleared its driver: drop every stale primary pointer to this vehicle, then point the new driver at it. */
export async function syncVehicleDriver(db: Db, workspaceId: string, vehicleId: string, driverId: string | null) {
  await db.from("drivers").update({ primary_vehicle_id: null }).eq("workspace_id", workspaceId).eq("primary_vehicle_id", vehicleId);
  if (driverId) await db.from("drivers").update({ primary_vehicle_id: vehicleId }).eq("id", driverId).eq("workspace_id", workspaceId);
}
