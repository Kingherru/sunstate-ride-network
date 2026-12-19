import { reservationServerFilter } from "./reservation-buckets";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Region helper kept inline (mirror of forms.functions REGION_BY_CITY to avoid cross-import surprises)
const REGION_BY_CITY: Record<string, string> = {
  jacksonville: "Northeast Florida",
  orlando: "Central Florida",
  tampa: "Gulf Coast",
  miami: "South Florida",
  tallahassee: "Florida Panhandle",
  "fort-lauderdale": "Broward County",
  "fort lauderdale": "Broward County",
  gainesville: "North Central Florida",
  "daytona-beach": "Central Florida",
  "daytona beach": "Central Florida",
  daytona: "Central Florida",
  "southwest-florida": "Southwest Florida",
  "southwest florida": "Southwest Florida",
  "fort myers": "Southwest Florida",
  "fort-myers": "Southwest Florida",
  naples: "Southwest Florida",
  "cape coral": "Southwest Florida",
};
function regionFor(city: string): string {
  const k = city.trim().toLowerCase();
  return REGION_BY_CITY[k] ?? REGION_BY_CITY[k.replace(/\s/g, "-")] ?? "Statewide Florida";
}

async function ensureActiveMember(supabase: any, userId: string) {
  const { data } = await supabase
    .from("member_profiles")
    .select("membership_status, membership_tier, region")
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? { membership_status: null, membership_tier: null, region: null };
}

// Historically required a paid membership. Anyone signed in can now create trips —
// membership only affects who can *receive* referrals, not who can *send* them.
async function ensureCanSendTrip(supabase: any, userId: string) {
  return ensureActiveMember(supabase, userId);
}

async function assertPayerOwned(supabase: any, userId: string, payerId: string | null | undefined) {
  if (!payerId) return;
  const { data } = await supabase
    .from("payers")
    .select("id")
    .eq("id", payerId)
    .eq("owner_user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("Payer not found for this account");
}

/**
 * Resolve a HIPAA acknowledgment for the caller. Order:
 * 1. If the client passed a valid ackId owned by the user, use it.
 * 2. Reuse the user's most recent acknowledgment (managed in Settings).
 * 3. Fall back to auto-creating one for this action so trip creation is
 *    never blocked. The acknowledgment record is still written so audit
 *    logs remain complete.
 */
async function requireHipaaAck(
  supabase: any,
  userId: string,
  ackId: string | undefined,
  context: string,
): Promise<string> {
  if (ackId) {
    const { data } = await supabase
      .from("hipaa_acknowledgments")
      .select("id")
      .eq("id", ackId)
      .eq("user_id", userId)
      .maybeSingle();
    if (data?.id) return data.id;
  }
  const { data: latest } = await supabase
    .from("hipaa_acknowledgments")
    .select("id")
    .eq("user_id", userId)
    .order("acknowledged_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest?.id) return latest.id;
  const { data: created, error } = await supabase
    .from("hipaa_acknowledgments")
    .insert({ user_id: userId, context, version: "v1" })
    .select("id")
    .single();
  if (error || !created?.id) {
    throw new Error("Could not record HIPAA acknowledgment. Please try again.");
  }
  return created.id as string;
}

/**
 * List providers in the caller's region that are eligible to receive trips.
 * Admin/staff/dispatcher and facility accounts are excluded server-side.
 */
export const listRegionalProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const me = await ensureActiveMember(supabase, userId);
    if (!me.region) return [];
    const { data, error } = await supabase.rpc("list_eligible_providers_in_region", {
      _region: me.region,
    });
    if (error) throw error;
    return (data ?? []).map((p: any) => ({
      id: p.user_id as string,
      user_id: p.user_id as string,
      company_name: p.company_name ?? p.display_id ?? "Provider",
      contact_name: p.contact_name ?? "",
      email: p.dispatch_email ?? "",
      dispatch_email: p.dispatch_email ?? "",
      phone: p.phone ?? "",
      city: p.city ?? "",
      region: p.region ?? "",
      status: "approved" as const,
    }));
  });


