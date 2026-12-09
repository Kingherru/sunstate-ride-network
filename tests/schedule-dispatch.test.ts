import { describe, it, expect } from "vitest";
import { dispatchInfo, lanes } from "../src/lib/schedule-dispatch";
const leg = (id: string, start: string, end: string, key = "outbound"): any => ({ id, tripId: "t", key, index: 0, count: 2, type: "round_trip", date: "2026-12-10", start, end, driverId: "d", vehicleId: null, from: { address: "1 A St", city: "Orlando" }, to: { address: "2 B Ave", city: "Kissimmee" }, patient: "Syn Rider" });
describe("schedule lanes", () => {
  it("puts overlapping legs of one driver side by side and separate legs full width", () => {
    const { res } = lanes([leg("a", "08:00", "09:00"), leg("b", "08:30", "09:30"), leg("c", "10:00", "11:00")]);
    expect(res.get("a")).toEqual({ lane: 0, of: 2 });
    expect(res.get("b")).toEqual({ lane: 1, of: 2 });
    expect(res.get("c")).toEqual({ lane: 0, of: 1 });
  });
});
describe("dispatch info", () => {
  it("uses booking fields, reverses addresses on the return, and marks estimates", () => {
    const trip = { pickup_state: "FL", pickup_zip: "32801", dropoff_state: "FL", dropoff_zip: "34741", appointment_time: "09:15", patient_phone: "555", estimated_cost_cents: 4500, payment_source: "private_pay", return_dropoff_time: "16:00" };
    const out = dispatchInfo(leg("o", "08:00", "08:45"), trip), ret = dispatchInfo(leg("r", "15:00", "16:00", "return"), trip);
    expect(out.pickupAddr).toBe("1 A St, Orlando, FL 32801");
    expect(out.dropEstimate).toBe(true);
    expect(out.appointment).toBe("09:15");
    expect(out.duration).toBe("45 min");
    expect(out.payment).toBe("private pay · $45.00 booking total");
    expect(ret.dropAddr).toBe("2 B Ave, Kissimmee, FL 32801");
    expect(ret.dropEstimate).toBe(false);
    expect(ret.appointment).toBeNull();
  });
  it("leaves values missing without a booking row", () => {
    const x = dispatchInfo(leg("p", "08:00", "09:00"), undefined);
    expect([x.phone, x.payment, x.mobility]).toEqual([null, null, null]);
  });
  it("uses each multi-stop's own stored state and ZIP, with no miles per stop", () => {
    const trip = { dropoff_state: "FL", dropoff_zip: "32789", estimated_miles: 9, additional_stops: [{ address: "3 C Rd", city: "Orlando", state: "FL", zip: "32803" }, { address: "4 D Ln", city: "Apopka" }] };
    const s0 = dispatchInfo({ ...leg("s0", "11:00", "12:00", "stop-0"), type: "multi", from: { address: "2 B Ave", city: "Winter Park" }, to: { address: "3 C Rd", city: "Orlando" } }, trip);
    const s1 = dispatchInfo({ ...leg("s1", "12:00", "13:00", "stop-1"), type: "multi", from: { address: "3 C Rd", city: "Orlando" }, to: { address: "4 D Ln", city: "Apopka" } }, trip);
    expect(s0.pickupAddr).toBe("2 B Ave, Winter Park, FL 32789");
    expect(s0.dropAddr).toBe("3 C Rd, Orlando, FL 32803");
    expect(s1.dropAddr).toBe("4 D Ln, Apopka");
    expect(s0.miles).toBeNull();
  });
});
import { clockTime } from "../src/lib/schedule-planning";
describe("schedule clock", () => { it("shows 7:34 in both 12- and 24-hour formats", () => { expect(clockTime("07:34", "12")).toMatch(/7:34\s?AM/); expect(clockTime("15:05", "24")).toBe("15:05"); }); });
