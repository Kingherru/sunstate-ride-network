import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

/* Driver phone app: the signed-in driver's own settings and completed-leg payouts (read-only). */
export const Route = createFileRoute("/api/public/driver/account")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDriverAccount",
        output: z.object({
          firstName: z.string(), lastName: z.string(), phone: z.string(), email: z.string().nullable(), clock: z.string(),
          home: z.object({ street: z.string(), city: z.string(), state: z.string(), zip: z.string() }),
          payroll: z.boolean(),
          // Completed legs with a payout the provider recorded; never an estimate.
          earnings: z.array(z.object({ id: z.string(), date: z.string(), completedAt: z.string(), cents: z.number() })),
        }),
        handler: async ({ supabase }) => {
          const db = supabase as any;
          const [settings, profiles, earned] = await Promise.all([
            db.rpc("my_driver_settings"),
            db.rpc("my_driver_profiles"),
            db.rpc("my_driver_earnings_detail").order("completed_at", { ascending: false }).order("id").range(0, 199),
          ]);
          for (const r of [settings, profiles, earned]) if (r.error) throw r.error;
          const s = settings.data ?? {};
          return {
            firstName: s.first_name ?? "", lastName: s.last_name ?? "", phone: s.phone ?? "", email: s.email ?? null,
            clock: s.clock === "24" ? "24" : "12",
            home: { street: s.home_address ?? "", city: s.home_city ?? "", state: s.home_state ?? "", zip: s.home_zip ?? "" },
            payroll: ((profiles.data ?? []) as { employment_type: string | null }[]).some((p) => /w-?2/i.test(p.employment_type ?? "")),
            earnings: ((earned.data ?? []) as { id: string; leg_date: string; status: string; completed_at: string | null; payout_cents: number | null }[])
              .filter((e) => e.status === "completed" && e.completed_at && e.payout_cents != null)
              .map((e) => ({ id: e.id, date: e.leg_date, completedAt: e.completed_at!, cents: e.payout_cents! })),
          };
        },
      }),
    ),
  },
});