function normalizeDateInput(v: unknown): unknown {
  if (v == null || v === "") return v;
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s) return s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Handle ISO datetime "2026-07-20T00:00:00.000Z" or "MM/DD/YYYY"
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return s;
}
function normalizeTimeInput(v: unknown): unknown {
  if (v == null || v === "") return v;
  if (typeof v !== "string") return v;
  const s = v.trim();
  if (!s) return s;
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(s)) return s;
  const m = s.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (m) {
    let h = parseInt(m[1], 10);
    const suffix = m[3]?.toLowerCase();
    if (suffix === "pm" && h < 12) h += 12;
    if (suffix === "am" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }
  return s;
}

const tripBaseSchema = z.object({
  patient_first_name: z.string().trim().min(1).max(80),
  patient_last_name: z.string().trim().min(1).max(80),
  patient_phone: z.string().trim().max(32).optional().nullable(),
  patient_email: z.string().trim().email("Enter a valid email").max(255).optional().nullable().or(z.literal("")),
  pickup_address: z.string().trim().min(1).max(255),
  pickup_city: z.string().trim().min(1).max(80),
  pickup_zip: z.string().trim().max(10).optional().nullable(),
  pickup_date: z.preprocess(normalizeDateInput, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pickup date is required (YYYY-MM-DD)")),
  pickup_time: z.preprocess(normalizeTimeInput, z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Pickup time is required (HH:MM)")),
  pickup_address_details: z.string().trim().max(255).optional().nullable(),
  appointment_time: z.preprocess(normalizeTimeInput, z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "HH:MM").optional().nullable()),
  return_pickup_time: z.preprocess(normalizeTimeInput, z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "HH:MM").optional().nullable()),
  return_dropoff_time: z.preprocess(normalizeTimeInput, z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "HH:MM").optional().nullable()),
  return_date: z.preprocess(normalizeDateInput, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().nullable()),
  return_pickup_building: z.string().trim().max(120).optional().nullable(),
  return_pickup_doctor: z.string().trim().max(120).optional().nullable(),
  return_pickup_suite: z.string().trim().max(60).optional().nullable(),
  dropoff_address: z.string().trim().min(1).max(255),
  dropoff_city: z.string().trim().min(1).max(80),
  dropoff_zip: z.string().trim().max(10).optional().nullable(),
  transport_type: z.enum(["ambulatory", "wheelchair", "stretcher", "gurney"]).optional(),
  round_trip: z.boolean().optional(),
  /**
   * Multi-stop support. Only stops the requester explicitly entered are
   * stored — blank rows are dropped so no phantom stop is ever billed.
   */
  additional_stops: z
    .array(
      z.object({
        address: z.string().trim().max(300),
        city: z.string().trim().max(100),
        pickupTime: z.preprocess(normalizeTimeInput, z.string().trim().max(8).optional().nullable()).optional(),
        note: z.string().trim().max(300).optional().nullable(),
      }),
    )
    .max(10)
    .optional()
    .transform((v) => (v ?? []).filter((s) => s.address.trim().length > 0 && s.city.trim().length > 0)),
  service_level: z.enum(["door_to_door", "bed_to_bed", "curb_to_curb", "driveway_pickup"]).optional().nullable(),
  needs_wheelchair: z.boolean().optional(),
  has_passenger: z.boolean().optional(),
  needs_assistance_to_vehicle: z.boolean().optional(),
  needs_surgery_signin: z.boolean().optional(),
  needs_surgery_signout: z.boolean().optional(),
  mobility_notes: z.string().trim().max(500).optional().nullable(),
  special_instructions: z.string().trim().max(1000).optional().nullable(),
  payer: z.string().trim().max(120).optional().nullable(),
  payer_id: z.string().uuid().optional().nullable(),
  // trip_number is system-generated; users cannot set it.
  patient_date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().nullable().or(z.literal("")),
  is_medicaid_patient: z.boolean().optional(),
  medicaid_number: z.string().trim().max(64).optional().nullable(),
  medicaid_plan: z.string().trim().max(120).optional().nullable(),
  authorization_number: z.string().trim().max(64).optional().nullable(),
  diagnosis_code: z.string().trim().max(32).optional().nullable(),
  emergency_contact_name: z.string().trim().max(120).optional().nullable(),
  emergency_contact_phone: z.string().trim().max(32).optional().nullable(),

  // Medical Deliveries — non-emergency medical item delivery.
  trip_kind: z.enum(["passenger", "medical_delivery"]).optional(),
  delivery_item_type: z
    .enum(["prescription", "lab_sample", "medical_supplies", "equipment", "dme", "other"])
    .optional()
    .nullable(),
  delivery_item_description: z.string().trim().max(500).optional().nullable(),
  delivery_weight_lbs: z.coerce.number().nonnegative().max(10000).optional().nullable(),
  delivery_temperature_sensitive: z.boolean().optional(),
  delivery_hazmat: z.boolean().optional(),
  delivery_signature_required: z.boolean().optional(),
  delivery_rush: z.boolean().optional(),
  delivery_recipient_name: z.string().trim().max(120).optional().nullable(),
  delivery_recipient_phone: z.string().trim().max(32).optional().nullable(),
});

