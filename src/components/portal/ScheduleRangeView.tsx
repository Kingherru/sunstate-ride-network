import { DsButton } from '@/components/ds/controls';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { getPortalPreferences } from "@/lib/portal-preferences.functions";
import { clockTime } from "@/lib/schedule-planning";
import { StatusPill } from "@/components/ds/status";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { listReservationsForRange, listMyDrivers } from "@/lib/schedule-board.functions";
import { listVehicles } from "@/lib/fleet.functions";
import { listScheduleLegs, listPartnerReferralLegs } from "@/lib/schedule-legs.functions";
import { rangeLegs, legOverlaps, BOOKING_LABEL, type LegRow, type PartnerLegRow, type ScheduleLeg } from "@/lib/schedule-legs";
import { usePortalPreview } from "./preview-data";
import { useRouteContext } from "@tanstack/react-router";
import { useRequestDetails } from "./request-detail-context";
import { usePortalQuery } from "./preview-data";
import { cn } from "@/lib/utils";
import { todayInZone } from "@/lib/driver-portal";
import {scheduleTimeLabel,scheduleInterval,needsTimezoneReview,type RegionalRecord} from "@/lib/regional-projections";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(s + "T00:00:00Z");
const shift = (s: string, days: number) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + days); return iso(d); };
function rangeFor(view: "week" | "month", anchor: string) {
  const d = parse(anchor);
  if (view === "week") { const s = shift(anchor, -d.getUTCDay()); return { start: s, end: shift(s, 6) }; }
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
  // Sunday-through-Saturday grid, matching the Driver schedule.
  const s = shift(iso(first), -first.getUTCDay());
  return { start: s, end: shift(iso(last), 6 - last.getUTCDay()), month: d.getUTCMonth() };
}
type Row = RegionalRecord & { id: string; pickup_date: string; pickup_time: string | null; patient_first_name: string | null; patient_last_name: string | null; pickup_city: string | null; dropoff_city: string | null; driver_id: string | null; vehicle_id: string | null; status: string | null; scheduled_start_time: string | null; assignment_end_time?: string | null };
export type Attention = "no_driver" | "no_vehicle" | "conflict" | "inactive" | "timezone";
const ATTN: Record<Attention, string> = { no_driver: "Unassigned driver", no_vehicle: "Missing vehicle", conflict: "Schedule conflict", inactive: "Inactive resource", timezone:"Timezone review required" };

