import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { calendarRange, todayInZone, withLegEndpoints, withLegWaits, type DriverLeg } from "@/lib/driver-portal";

/* Driver phone app: the signed-in driver's own assigned legs for the current Sunday–Saturday week.
   Every row comes from the driver-scoped database functions, so only legs assigned to this driver are returned.
   The provider name, trip source and payout are deliberately left out of the answer. */
const Stop = z.object({
  street: z.string().nullable(), unit: z.string().nullable(), city: z.string().nullable(),
  state: z.string().nullable(), zip: z.string().nullable(), accessCode: z.string().nullable(),
});
const Leg = z.object({
  id: z.string(), tripId: z.string(), legKey: z.string(), date: z.string(),
  start: z.string().nullable(), end: z.string().nullable(), status: z.string(),
  completedAt: z.string().nullable(), rider: z.string().nullable(),
  pickup: Stop, dropoff: Stop,
  offerId: z.string().nullable(), responseRequired: z.boolean(), responseStatus: z.string().nullable(),
  waitMinutes: z.number().nullable(),
});
const stop = (parts: DriverLeg["from_parts"], address: string | null, city: string | null) => ({
  street: parts?.street ?? address ?? null, unit: parts?.unit ?? null, city: parts?.city ?? city ?? null,
  state: parts?.state ?? null, zip: parts?.zip ?? null, accessCode: parts?.accessCode ?? null,
});

export const Route = createFileRoute("/api/public/driver/schedule")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listDriverSchedule",
        output: z.object({ today: z.string(), weekStart: z.string(), weekEnd: z.string(), clock: z.string(), payroll: z.boolean(), legs: z.array(Leg) }),
        handler: async ({ supabase }) => {
          const db = supabase as any;
          const today = todayInZone();
          const { from, to } = calendarRange(today, "week");
          const [legs, waits, ends, settings, profiles] = await Promise.all([
            db.rpc("my_driver_schedule_responses", { _from: from, _to: to }).order("leg_date").order("id").range(0, 499),
            db.rpc("my_driver_leg_wait_requests", { _from: from, _to: to }),
            db.rpc("my_driver_leg_endpoints", { _from: from, _to: to }),
            db.rpc("my_driver_settings"),
            db.rpc("my_driver_profiles"),
          ]);
          for (const r of [legs, waits, ends, settings, profiles]) if (r.error) throw r.error;
          const rows = withLegEndpoints(withLegWaits((legs.data ?? []) as DriverLeg[], waits.data ?? []), ends.data ?? []);
          return {
            today, weekStart: from, weekEnd: to,
            clock: settings.data?.clock === "24" ? "24" : "12",
            payroll: ((profiles.data ?? []) as { employment_type: string | null }[]).some((p) => /w-?2/i.test(p.employment_type ?? "")),
            legs: rows.map((l) => ({
              id: l.id, tripId: l.trip_id, legKey: l.leg_key, date: l.leg_date, start: l.start_time, end: l.end_time,
              status: l.status, completedAt: l.completed_at, rider: l.patient ?? null,
              pickup: stop(l.from_parts, l.from_address, l.from_city), dropoff: stop(l.to_parts, l.to_address, l.to_city),
              offerId: l.offer_id ?? null, responseRequired: !!l.response_required, responseStatus: l.response_status ?? null,
              waitMinutes: l.requested_wait_minutes ?? null,
            })),
          };
        },
      }),
      apiPost({
        name: "respondToDriverLeg",
        input: z.object({ offerId: z.uuid(), accept: z.boolean() }),
        output: z.object({ ok: z.boolean(), status: z.string() }),
        handler: async ({ input, supabase }) => {
          // The database function locks the offer and rechecks that it belongs to this driver's current placement.
          const { data, error } = await (supabase as any).rpc("respond_to_driver_leg", { _offer: input.offerId, _accept: input.accept });
          if (error) throw error;
          return { ok: !!data?.ok, status: String(data?.status ?? "") };
        },
      }),
    ),
  },
});
