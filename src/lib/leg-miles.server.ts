import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";
type Stop = { address?: string; street?: string; city?: string; state?: string; zip?: string };
type TripAddr = { pickup_address: string | null; pickup_city: string | null; pickup_state: string | null; pickup_zip: string | null; dropoff_address: string | null; dropoff_city: string | null; dropoff_state: string | null; dropoff_zip: string | null; additional_stops: unknown; round_trip: boolean | null };

const join = (...p: (string | null | undefined)[]) => p.map(s => (s ?? "").trim()).filter(Boolean).join(", ");

/** Ordered pickup/drop-off pairs matching canonical leg numbering: outbound, each stop, then return. */
export function legPairs(t: TripAddr): [string, string][] {
  const pickup = join(t.pickup_address, t.pickup_city, t.pickup_state, t.pickup_zip);
  const dropoff = join(t.dropoff_address, t.dropoff_city, t.dropoff_state, t.dropoff_zip);
  const stops = Array.isArray(t.additional_stops) ? (t.additional_stops as Stop[]).map(s => join(s?.address ?? s?.street, s?.city, s?.state, s?.zip)) : [];
  const chain = [pickup, dropoff, ...stops];
  const pairs: [string, string][] = [];
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], b = chain[i + 1];
    if (a !== undefined && b !== undefined) pairs.push([a, b]);
  }
  if (t.round_trip && stops.length === 0) pairs.push([dropoff, pickup]);
  return pairs;
}

export const legMilesKey = (pairs: [string, string][]) => pairs.map(p => p.join(">")).join("|").toLowerCase();

async function driveMiles(origin: string, destination: string): Promise<number | null> {
  const lk = process.env['LOVABLE_API_KEY'], gk = process.env['GOOGLE_MAPS_API_KEY'];
  if (!lk || !gk) throw new Error("Google Maps connector not configured");
  const r = await fetch(`${GATEWAY}/routes/directions/v2:computeRoutes`, {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk, "Content-Type": "application/json", "X-Goog-FieldMask": "routes.distanceMeters" },
    body: JSON.stringify({ origin: { address: origin }, destination: { address: destination }, travelMode: "DRIVE" }),
  });
  if (!r.ok) {
    const body = await r.text();
    console.error(`Leg mileage route failed [${r.status}]: ${body}`);
    if (r.status === 403) {
      if (body.includes('API_KEY_HTTP_REFERRER_BLOCKED')) throw new Error('Google Maps server key is referrer-restricted. Set its application restrictions to None or IP addresses in Google Cloud Console.');
      if (body.includes('API_KEY_SERVICE_BLOCKED')) throw new Error('Google Maps server key does not allow Routes API. Add Routes API to its allowed APIs in Google Cloud Console.');
      throw new Error('Google Maps denied the route (403). Check server key restrictions in Google Cloud Console.');
    }
    return null;
  }
  const j = await r.json() as { routes?: { distanceMeters?: number }[] };
  const route = j.routes?.[0];
  if (!route) return null;
  const meters = route.distanceMeters ?? 0;
  // A zero-length route between different addresses means Google could not place them; never store it.
  if (!Number.isFinite(meters) || meters < 0 || (meters === 0 && origin.toLowerCase() !== destination.toLowerCase())) return null;
  return Math.round(meters / 1609.344 * 10) / 10;
}

/** Calculates and stores per-leg driving miles when missing or stale. Never throws into the save path. */
export async function ensureTripLegMiles(tripId: string, force = false, routes = new Map<string, number>()): Promise<{ ok: boolean; miles?: number[] }> {
  try {
    const { data: t } = await supabaseAdmin.from("trips").select("id,pickup_address,pickup_city,pickup_state,pickup_zip,dropoff_address,dropoff_city,dropoff_state,dropoff_zip,additional_stops,round_trip,leg_miles,leg_miles_key,leg_miles_at").eq("id", tripId).maybeSingle();
    if (!t) return { ok: false };
    const pairs = legPairs(t as TripAddr);
    const stops = Array.isArray(t.additional_stops) ? t.additional_stops as Stop[] : [];
    if (!t.pickup_address?.trim() || !t.dropoff_address?.trim() || stops.some(s => !(s?.address ?? s?.street)?.trim()) || pairs.length === 0 || pairs.length > 12 || pairs.some(([a, b]) => a.length < 3 || b.length < 3)) return { ok: false };
    const key = legMilesKey(pairs);
    if (!force && t.leg_miles?.length === pairs.length && t.leg_miles.every(m => Number.isFinite(m) && m >= 0) && t.leg_miles_key === key) return { ok: true, miles: t.leg_miles };
    const miles: number[] = [];
    for (const [a, b] of pairs) {
      const routeKey = legMilesKey([[a,b]]);
      const m = routes.get(routeKey) ?? await driveMiles(a, b);
      if (m == null) return { ok: false };
      routes.set(routeKey, m); miles.push(m);
    }
    const { id: _id, leg_miles: _oldMiles, leg_miles_key: _oldKey, leg_miles_at: _at, ...snapshot } = t;
    const { data: stored, error } = await supabaseAdmin.rpc('store_trip_leg_miles', { _trip: tripId, _snapshot: snapshot, _miles: miles, _key: key });
    if (error) { console.error("leg miles save failed", error.code); return { ok: false }; }
    if (!stored) return { ok: false };
    return { ok: true, miles };
  } catch (e) { console.error("leg miles failed", e instanceof Error ? e.message : e); return { ok: false }; }
}
