import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY = "https://connector-gateway.lovable.dev/google_maps";

function authHeaders() {
  const lk = process.env.LOVABLE_API_KEY;
  // Server-side Geocoding/Routes calls cannot use an HTTP-referrer-restricted browser key.
  const gk = process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY_1;
  if (!lk || !gk) throw new Error("Google Maps connector not configured");
  return { Authorization: `Bearer ${lk}`, "X-Connection-Api-Key": gk };
}

async function geocode(address: string): Promise<{ lat: number; lng: number; zip: string | null } | null> {
  const r = await fetch(`${GATEWAY}/maps/api/geocode/json?address=${encodeURIComponent(address)}`, { headers: authHeaders() });
  if (!r.ok) return null;
  const j: any = await r.json();
  const top = j?.results?.[0];
  if (!top) return null;
  const zip = top.address_components?.find((c: any) => c.types?.includes("postal_code"))?.short_name ?? null;
  return { lat: top.geometry.location.lat, lng: top.geometry.location.lng, zip };
}

export type RouteInfo = {
  miles: number | null;
  duration_seconds: number | null;
  duration_traffic_seconds: number | null;
  polyline: string | null;
};

async function routeInfo(
  o: { lat: number; lng: number },
  d: { lat: number; lng: number },
  intermediates: { lat: number; lng: number }[] = [],
): Promise<RouteInfo> {
  const r = await fetch(`${GATEWAY}/routes/directions/v2:computeRoutes`, {
    method: "POST",
    headers: {
      ...authHeaders(),
      "Content-Type": "application/json",
      "X-Goog-FieldMask":
        "routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: o.lat, longitude: o.lng } } },
      destination: { location: { latLng: { latitude: d.lat, longitude: d.lng } } },
      intermediates: intermediates.map((p) => ({
        location: { latLng: { latitude: p.lat, longitude: p.lng } },
      })),
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE",
      polylineQuality: "OVERVIEW",
    }),
  });
  if (!r.ok) return { miles: null, duration_seconds: null, duration_traffic_seconds: null, polyline: null };
  const j: any = await r.json();
  const top = j?.routes?.[0];
  const meters: number | undefined = top?.distanceMeters;
  const parseDur = (v: unknown): number | null => {
    if (typeof v !== "string") return null;
    const m = v.match(/^(\d+(?:\.\d+)?)s$/);
    return m ? Math.round(parseFloat(m[1])) : null;
  };
  return {
    miles: typeof meters === "number" ? +(meters / 1609.344).toFixed(2) : null,
    duration_seconds: parseDur(top?.staticDuration),
    duration_traffic_seconds: parseDur(top?.duration),
    polyline: typeof top?.polyline?.encodedPolyline === "string" ? top.polyline.encodedPolyline : null,
  };
}

// My Florida NEMT average pricing defaults (used when a provider hasn't set their own pricing).
// Ranges reflect typical Florida Medicaid / private-pay rates; midpoint is used for estimates.
export const FL_DEFAULTS = {
  ambulatory: { load: 50,  loadMax: 50,  perMileMin: 1.50, perMileMax: 3.50 },
  wheelchair: { load: 60,  loadMax: 60,  perMileMin: 2.00, perMileMax: 5.00 },
  gurney:     { load: 100, loadMax: 200, perMileMin: 4.50, perMileMax: 4.50 },
};
// Wait time: $15 per 30 minutes = $0.50/min
export const FL_WAIT_PER_MIN = 0.5;

export function estimateCostCents(transportType: string | null | undefined, miles: number, legs: number = 1): number {
  const k = (transportType ?? "ambulatory") as keyof typeof FL_DEFAULTS;
  const r = FL_DEFAULTS[k] ?? FL_DEFAULTS.ambulatory;
  const loadMid = (r.load + r.loadMax) / 2;
  const mileMid = (r.perMileMin + r.perMileMax) / 2;
  const lgs = Math.max(1, Math.floor(legs || 1));
  return Math.round((loadMid * lgs + mileMid * miles) * 100);
}

/** Geocode pickup & dropoff for a public ride request, compute miles + duration + polyline + estimate, then write back.
 *  Callers must present a short-lived enrichment token issued by submitRideRequest so anonymous visitors
 *  can't harvest data or trigger paid Maps calls against arbitrary ride_request UUIDs.
 */