const createTripSchema = tripBaseSchema.extend({
  source: z.enum(["manual", "csv"]).optional(),
  assigned_to: z.string().uuid().optional(),
  // HIPAA acknowledgment is managed from Settings. The server auto-resolves
  // the user's latest ack (or records one) if this is omitted.
  hipaa_ack_id: z.string().uuid().optional(),
});

/** Create a HIPAA acknowledgment for the current user. */
export const recordHipaaAck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { context: "send_trip" | "bulk_upload" | "api_push" | "public_request" | "settings" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("hipaa_acknowledgments")
      .insert({ user_id: userId, context: data.context, version: "v1" })
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id as string };
  });

/** Latest HIPAA acknowledgment status for the current user (for Settings). */
export const getMyHipaaAckStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data } = await supabase
      .from("hipaa_acknowledgments")
      .select("id, acknowledged_at, context, version")
      .eq("user_id", userId)
      .order("acknowledged_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      acknowledged: !!data?.id,
      latest_id: (data?.id as string | undefined) ?? null,
      acknowledged_at: (data?.acknowledged_at as string | undefined) ?? null,
      version: (data?.version as string | undefined) ?? null,
    };
  });

/** Create a trip (manual or CSV row). */
export const createTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const r = createTripSchema.safeParse(input);
    if (!r.success) throw new Error(JSON.stringify(r.error.issues));
    return r.data;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await ensureCanSendTrip(supabase, userId);
    await assertPayerOwned(supabase, userId, data.payer_id ?? null);
    const ackId = await requireHipaaAck(supabase, userId, data.hipaa_ack_id, "send_trip");

    // Prevent self-assignment: a caller must not create a trip assigned to
    // themselves — that would let them later mark it completed and trigger a
    // Stripe payout to their own connected account. Only staff may assign,
    // and even then, never to the creator.
    if (data.assigned_to) {
      if (data.assigned_to === userId) {
        throw new Error("You cannot assign a trip to yourself.");
      }
      const { data: staffRow } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .in("role", ["admin", "app_manager", "zone_manager", "dispatcher", "staff"])
        .maybeSingle();
      if (!staffRow) {
        throw new Error("Only staff may pre-assign a provider to a trip.");
      }
      // Ensure the target is an approved provider
      const { data: isProvider } = await supabase.rpc("is_approved_provider", { _user_id: data.assigned_to });
      if (!isProvider) throw new Error("Assigned user is not an approved provider.");
    }

    const region = regionFor(data.pickup_city);
    const { hipaa_ack_id: _ignore, assigned_to: assignedTo, additional_stops, ...rest } = data;
    const { data: row, error } = await supabase
      .from("trips")
      .insert({
        ...rest,
        additional_stops: additional_stops ?? [],
        created_by: userId,
        region,
        status: "open",
        source: data.source ?? "manual",
        hipaa_ack_id: ackId,
      })
      .select()
      .single();
    if (error) throw error;

    if (assignedTo) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: assignedRow, error: assignErr } = await supabaseAdmin
        .from("trips")
        .update({ assigned_to: assignedTo, status: "assigned" })
        .eq("id", row.id)
        .select()
        .single();
      if (assignErr) throw assignErr;
      { const { ensureTripLegMiles } = await import("./leg-miles.server"); await ensureTripLegMiles(row.id); }
      await sendTripConfirmationSafe(assignedRow);
      await notifyTripWorkflowSafe(assignedRow, userId);
      return assignedRow;
    }

    { const { ensureTripLegMiles } = await import("./leg-miles.server"); await ensureTripLegMiles(row.id); }
    await sendTripConfirmationSafe(row);
    await notifyTripWorkflowSafe(row, userId);
    return row;
  });

