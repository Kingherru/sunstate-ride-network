import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
type Stop = { address?: string; street?: string; city?: string; state?: string; zip?: string };
type TripAddr = { pickup_address: string | null; pickup_city: string | null; pickup_state: string | null; pickup_zip: string | null; dropoff_address: string | null; dropoff_city: string | null; dropoff_state: string | null; dropoff_zip: string | null; additional_stops: unknown; round_trip: boolean | null };

const join = (...p: (string | null | undefined)[]) => p.map(s => (s ?? "").trim()).filter(Boolean).join(", ");

/** Ordered pickup/drop-off pairs matching canonical leg numbering: outbound, each stop, then return. */
export function legPairs(t: TripAddr): [string, string][] {
  const pickup = join(t.pickup_address, t.pickup_city, t.pickup_state, t.pickup_zip);
  const dropoff = join(t.dropoff_address, t.dropoff_city, t.dropoff_state, t.dropoff_zip);
  const stops = Array.isArray(t.additional_stops) ? (t.additional_stops as Stop[]).map(s => join(s.address ?? s.street, s.city, s.state, s.zip)) : [];
  const chain = [pickup, dropoff, ...stops];
  const pairs: [string, string][] = [];
  for (let i = 0; i < chain.length - 1; i++) pairs.push([chain[i]!, chain[i + 1]!]);
  if (t.round_trip && stops.length === 0) pairs.push([dropoff, pickup]);
  return pairs;
}

export const legMilesKey = (pairs: [string, string][]) => pairs.map(p => p.join(">")).join("|").toLowerCase();

async function driveMiles(origin: string, destination: string): Promise<number | null> {
  const lk = process.env.LOVABLE_API_KEY, gk = process.env.GOOGLE_MAPS_API_KEY;
  if (!lk || !gk) throw new Error("Google Maps connector not configured");
  const r = await fetch(`${GATEWAY}/routes/directions/v2:computeRoutes`, {
    method: "POST",
    headers: { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk, "Content-Type": "application/json", "X-Goog-FieldMask": "routes.distanceMeters" },
    body: JSON.stringify({ origin: { address: origin }, destination: { address: destination }, travelMode: "DRIVE" }),
  });
  if (!r.ok) { console.error(`Leg mileage route failed [${r.status}]: ${await r.text()}`); return null; }
  const j = await r.json() as { routes?: { distanceMeters?: number }[] };
  const route = j.routes?.[0];
  if (!route) return null;
  const meters = route.distanceMeters ?? 0;
  // A zero-length route between different addresses means Google could not place them; never store it.
  if (meters === 0 && origin.toLowerCase() !== destination.toLowerCase()) return null;
  return Math.round(meters / 1609.344 * 10) / 10;
}

/** Calculates and stores per-leg driving miles when missing or stale. Never throws into the save path. */
export async function ensureTripLegMiles(tripId: string, force = false): Promise<{ ok: boolean; miles?: number[] }> {
  try {
    const { data: t } = await supabaseAdmin.from("trips").select("id,pickup_address,pickup_city,pickup_state,pickup_zip,dropoff_address,dropoff_city,dropoff_state,dropoff_zip,additional_stops,round_trip,leg_miles,leg_miles_key,distance_miles").eq("id", tripId).maybeSingle();
    if (!t) return { ok: false };
    const pairs = legPairs(t as TripAddr);
    if (pairs.length === 0 || pairs.some(([a, b]) => a.length < 3 || b.length < 3)) return { ok: false };
    const key = legMilesKey(pairs);
    if (!force && t.leg_miles && t.leg_miles_key === key) return { ok: true, miles: t.leg_miles as number[] };
    const miles: number[] = [];
    for (const [a, b] of pairs) { const m = await driveMiles(a, b); if (m == null) return { ok: false }; miles.push(m); }
    const total = Math.round(miles.reduce((s, m) => s + m, 0) * 10) / 10;
    const patch: Record<string, unknown> = { leg_miles: miles, leg_miles_key: key, leg_miles_at: new Date().toISOString() };
    if (t.distance_miles == null) patch.distance_miles = total;
    const { error } = await supabaseAdmin.from("trips").update(patch as never).eq("id", tripId);
    if (error) { console.error("leg miles save failed", error.code); return { ok: false }; }
    return { ok: true, miles };
  } catch (e) { console.error("leg miles failed", e instanceof Error ? e.message : e); return { ok: false }; }
}