export const enrichRideRequest = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) =>
    z.object({ id: z.string().uuid(), token: z.string().min(10).max(400) }).parse(i),
  )
  .handler(async ({ data }) => {
    const { verifyEnrichmentToken } = await import("@/lib/enrichment-token.server");
    if (!verifyEnrichmentToken(data.id, data.token)) {
      return { ok: false as const, error: "invalid_token" };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: req, error } = await supabaseAdmin
      .from("ride_requests")
      .select("id,pickup_address,pickup_city,pickup_state,pickup_zip,dropoff_address,dropoff_city,dropoff_state,dropoff_zip,transport_type,trip_type,round_trip,additional_stops,patient_email,patient_first_name,pickup_date,pickup_time")
      .eq("id", data.id).single();
    if (error || !req) return { ok: false as const, error: "not_found" };

    if(!req.pickup_state||!req.dropoff_state)return {ok:false as const,error:'regional_review_required'};
    const pickupStr = [req.pickup_address, req.pickup_city, req.pickup_state,req.pickup_zip].filter(Boolean).join(", ");
    const dropoffStr = [req.dropoff_address, req.dropoff_city, req.dropoff_state,req.dropoff_zip].filter(Boolean).join(", ");
    const stops = Array.isArray((req as any).additional_stops) ? (req as any).additional_stops : [];
    const [p, d, ...stopGeos] = await Promise.all([
      geocode(pickupStr),
      geocode(dropoffStr),
      ...stops.map((s: any) => s?.state?geocode([s?.address, s?.city, s.state,s.zip].filter(Boolean).join(", ")):Promise.resolve(null)),
    ]);
    if (!p || !d) {
      if (req.patient_email) {
        await enqueueConfirmationEmail(supabaseAdmin, req as any, null, null);
      }
      return { ok: false as const, error: "geocode_failed" };
    }
    const validIntermediates = stopGeos.filter((g): g is { lat: number; lng: number; zip: string | null } => !!g);
    const info = await routeInfo(p, d, validIntermediates);

    const isRoundTrip = req.trip_type === "round_trip" || req.round_trip === true;
    const multiplier = isRoundTrip ? 2 : 1;
    // Legs = 1 for one-way, 2 for round trip, or 1 + additional stops for multi-trip.
    const legs = isRoundTrip ? 2 : 1 + validIntermediates.length;
    const adjustedMiles = info.miles != null ? +(info.miles * multiplier).toFixed(2) : null;
    const cents = adjustedMiles != null && req.pickup_state==='FL'&&req.dropoff_state==='FL' ? estimateCostCents(req.transport_type, adjustedMiles, legs) : null;

    await supabaseAdmin.from("ride_requests").update({
      pickup_lat: p.lat, pickup_lng: p.lng, pickup_zip: req.pickup_zip||p.zip,
      dropoff_lat: d.lat, dropoff_lng: d.lng,
      distance_miles: adjustedMiles,
      estimated_cost_cents: cents,
      estimated_duration_seconds: info.duration_seconds != null ? info.duration_seconds * multiplier : null,
      estimated_duration_traffic_seconds: info.duration_traffic_seconds != null ? info.duration_traffic_seconds * multiplier : null,
      route_polyline: info.polyline,
      route_computed_at: new Date().toISOString(),
    } as any).eq("id", data.id);

    if (req.patient_email) {
      await enqueueConfirmationEmail(supabaseAdmin, req as any, adjustedMiles, cents);
    }

    return {
      ok: true as const,
      miles: adjustedMiles,
      duration_seconds: info.duration_seconds != null ? info.duration_seconds * multiplier : null,
      duration_traffic_seconds: info.duration_traffic_seconds != null ? info.duration_traffic_seconds * multiplier : null,
      polyline: info.polyline,
      estimated_cost_cents: cents,
      pickup_zip: p.zip,
      pickup_lat: p.lat,
      pickup_lng: p.lng,
      dropoff_lat: d.lat,
      dropoff_lng: d.lng,
    };
  });