/**
 * Role-aware workflow notification. Sends exactly one class of email based on
 * who created the trip and who needs the next action. Silent on failure — the
 * customer-facing confirmation is already sent by this point.
 */
async function notifyTripWorkflowSafe(trip: any, callerUserId: string) {
  try {
    const {
      getCallerRole,
      getStaffRecipients,
      getProvidersInRegion,
      getUserMailbox,
      summarizeTrip,
      siteBase,
      fanOut,
    } = await import("@/lib/trips/notify.server");

    const role = await getCallerRole(callerUserId);
    const base = siteBase();
    const summary = summarizeTrip(trip);
    const providerUrl = `${base}/dashboard?tab=requests&trip=${trip.id}`;
    const staffUrl = `${base}/admin?tab=reservations&trip=${trip.id}`;

    // Trip was pre-assigned → notify that assignee to approve/decline.
    if (trip.assigned_to && trip.assigned_to !== callerUserId) {
      const caller = await getUserMailbox(callerUserId);
      const target = await getUserMailbox(trip.assigned_to);
      if (target.email) {
        await fanOut({
          templateName: "provider-approval-request",
          recipients: [{ email: target.email, name: target.name, userId: trip.assigned_to }],
          baseIdempotencyKey: `provider-approval-request:${trip.id}`,
          templateData: {
            ...summary,
            senderName: caller.name ?? (role === "staff" ? "My Florida NEMT" : "A provider"),
            reviewUrl: providerUrl,
          },
        });
      }
      return;
    }

    // Unassigned, created by staff → open quote request to regional providers.
    if (role === "staff") {
      const providers = await getProvidersInRegion(trip.region);
      if (providers.length) {
        await fanOut({
          templateName: "provider-quote-request",
          recipients: providers.map((p) => ({ email: p.email, name: p.name, userId: p.userId })),
          baseIdempotencyKey: `provider-quote-request:${trip.id}`,
          templateData: {
            ...summary,
            region: trip.region ?? "",
            viewUrl: providerUrl,
          },
          recipientNameKey: "providerName",
        });
      }
      return;
    }

    // Unassigned, created by patient / facility / provider → notify MFN staff.
    const staff = await getStaffRecipients();
    if (!staff.length) return;
    const label =
      role === "patient" ? "A new transportation request from a patient"
      : role === "facility" ? "A new transportation request from a facility"
      : "A new trip from a provider";
    await fanOut({
      templateName: "staff-new-trip-review",
      recipients: staff.map((s) => ({ email: s.email, userId: s.userId })),
      baseIdempotencyKey: `staff-new-trip-review:${trip.id}`,
      // Privacy: no addresses, dates, times or notes in staff email.
      templateData: {
        tripShortId: String(trip.trip_number ?? String(trip.id).slice(0, 8)),
        requestCategory: trip.trip_kind === "medical_delivery" ? "Medical Delivery" : "Passenger Transportation",
      },
    });
  } catch (e) {
    console.error("notifyTripWorkflowSafe failed");
  }
}

async function sendTripConfirmationSafe(trip: any) {
  try {
    const email = trip?.patient_email;
    if (!email) return;
    const { sendTripEmail } = await import("@/lib/trips/notify.server");
    await sendTripEmail({
      templateName: "trip-confirmation",
      recipientEmail: email,
      idempotencyKey: `trip-confirmation:${trip.id}`,
      // Privacy: request number and status only.
      templateData: {
        tripShortId: String(trip.trip_number ?? String(trip.id).slice(0, 8)),
        status: "Received — under review",
      },
    });
  } catch (e) {
    console.error("trip-confirmation send failed", e);
  }
}

const bulkTripsSchema = z.object({
  hipaa_ack_id: z.string().uuid().optional(),
  trips: z.array(tripBaseSchema).min(1).max(500),
});

