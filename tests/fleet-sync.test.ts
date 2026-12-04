import { describe, expect, it } from "vitest";
import { syncDriverPrimary, syncVehicleDriver } from "../src/lib/fleet-sync.server";
import { fleetRows, vehiclesWithoutDriver } from "../src/lib/fleet-table";

/** In-memory stand-in for the database's update().eq().neq() chain. */
function mockDb(tables: Record<string, any[]>) {
  return { from: (t: string) => ({ update: (patch: any) => {
    const filters: ((r: any) => boolean)[] = [];
    const run = () => { for (const r of tables[t] ?? []) if (filters.every(f => f(r))) Object.assign(r, patch); };
    const chain: any = { eq: (k: string, v: any) => (filters.push(r => r[k] === v), chain), neq: (k: string, v: any) => (filters.push(r => r[k] !== v), chain), then: (res: any) => { run(); res({ error: null }); } };
    return chain;
  } }) };
}
const setup = () => ({
  drivers: [{ id: "a", first_name: "A", last_name: "", workspace_id: "w", primary_vehicle_id: "v1" }, { id: "b", first_name: "B", last_name: "", workspace_id: "w", primary_vehicle_id: null }],
  vehicles: [{ id: "v1", name: "1", workspace_id: "w", assigned_driver_id: "a" }, { id: "v2", name: "2", workspace_id: "w", assigned_driver_id: "a" }, { id: "v3", name: "3", workspace_id: "w", assigned_driver_id: null }],
});
const reload = (db: ReturnType<typeof setup>) => JSON.parse(JSON.stringify(db)) as ReturnType<typeof setup>;
const rowsOf = (db: ReturnType<typeof setup>) => fleetRows(db.drivers, db.vehicles).map(r => [r.driver.id, r.vehicles.map(v => v.id)]);

describe("fleet save sync", () => {
  it("switching a driver's primary vehicle keeps their other vehicles", async () => {
    const t = setup(); await syncDriverPrimary(mockDb(t), "w", "a", "v3");
    const r = reload(t);
    expect(rowsOf(r)).toEqual([["a", ["v1", "v2", "v3"]], ["b", []]]);
    expect(vehiclesWithoutDriver(r.drivers, r.vehicles)).toEqual([]);
  });
  it("reassigning a vehicle moves it to the new driver only and clears the stale pointer", async () => {
    const t = setup(); await syncVehicleDriver(mockDb(t), "w", "v1", "b"); t.vehicles[0]!.assigned_driver_id = "b";
    const r = reload(t);
    expect(r.drivers[0]!.primary_vehicle_id).toBeNull();
    expect(rowsOf(r)).toEqual([["a", ["v2"]], ["b", ["v1"]]]);
  });
  it("unassigning a vehicle puts it in Missing Driver", async () => {
    const t = setup(); await syncVehicleDriver(mockDb(t), "w", "v1", null); t.vehicles[0]!.assigned_driver_id = null;
    const r = reload(t);
    expect(r.drivers[0]!.primary_vehicle_id).toBeNull();
    expect(rowsOf(r)).toEqual([["a", ["v2"]], ["b", []]]);
    expect(vehiclesWithoutDriver(r.drivers, r.vehicles).map(v => v.id)).toEqual(["v1", "v3"]);
  });
});
