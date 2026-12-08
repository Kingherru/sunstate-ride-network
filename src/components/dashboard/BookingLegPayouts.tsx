import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { listScheduleLegs, setBookingLegPayout } from "@/lib/schedule-legs.functions";
import { usePortalQuery, usePortalPreview } from "@/components/portal/preview-data";
import { DsButton } from "@/components/ds/controls";
import type { LegRow } from "@/lib/schedule-legs";

const LEG_NAME = (k: string) => k === "outbound" ? "Outbound" : k === "return" ? "Return" : `Leg ${Number(k.slice(5)) + 2}`;

/** Per-leg W-9 / referral driver payout, edited with the booking. Never the customer fare or provider quote. */
export function BookingLegPayouts({ tripId }: { tripId: string }) {
  const preview = usePortalPreview();
  const qc = useQueryClient();
  const list = useServerFn(listScheduleLegs), save = useServerFn(setBookingLegPayout);
  const q = usePortalQuery({ queryKey: ["schedule-legs", "booking", tripId], queryFn: () => list({ data: { tripIds: [tripId] } }), enabled: !preview.active });
  const legs = ((q.data ?? []) as (LegRow & { id: string })[]).slice().sort((a, b) => a.leg_key === "outbound" ? -1 : b.leg_key === "outbound" ? 1 : a.leg_key.localeCompare(b.leg_key));
  const [draft, setDraft] = useState<Record<string, { amount: string; kind: "w9" | "referral" }>>({});
  const [busy, setBusy] = useState(false);
  if (preview.active) return <p className="ds-caption">Preview: per-leg payouts are shown with live bookings only.</p>;
  if (!legs.length) return <p className="ds-caption">Legs appear here once the booking is saved.</p>;
  const val = (l: LegRow & { id: string }) => draft[l.id] ?? { amount: l.payout_cents != null && l.payout_kind !== "w2" ? (l.payout_cents / 100).toFixed(2) : "", kind: l.payout_kind === "referral" ? "referral" as const : "w9" as const };
  async function saveAll() {
    setBusy(true);
    try {
      for (const [id, v] of Object.entries(draft)) {
        if (v.amount && !/^\d+(\.\d{1,2})?$/.test(v.amount)) throw new Error("Enter payouts as dollars and cents.");
        await save({ data: { legId: id, cents: v.amount ? Math.round(Number(v.amount) * 100) : null, kind: v.kind } });
      }
      setDraft({}); toast.success("Leg payouts saved."); qc.invalidateQueries({ queryKey: ["schedule-legs"] });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Payouts not saved."); } finally { setBusy(false); }
  }
  return <div className="space-y-2">
    <p className="ds-caption">For W-9 and referral drivers only. Separate from the customer fare and your quote; W-2 pay comes from Settings.</p>
    <ul className="divide-y divide-ds-border">{legs.map(l => { const v = val(l), done = l.status === "completed"; return <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_6rem_7rem] items-center gap-2 py-2">
      <span className="min-w-0 truncate ds-support">{LEG_NAME(l.leg_key)}{l.start_time ? ` · ${l.start_time.slice(0, 5)}` : ""}{done ? " · completed" : ""}</span>
      <input inputMode="decimal" className="portal-control" aria-label={`${LEG_NAME(l.leg_key)} driver payout in dollars`} placeholder="0.00" disabled={done} value={v.amount} onChange={e => setDraft(p => ({ ...p, [l.id]: { ...v, amount: e.target.value.replace(/[^0-9.]/g, "") } }))} />
      <select className="portal-control" aria-label={`${LEG_NAME(l.leg_key)} payout type`} disabled={done} value={v.kind} onChange={e => setDraft(p => ({ ...p, [l.id]: { ...v, kind: e.target.value as "w9" | "referral" } }))}><option value="w9">W-9</option><option value="referral">Referral</option></select>
    </li>; })}</ul>
    <DsButton type="button" size="sm" variant="secondary" disabled={busy || !Object.keys(draft).length} onClick={saveAll}>{busy ? "Saving…" : "Save leg payouts"}</DsButton>
  </div>;
}