/** Bulk create from a CSV upload. */
export const createTripsBulk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => bulkTripsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await ensureCanSendTrip(supabase, userId);
    const ackId = await requireHipaaAck(supabase, userId, data.hipaa_ack_id, "bulk_upload");
    const rows = data.trips.map((t) => ({
      // Carry every applicable field from the CSV row so bulk-created trips
      // land in the same shape as manually-created trips (no dropped fields
      // when the reservation is opened later).
      ...t,
      transport_type: t.transport_type ?? "ambulatory",
      round_trip: !!t.round_trip,
      created_by: userId,
      region: regionFor(t.pickup_city || ""),
      status: "open" as const,
      source: "csv" as const,
      hipaa_ack_id: ackId,
    }));

    const { data: inserted, error } = await supabase.from("trips").insert(rows).select("id");
    if (error) throw error;
    {
      const { ensureTripLegMiles } = await import("./leg-miles.server");
      // Bookings are already saved, so mileage lookups get a fixed time budget and never fail the upload;
      // rows not reached keep empty mileage and are filled when the booking is next saved or shared.
      const routes = new Map<string, number>();
      const deadline = Date.now() + 20_000;
      for (const r of inserted ?? []) {
        if (Date.now() >= deadline) break;
        await ensureTripLegMiles(r.id, false, routes);
      }
    }
    return { count: inserted?.length ?? 0 };
  });

/** Assign an existing trip to a provider (by their auth user_id).
 *  Providers may NEVER self-assign — the assignee must not be the caller,
 *  and must be an approved provider distinct from the trip creator. */
export const assignTrip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { trip_id: string; assigned_to: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await ensureActiveMember(supabase, userId);

    if (!data.assigned_to || data.assigned_to === userId) {
      throw new Error("You cannot assign a trip to yourself.");
    }
    const { data: isApproved } = await supabase.rpc("is_approved_provider", { _user_id: data.assigned_to });
    if (!isApproved) throw new Error("Assignee is not an approved provider.");

    // Load the trip and confirm the caller is the creator or an admin/dispatcher.
    const { data: trip } = await supabase
      .from("trips").select("id, created_by").eq("id", data.trip_id).maybeSingle();
    if (!trip) throw new Error("Trip not found.");
    const { data: isStaff } = await supabase.rpc("is_ops_staff", { _user_id: userId });
    if (trip.created_by !== userId && !isStaff) throw new Error("Forbidden.");
    if (data.assigned_to === trip.created_by) throw new Error("Provider cannot be the trip creator.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: updated, error } = await supabaseAdmin
      .from("trips")
      .update({ assigned_to: data.assigned_to, status: "assigned" })
      .eq("id", data.trip_id)
      .select()
      .single();
    if (error) throw error;
    await notifyTripWorkflowSafe(updated, userId);
    return { ok: true };
  });

/** Update trip status (accept/decline/complete). Marking `completed` queues
 *  the payout for validation (48h standard, Net-15 Medicaid) but never
 *  sends funds — an admin must release from the Admin Portal. */
