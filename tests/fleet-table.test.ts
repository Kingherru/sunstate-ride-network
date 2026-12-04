import { describe, expect, it } from "vitest";
import { fleetRows, vehiclesWithoutDriver, driverKind, isOnVacation } from "../src/lib/fleet-table";

const d = (id: string, extra = {}) => ({ id, first_name: id, last_name: "X", ...extra });
describe("fleet table grouping", () => {
  it("lists multiple vehicles under one driver", () => {
    const rows = fleetRows([d("a"), d("b")], [{ id: "v1", name: "1", assigned_driver_id: "a" }, { id: "v2", name: "2", assigned_driver_id: "a" }]);
    expect(rows[0]?.vehicles.map(v => v.id)).toEqual(["v1", "v2"]);
    expect(rows[1]?.vehicles).toEqual([]);
  });
  it("puts vehicles with no driver in Missing Driver, and reassignment moves them", () => {
    const vs = [{ id: "v1", name: "1", assigned_driver_id: null }, { id: "v2", name: "2", assigned_driver_id: "b" }];
    expect(vehiclesWithoutDriver([d("a"), d("b")], vs).map(v => v.id)).toEqual(["v1"]);
    expect(fleetRows([d("a"), d("b")], vs)[1]?.vehicles.map(v => v.id)).toEqual(["v2"]);
  });
  it("colors W-9 as contractor and others as provider", () => {
    expect(driverKind("independent_contractor")).toBe("contractor");
    expect(driverKind("employee_w2")).toBe("provider");
    expect(driverKind(null)).toBe("provider");
  });
  it("vacation mode applies only inside the saved dates", () => {
    expect(isOnVacation({ vacation_start: "2026-12-01", vacation_end: "2099-12-31" }, "2026-12-04")).toBe(true);
    expect(isOnVacation({ vacation_start: null, vacation_end: null }, "2026-12-04")).toBe(false);
  });
});