async function enqueueConfirmationEmail(
  admin: any,
  req: {
    id: string;
    patient_email: string;
    patient_first_name: string | null;
    pickup_date: string;
    pickup_time: string;
    pickup_address: string;
    dropoff_address: string;
    trip_type: string | null;
    round_trip: boolean | null;
  },
  miles: number | null,
  cents: number | null,
) {
  const tripLabel =
    req.trip_type === "round_trip" || req.round_trip
      ? "Round trip"
      : req.trip_type === "multi_trip"
      ? "Multi-stop trip"
      : "One-way trip";
  const estLine =
    cents != null
      ? `Estimated trip cost: $${(cents / 100).toFixed(2)}${miles != null ? ` (~${miles.toFixed(1)} mi, ${tripLabel.toLowerCase()})` : ""}`
      : `Estimated trip cost: pending — a dispatcher will confirm your quote shortly.`;
  const body = [
    `Hi ${req.patient_first_name || "there"},`,
    ``,
    `Thank you for your ride request. We have received the following details:`,
    ``,
    `• Trip type: ${tripLabel}`,
    `• Pickup: ${req.pickup_address}`,
    `• Drop-off: ${req.dropoff_address}`,
    `• Scheduled: ${req.pickup_date} at ${req.pickup_time}`,
    `• ${estLine}`,
    ``,
    `This is an estimate only. The final price may change after dispatcher review, provider assignment, wait time, additional stops, or manual quoting. You will receive a confirmed price before your trip is dispatched.`,
    ``,
    `A dispatcher will confirm your pickup details by phone or email within two hours. Please be on the lookout for our communication.`,
    ``,
    `— My Florida NEMT`,
  ].join("\n");
  await admin.from("notification_email_queue").insert({
    recipient_email: req.patient_email,
    subject: "Your ride request was received — My Florida NEMT",
    body,
    ride_request_id: req.id,
  });
}

/** Geocode a single address string (used by the provider Network panel to set their service center).
 *  Requires an authenticated session so anonymous callers can't burn the Google Maps quota. */
export const geocodeAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ address: z.string().min(3).max(300) }).parse(i))
  .handler(async ({ data }) => {
    const g = await geocode(data.address);
    if (!g) return { ok: false as const, error: "geocode_failed" };
    return { ok: true as const, ...g };
  });


/** Signed-in route estimate for the trip form: duration/miles only, never written to records. */
export const estimateTripRoute = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({
    origin: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    destination: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  }).strict().parse(i))
  .handler(async ({ data }) => {
    try {
      const info = await routeInfo(data.origin, data.destination);
      return { ok: info.duration_seconds != null, durationSeconds: info.duration_traffic_seconds ?? info.duration_seconds, miles: info.miles };
    } catch { return { ok: false, durationSeconds: null, miles: null }; }
  });

async function routeSegments(points: string[]) {
    try {
      const coords = await Promise.all(points.map(p => geocode(p).catch(() => null)));
      const segments: (number | null)[] = [];
      const durationSegments: (number | null)[] = [];
      let firstDuration: number | null = null;
      for (let i = 0; i < coords.length - 1; i++) {
        const a = coords[i], b = coords[i + 1];
        if (!a || !b) { segments.push(null); durationSegments.push(null); continue; }
        const info = await routeInfo(a, b).catch(() => null);
        segments.push(info?.miles ?? null);
        const duration = info?.duration_traffic_seconds ?? info?.duration_seconds ?? null;
        durationSegments.push(duration != null && Number.isFinite(duration) && duration >= 0 ? duration : null);
        if (i === 0) firstDuration = durationSegments[i] ?? null;
      }
      const ok = segments.every(s => s != null);
      const durationComplete = durationSegments.length === points.length - 1 && durationSegments.every(s => s != null);
      return { ok, segments, totalMiles: ok ? Math.round(segments.reduce<number>((t, s) => t + (s as number), 0) * 10) / 10 : null, firstDurationSeconds: firstDuration, totalDurationSeconds: durationComplete ? durationSegments.reduce<number>((t, s) => t + (s ?? 0), 0) : null };
    } catch {
      return { ok: false, segments: [] as (number | null)[], totalMiles: null, firstDurationSeconds: null, totalDurationSeconds: null };
    }
}

/**
 * Ordered multi-segment mileage (one way, round trip, multi trip). Geocodes each
 * point server-side and routes every consecutive pair. Any missing segment makes
 * the total null (Review Required) — mileage is never invented.
 */
export const estimateTripRouteSegments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ points: z.array(z.string().trim().min(3).max(400)).min(2).max(12) }).strict().parse(i))
  .handler(async ({ data }) => routeSegments(data.points));

/**
 * Public Book a Trip drop-off estimate. Same routing as the portal read, but returns driving time only:
 * no mileage, coordinates or pricing leave the server, and nothing is stored.
 */
export const estimatePublicTripDurations = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => z.object({ points: z.array(z.string().trim().min(3).max(400)).min(2).max(12) }).strict().parse(i))
  .handler(async ({ data }) => {
    const r = await routeSegments(data.points);
    return { ok: r.ok, segments: [] as (number | null)[], totalMiles: null, firstDurationSeconds: r.firstDurationSeconds, totalDurationSeconds: r.totalDurationSeconds };
  });