export const updateTripStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    trip_id: string;
    status: "accepted" | "declined" | "completed" | "canceled";
    reason?: string | null;
  }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Authorize: caller must be sender (created_by), assigned provider (assigned_to), or ops/admin.
    const { data: tripRow, error: tripErr } = await supabase
      .from("trips")
      .select("id, created_by, assigned_to")
      .eq("id", data.trip_id)
      .maybeSingle();
    if (tripErr) throw tripErr;
    if (!tripRow) throw new Error("Reservation not found");

    const { data: roles } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roleSet = new Set((roles ?? []).map((r: { role: string }) => r.role));
    const isPrivileged = ["admin", "staff", "dispatcher", "app_manager", "zone_manager"].some((r) => roleSet.has(r));
    const isSender = tripRow.created_by === userId;
    const isRecipient = tripRow.assigned_to === userId;
    if (!isSender && !isRecipient && !isPrivileged) {
      throw new Error("You do not have permission to update this reservation");
    }

    // "declined" is stored as `canceled` + cancel_reason so the reservation
    // moves to Past and the reason is preserved for audits/emails.
    const effectiveStatus = data.status === "declined" ? "canceled" : data.status;
    const patch: Record<string, unknown> = { status: effectiveStatus };
    if (data.status === "completed") patch.completed_at = new Date().toISOString();
    if (data.status === "declined" || data.status === "canceled") {
      patch.cancel_reason = (data.reason ?? "").trim() || (data.status === "declined" ? "Declined by recipient" : "Canceled");
    }

    // Authenticated UPDATE on public.trips is revoked at column level for safety; use admin client after authz.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("trips").update(patch as never).eq("id", data.trip_id);
    if (error) throw error;

    if (data.status === "accepted") {
      try {
        const { data: trip } = await supabase
          .from("trips")
          .select("id, trip_number, patient_first_name, patient_last_name, patient_email, pickup_address, pickup_city, dropoff_address, dropoff_city, pickup_date, pickup_time, cost_total")
          .eq("id", data.trip_id)
          .maybeSingle();
        if (trip?.patient_email) {
          const { sendTripEmail } = await import("@/lib/trips/notify.server");
          const cents = Math.round(Number(trip.cost_total ?? 0) * 100);
          const amountUsd = (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
          const base = process.env.SITE_URL ?? "https://myfloridanemt.com";
          await sendTripEmail({
            templateName: "trip-accepted-invoice",
            recipientEmail: trip.patient_email,
            idempotencyKey: `trip-accepted:${trip.id}`,
            templateData: {
              recipientName: [trip.patient_first_name, trip.patient_last_name].filter(Boolean).join(" ") || "there",
              tripShortId: trip.trip_number ?? String(trip.id).slice(0, 8),
              pickupAddress: [trip.pickup_address, trip.pickup_city].filter(Boolean).join(", "),
              dropoffAddress: [trip.dropoff_address, trip.dropoff_city].filter(Boolean).join(", "),
              pickupDate: trip.pickup_date ?? "",
              pickupTime: trip.pickup_time ?? "",
              amountUsd,
              payUrl: `${base.replace(/\/$/, "")}/dashboard?tab=trips&pay=${trip.id}`,
            },
          });
        }
      } catch (e) {
        console.error("trip-accepted-invoice send failed", e);
      }
    }

    if (data.status === "completed") {
      try {
        const { releaseTripPayout } = await import("@/lib/payouts.functions");
        // This ONLY queues + validates; the transfer requires an admin action.
        await releaseTripPayout({ data: { trip_id: data.trip_id } });
      } catch (e) {
        console.error("Queue payout failed:", e);
      }
    }
    return { ok: true };
  });

const editableFieldsSchema = z.object({
  patient_phone: z.string().trim().max(32).nullable().optional(),
  patient_email: z.string().trim().email().max(255).nullable().optional().or(z.literal("")),
  emergency_contact_name: z.string().trim().max(120).nullable().optional(),
  emergency_contact_phone: z.string().trim().max(32).nullable().optional(),
  pickup_address: z.string().trim().max(255).nullable().optional(),
  pickup_address_details: z.string().trim().max(255).nullable().optional(),
  pickup_unit: z.string().trim().max(60).nullable().optional(),
  pickup_access_code: z.string().trim().max(40).nullable().optional(),
  dropoff_unit: z.string().trim().max(60).nullable().optional(),
  dropoff_access_code: z.string().trim().max(40).nullable().optional(),
  pickup_city: z.string().trim().max(80).nullable().optional(),
  pickup_zip: z.string().trim().max(10).nullable().optional(),
  pickup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  pickup_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  appointment_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  return_pickup_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  return_dropoff_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
  return_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  return_pickup_building: z.string().trim().max(120).nullable().optional(),
  return_pickup_doctor: z.string().trim().max(120).nullable().optional(),
  return_pickup_suite: z.string().trim().max(60).nullable().optional(),
  dropoff_address: z.string().trim().max(255).nullable().optional(),
  dropoff_city: z.string().trim().max(80).nullable().optional(),
  dropoff_zip: z.string().trim().max(10).nullable().optional(),
  mobility_notes: z.string().trim().max(1000).nullable().optional(),
  special_instructions: z.string().trim().max(2000).nullable().optional(),
  provider_notes: z.string().trim().max(2000).nullable().optional(),
  // NOTE: cost_total is intentionally NOT editable via this endpoint.
  // Fare/quote amounts must go through submit_trip_quote / decide_trip_quote,
  // which enforces caps and requires ops approval.

  payer: z.string().trim().max(120).nullable().optional(),
});

/**
 * Update editable trip details. Authorization: caller must be sender (created_by),
 * assigned provider (assigned_to), or an admin. Uses service role after authz check
 * because authenticated UPDATE on public.trips is revoked.
 */