/** Week and month views over the same authorized trip data as the day board. Read-only; assignment stays on the day board. */
export function ScheduleRangeView({ view }: { view: "week" | "month" }) {
  const [selected, setSelected] = useState<ScheduleLeg | null>(null); const [expanded, setExpanded] = useState<string | null>(null);
  const [anchor, setAnchor] = useState(todayInZone());
  const [driver, setDriver] = useState("all"); const [vehicle, setVehicle] = useState("all");
  const [status, setStatus] = useState("all"); const [attention, setAttention] = useState(false); const [inactive, setInactive] = useState(false); const [q, setQ] = useState("");
  const r = rangeFor(view, anchor);
  const open = useRequestDetails();
  const trips = usePortalQuery({ queryKey: ["range-reservations", r.start, r.end], queryFn: () => listReservationsForRange({ data: { start: r.start, end: r.end } }) });
  const drivers = usePortalQuery({ queryKey: ["my-drivers"], queryFn: () => listMyDrivers() });
  const vehicles = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const preferences=usePortalQuery({queryKey:['portal-preferences'],queryFn:()=>getPortalPreferences()});
  const preview = usePortalPreview(); const { access } = useRouteContext({ strict: false }) as any;
  const workspaceId: string | undefined = preview.active ? "preview-ws" : access?.primary?.id;
  const bookings = ((trips.data ?? []) as Row[]).filter((t: any) => t.trip_kind !== "delivery");
  const tripIds = bookings.map(t => t.id).filter(id => /^[0-9a-f-]{36}$/.test(id));
  const legRows = usePortalQuery({ queryKey: ["schedule-legs", "range", r.start, r.end, tripIds.join(",")], queryFn: () => listScheduleLegs({ data: { tripIds } }) });
  const partnerRows = usePortalQuery({ queryKey: ["schedule-legs", "partner-range", r.start, r.end, workspaceId], queryFn: () => listPartnerReferralLegs({ data: { workspaceId: workspaceId!, from: r.start, to: r.end } }), enabled: !!workspaceId });
  // Same individual-leg model as the day board: each leg carries its own date, times, driver, vehicle and status.
  const rows = useMemo(() => rangeLegs(bookings, (legRows.data ?? []) as LegRow[], (partnerRows.data ?? []) as PartnerLegRow[], r.start, r.end), [bookings, legRows.data, partnerRows.data, r.start, r.end, preview.active]);
  const byTrip = new Map(bookings.map(t => [t.id, t]));
  const legStatus = (l: ScheduleLeg) => l.status ?? byTrip.get(l.tripId)?.status ?? null;
  const conflicts = useMemo(() => legOverlaps(rows), [rows]);
  const driverMap = new Map(((drivers.data ?? []) as { id: string; first_name: string; last_name: string; status?: string | null }[]).map((d) => [d.id, d]));
  const vehicleMap = new Map(((vehicles.data ?? []) as { id: string; name: string; status?: string | null }[]).map((v) => [v.id, v]));
  const issues = (t: ScheduleLeg): Attention[] => {
    const out: Attention[] = [];
    { const b = byTrip.get(t.tripId); if (b && needsTimezoneReview(b)) out.push("timezone"); }
    if (!t.driverId) out.push("no_driver");
    if (!t.vehicleId) out.push("no_vehicle");
    if (conflicts.has(t.id)) out.push("conflict");
    const d = t.driverId ? driverMap.get(t.driverId) : null; const v = t.vehicleId ? vehicleMap.get(t.vehicleId) : null;
    if ((d && d.status && d.status !== "active") || (v && v.status && v.status !== "active")) out.push("inactive");
    return out;
  };
  const needle = q.trim().toLowerCase();
  const shown = rows.filter((t) => {
    if (driver === "unassigned" ? !!t.driverId : driver !== "all" && t.driverId !== driver) return false;
    if (vehicle === "unassigned" ? !!t.vehicleId : vehicle !== "all" && t.vehicleId !== vehicle) return false;
    if (status !== "all" && legStatus(t) !== status) return false;
    if (attention && issues(t).length === 0) return false;
    if (needle && ![t.patient, t.from.city, t.to.city].join(" ").toLowerCase().includes(needle)) return false;
    return true;
  });
  const days: string[] = []; for (let d = r.start; d <= r.end; d = shift(d, 1)) days.push(d);
  const statuses = Array.from(new Set(rows.map(legStatus).filter(Boolean))) as string[];
  const label = view === "week" ? `${parse(r.start).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })} – ${parse(r.end).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : parse(anchor).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
  const step = (n: number) => { if (view === "week") setAnchor(shift(anchor, 7 * n)); else { const d = parse(anchor); setAnchor(iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)))); } };
  const attnCount = rows.filter((t) => issues(t).length > 0).length;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label="Previous" onClick={() => step(-1)} className="ds-glass-btn min-h-[46px] px-3"><ChevronLeft className="size-4" /></button>
      <button type="button" onClick={() => setAnchor(todayInZone())} className="ds-glass-btn min-h-[46px] text-xs">Today</button>
      <button type="button" aria-label="Next" onClick={() => step(1)} className="ds-glass-btn min-h-[46px] px-3"><ChevronRight className="size-4" /></button>
      <input type="date" aria-label="Go to date" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} className="portal-control" />
      <p className="ds-label text-ds-primary">{label}</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto]">
      <label className="relative block"><span className="sr-only">Search trips</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ds-text-2" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search passenger or city" className="portal-control w-full !pl-9" /></label>
      <select aria-label="Filter by driver" value={driver} onChange={(e) => setDriver(e.target.value)} className="portal-control"><option value="all">All drivers</option><option value="unassigned">No driver</option>{[...driverMap.values()].filter((d) => inactive || !d.status || d.status === "active" || rows.some((t) => t.driverId === d.id)).map((d) => <option key={d.id} value={d.id}>{d.first_name} {d.last_name}{d.status && d.status !== "active" ? " (inactive)" : ""}</option>)}</select>
      <select aria-label="Filter by vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="portal-control"><option value="all">All vehicles</option><option value="unassigned">No vehicle</option>{[...vehicleMap.values()].filter((v) => inactive || !v.status || v.status === "active" || rows.some((t) => t.vehicleId === v.id)).map((v) => <option key={v.id} value={v.id}>{v.name}{v.status && v.status !== "active" ? " (inactive)" : ""}</option>)}</select>
      <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="portal-control"><option value="all">All statuses</option>{statuses.map((s) => <option key={s} value={s}>{s}</option>)}</select>
      <select aria-label="Active or inactive resources" value={inactive ? "include" : "active"} onChange={(e) => setInactive(e.target.value === "include")} className="portal-control"><option value="active">Active only</option><option value="include">Include inactive</option></select>
      <label className="portal-control cursor-pointer whitespace-nowrap"><input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} />Needs attention ({attnCount})</label>
    </div>
    {trips.isError && <p role="alert" className="ds-support text-ds-error">Schedule could not be loaded.</p>}
    <div className={cn("sched-range-grid grid gap-2", view === "week" ? "grid-cols-1 md:grid-cols-7" : "grid-cols-2 sm:grid-cols-4 md:grid-cols-7")}>
      {days.map((d, dayIndex) => {
        const col = dayIndex % 7, row = Math.floor(dayIndex / 7), rowCount = Math.ceil(days.length / 7);
        const list = shown.filter((t) => t.date === d);
        const outside = view === "month" && parse(d).getUTCMonth() !== r.month;
        return <section key={d} aria-label={d} className={cn("min-h-28 min-w-0 rounded-ds border border-ds-sky-border p-2", outside ? "bg-ds-bg opacity-60" : "bg-ds-sky")}>
          <h3 className="ds-caption font-semibold uppercase text-ds-primary">{parse(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", timeZone: "UTC" })}</h3>
          <ul className="mt-1 space-y-1">{list.slice(0, view === "month" && expanded !== d ? 4 : 50).map((t) => {
            const iss = issues(t);
            return <li key={t.id} className="sched-tip-host"><button type="button" aria-describedby={`leg-tip-${t.id}`} onClick={() => setSelected(t)} aria-label={`${t.patient || "Leg"} · ${BOOKING_LABEL[t.type]}${t.count > 1 ? ` leg ${t.index + 1} of ${t.count}` : ""}`}
              className={cn("w-full rounded-ds-sm border bg-ds-surface px-2 py-1 text-left text-xs", iss.length ? "border-ds-error/60" : "border-ds-border")}
              title={iss.map((i) => ATTN[i]).join(", ") || undefined}>
              <span className="font-semibold">{t.start ? clockTime(t.start,preferences.data?.schedule_clock??'12') : "Time review"}</span>{" "}
              <span className="break-words">{t.from.city || "Not provided"} → {t.to.city || "Not provided"}</span>{t.count > 1 && <span className="block ds-caption">Leg {t.index + 1}/{t.count}{t.referral ? " · Referral" : ""} · {driverMap.get(t.driverId ?? "") ? `${driverMap.get(t.driverId!)!.first_name}` : t.driverId ? "Assigned" : "No driver"}</span>}
              {iss.length > 0 && <StatusPill className="mt-1 whitespace-normal" tone="red" status={iss.map((i) => ATTN[i]).join(" · ")} />}
            </button>
            {/* Opaque light panel with dark text, kept inside the calendar: opens toward the centre from edge columns and upward from the last rows. */}
            <div role="tooltip" id={`leg-tip-${t.id}`} className="sched-tip" data-align={col >= 4 ? "end" : "start"} data-side={row >= rowCount - 2 && rowCount > 2 ? "top" : "bottom"}>
              <p className="font-semibold">{t.patient || "Passenger"} · {BOOKING_LABEL[t.type]}{t.count > 1 ? ` · Leg ${t.index + 1} of ${t.count}` : ""}</p>
              <p>{t.start ? clockTime(t.start,preferences.data?.schedule_clock??'12') : "Time review"}{t.end ? ` – ${clockTime(t.end,preferences.data?.schedule_clock??'12')}` : ""}</p>
              <p>From: {t.from.address || t.from.city || "Not on file"}</p><p>To: {t.to.address || t.to.city || "Not on file"}</p>
              <p>Driver: {driverMap.get(t.driverId ?? "")?.first_name || (t.driverId ? "Assigned" : "No driver")} · Vehicle: {vehicleMap.get(t.vehicleId ?? "")?.name || (t.vehicleId ? "Assigned" : "No vehicle")}</p>
              <p>Status: {legStatus(t) || "Not on file"}{t.referral ? " · Referral" : ""}</p><p className="sched-tip-hint">Select the leg to open its details.</p>
            </div></li>;
          })}{view === "month" && list.length > 4 && <li><button type="button" className="sched-more" aria-expanded={expanded === d} onClick={() => setExpanded(expanded === d ? null : d)}>{expanded === d ? "Show fewer" : `+${list.length - 4} more`}</button></li>}</ul>
        </section>;
      })}
    </div>
    {selected && <Dialog open onOpenChange={v => { if (!v) setSelected(null); }}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{selected.patient || "Passenger"} · {BOOKING_LABEL[selected.type]}</DialogTitle><DialogDescription>Leg {selected.index + 1} · {selected.date} · {selected.start}–{selected.end}</DialogDescription></DialogHeader><dl className="sched-dl"><dt>Pickup</dt><dd>{selected.from.address || selected.from.city || "Not on file"}</dd><dt>Drop-off</dt><dd>{selected.to.address || selected.to.city || "Not on file"}</dd><dt>Driver</dt><dd>{driverMap.get(selected.driverId ?? "")?.first_name || (selected.driverId ? "Assigned" : "Unscheduled")}</dd><dt>Vehicle</dt><dd>{vehicleMap.get(selected.vehicleId ?? "")?.name || (selected.vehicleId ? "Assigned" : "Not on file")}</dd><dt>Status</dt><dd>{legStatus(selected) || "Not on file"}</dd></dl>{byTrip.has(selected.tripId) && <DsButton variant="ghost" onClick={() => { setSelected(null); open({kind:"trip",id:selected.tripId}); }}>Open booking</DsButton>}</DialogContent></Dialog>}
    <p className="ds-caption">Assign drivers and times from the Day view. Overlapping assignments are flagged, never overwritten.</p>
  </div>;
}