export const updateTripDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ trip_id: z.string().uuid(), patch: editableFieldsSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Authorize: fetch trip and confirm caller role.
    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .select("id, created_by, assigned_to")
      .eq("id", data.trip_id)
      .maybeSingle();
    if (tripErr) throw tripErr;
    if (!trip) throw new Error("Trip not found");

    let isAdmin = false;
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleRow) isAdmin = (await supabase.rpc("is_master_admin", { _user_id: userId })).data === true;

    const isSender = trip.created_by === userId;
    const isRecipient = trip.assigned_to === userId;
    if (!isSender && !isRecipient && !isAdmin) {
      throw new Error("You do not have permission to edit this trip");
    }

    // Providers (recipients) may edit provider_notes only; senders/admins may edit all fields.
    // cost_total is deliberately excluded from this endpoint — use the trip quote RPC flow.
    const patch: Record<string, unknown> = {};
    const providerOnlyKeys = new Set(["provider_notes"]);
    const submittedEntries = Object.entries(data.patch).filter(([, v]) => v !== undefined);
    for (const [k, v] of submittedEntries) {
      if (isRecipient && !isSender && !isAdmin && !providerOnlyKeys.has(k)) continue;
      patch[k] = v === "" ? null : v;
    }
    if (submittedEntries.length > 0 && Object.keys(patch).length === 0) {
      // Provider tried to edit fields they're not allowed to change — don't silently drop.
      throw new Error(
        "As the assigned provider you can only edit Provider Notes on this reservation. Ask the requester or an admin to update the other details.",
      );
    }
    if (Object.keys(patch).length === 0) return { ok: true, updated: 0 };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("trips").update(patch as never).eq("id", data.trip_id);
    if (error) throw error;
    { const { ensureTripLegMiles } = await import("./leg-miles.server"); await ensureTripLegMiles(data.trip_id); }
    return { ok: true, updated: Object.keys(patch).length };
  });

/**
 * Set the final approved quote amount on a reservation before the invoice is sent.
 * Allowed for the reservation owner (created_by), the assigned provider, and ops
 * staff (admin/dispatcher/staff/app_manager). Blocked once the trip is completed,
 * canceled, or payment has been confirmed/paid.
 */
export const setReservationQuote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        trip_id: z.string().uuid(),
        amount_cents: z.number().int().min(0).max(10_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .select("id, created_by, assigned_to, status, payment_status")
      .eq("id", data.trip_id)
      .maybeSingle();
    if (tripErr) throw tripErr;
    if (!trip) throw new Error("Trip not found");

    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const roleSet = new Set((roles ?? []).map((r: any) => String(r.role)));
    const isOps = ["admin", "staff", "dispatcher", "app_manager"].some((r) => roleSet.has(r));
    const isSender = trip.created_by === userId;
    const isProvider = trip.assigned_to === userId;
    if (!isOps && !isSender && !isProvider) {
      throw new Error("You do not have permission to change the quote on this trip");
    }

    const status = String(trip.status ?? "").toLowerCase();
    if (["completed", "canceled", "cancelled", "no_show", "refunded"].includes(status)) {
      throw new Error("This trip is closed — the quote can no longer be changed.");
    }
    const pay = String(trip.payment_status ?? "").toLowerCase();
    if (["confirmed", "paid", "refunded"].includes(pay)) {
      throw new Error("Payment has already been processed — the quote can no longer be changed.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("trips")
      .update({
        cost_total: data.amount_cents / 100,
        estimated_cost_cents: data.amount_cents,
      } as never)
      .eq("id", data.trip_id);
    if (error) throw error;
    return { ok: true, amount_cents: data.amount_cents };
  });


/**
 * List the caller's reservations in a given lifecycle bucket.
 * Uses the `reservation_state` column, which a DB trigger keeps synced from
 * status, payment, and provider assignment.
 *
 * scope:
 *   - "requester" (patient/facility): rows they created
 *   - "provider": rows assigned to them
 *   - "ops": all rows (admin/dispatcher/zone_manager/staff); optional zone_id filter
 */
export const listReservationsByState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      state: "unconfirmed" | "booked" | "past" | "history";
      scope: "requester" | "provider" | "ops";
      zone_id?: string | null;
      limit?: number;
      organized?:boolean;
      canceled?:boolean;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Read directly from `trips` — the single source of truth for created trips.
    // Column aliases bridge to the ride_requests-shaped fields the UI expects.
    const cols =
      "id, ride_request_id, vehicle_id, driver_id, scheduled_start_time, network_provider_workspace_id, network_distribution_id, display_id, status, reservation_state, unconfirmed_expires_at, pickup_address, pickup_address_details, pickup_unit, pickup_access_code, dropoff_unit, dropoff_access_code, pickup_city, pickup_zip, dropoff_address, dropoff_city, dropoff_zip, pickup_date, pickup_time, appointment_time, return_pickup_time, return_dropoff_time, return_date, return_pickup_building, return_pickup_doctor, return_pickup_suite, is_medicaid_patient, round_trip, transport_type, patient_first_name, patient_last_name, patient_phone, patient_email, patient_date_of_birth, service_level, needs_wheelchair, estimated_cost_cents, estimated_duration_seconds, estimated_duration_traffic_seconds, payer, medicaid_number, medicaid_plan, authorization_number, diagnosis_code, special_instructions, mobility_notes, emergency_contact_name, emergency_contact_phone, cancel_reason, payment_status, created_at, priority_offer_accepted_at, referral_status, referral_target_id, referral_sent_at, referral_decided_at, requester_user_id:created_by, assigned_provider_id:assigned_to, assigned_driver_id:driver_id";

    let q = supabase
      .from("trips")
      .select(cols)
      .order("pickup_date", { ascending: data.state === "past" || data.state === "history" ? false : true })
      .order("pickup_time", { ascending: true })
      .limit(Math.min(data.limit ?? 300, 1000));

    const bucket=reservationServerFilter(data.canceled?"canceled":data.state,!!data.organized);
    if(bucket.kind==='canceled')q=q.in('status',bucket.statuses);
    else{
      if(bucket.bookedIncludesAcceptedReferrals)q=q.or('reservation_state.eq.booked,and(reservation_state.eq.unconfirmed,network_distribution_id.not.is.null,network_provider_workspace_id.not.is.null)');
      else q=q.eq('reservation_state',bucket.state);
      if(bucket.excludeStatuses.length)q=q.not('status','in',`(${bucket.excludeStatuses.join(',')})`);
    }
    if (data.scope === "requester") q = q.eq("created_by", userId);
    else if (data.scope === "provider") {
      // Provider sees trips they created, are assigned to, OR have a pending referral for.
      const { data: memberships } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", userId);
      const ids = (memberships ?? []).map(m => m.workspace_id);
      const {data:ownedRequests}=ids.length?await supabase.from("ride_requests").select("id").in("workspace_id",ids).eq("provider_owned_operation",true):{data:[]};
      const owned=(ownedRequests??[]).map(r=>r.id);
      q = q.or(`assigned_to.eq.${userId},created_by.eq.${userId},referral_target_id.eq.${userId}${ids.length ? `,network_provider_workspace_id.in.(${ids.join(",")})` : ""}${owned.length?`,ride_request_id.in.(${owned.join(",")})`:""}`);
    }
    // ops: RLS on trips restricts to staff/admin roles.

    const { data: rows, error } = await q;
    if (error) throw error;
    const {data: memberships} = await supabase.from('workspace_members').select('workspace_id').eq('user_id',userId);
    const ownedIds=(rows??[]).map(r=>r.requester_user_id).filter((id): id is string=>!!id);
    const {data: sources} = ownedIds.length ? await supabase.from('workspace_members').select('user_id,workspace_id').in('user_id',ownedIds) : {data:[]};
    const permissionEntries=await Promise.all((memberships??[]).map(async m=>{const {data:can}=await supabase.rpc('network_workspace_access',{_ws:m.workspace_id,_manage:true});return [m.workspace_id,can===true] as const;}));
    const allowed=new Map(permissionEntries);
    const requestIds=(rows??[]).map(r=>r.ride_request_id).filter((id):id is string=>!!id);
    const {data:requestSources}=requestIds.length?await supabase.from('ride_requests').select('id,workspace_id').in('id',requestIds):{data:[]};
    return (rows??[]).map(r=>{ const origin=(sources??[]).filter(m=>m.user_id===r.requester_user_id);return {...r,source_workspace_id:requestSources?.find(s=>s.id===r.ride_request_id)?.workspace_id??null,can_share_network:!r.network_distribution_id&&!r.network_provider_workspace_id&&origin.length===1&&allowed.get(origin[0].workspace_id)===true}; });
  });

