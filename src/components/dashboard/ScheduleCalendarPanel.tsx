import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, List, AlertTriangle } from "lucide-react";
import { addMonths, onShift } from "@/lib/schedule-eligibility";
import { listVehicles } from "@/lib/fleet.functions";
import { updateTripStatus } from "@/lib/trips.functions";
import { getDayRoster, setDayRoster } from "@/lib/schedule-roster.functions";
import { getPortalPreferences } from "@/lib/portal-preferences.functions";
import { clockTime, driverDayReason } from "@/lib/schedule-planning";
import { listMyDrivers, listReservationsForDay } from "@/lib/schedule-board.functions";
import { assignScheduleLeg, listPatientDriverPreferences, listScheduleLegs, listSharedPartnerDrivers } from "@/lib/schedule-legs.functions";
import { BOOKING_LABEL, DRIVER_KIND_LABEL, dayLegs, driverKind, legOverlaps, movedLeg, toMin, type LegRow, type ScheduleLeg } from "@/lib/schedule-legs";
import { useRequestDetails } from "@/components/portal/request-detail-context";
import { usePortalPreview, usePortalQuery } from "@/components/portal/preview-data";
import { DsButton } from "@/components/ds/controls";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export const RESV_DND_MIME = "application/x-reservation-id";
const LEG_MIME = "application/x-mfn-leg", DRIVER_MIME = "application/x-mfn-day-driver", COLUMN_MIME = "application/x-mfn-column";
const HOUR_PX = 56, PX = HOUR_PX / 60;

const todayISO = () => new Date().toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const fmtDate = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
type BoardDriver = { id: string; name: string; city: string | null; kind: "provider" | "contractor" | "referral"; vehicle: string | null; reason: string | null; raw: any };

export function ScheduleCalendarPanel() {
  const qc = useQueryClient();
  const preview = usePortalPreview();
  const { access } = useRouteContext({ strict: false }) as any;
  const workspaceId: string | undefined = preview.active ? "preview-ws" : access?.primary?.id;
  const [date, setDate] = useState(todayISO());
  const [order, setOrder] = useState<Record<string, string[]>>({});
  const [demoLegs, setDemoLegs] = useState<Record<string, LegRow>>({});
  const [openLeg, setOpenLeg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const grab = useRef(0);

  const prefs = usePortalQuery({ queryKey: ["portal-preferences"], queryFn: () => getPortalPreferences() });
  const clock = (prefs.data as any)?.schedule_clock ?? "12";
  const time = (v: string | null | undefined) => (v ? clockTime(v, clock) : "Time review");
  const driversFn = useServerFn(listMyDrivers), resvFn = useServerFn(listReservationsForDay), legsFn = useServerFn(listScheduleLegs), partnerFn = useServerFn(listSharedPartnerDrivers), prefFn = useServerFn(listPatientDriverPreferences);
  const assignFn = useServerFn(assignScheduleLeg), rosterGet = useServerFn(getDayRoster), rosterSave = useServerFn(setDayRoster), cancelFn = useServerFn(updateTripStatus);
  const driversQ = usePortalQuery({ queryKey: ["my-drivers"], queryFn: () => driversFn() });
  const vehiclesQ = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const tripsQ = usePortalQuery({ queryKey: ["day-reservations", date], queryFn: () => resvFn({ data: { date } }) });
  const trips = ((tripsQ.data ?? []) as any[]).filter(t => t.trip_kind !== "delivery");
  const tripIds = trips.map(t => t.id).filter((id: string) => /^[0-9a-f-]{36}$/.test(id));
  const legsQ = usePortalQuery({ queryKey: ["schedule-legs", date, tripIds.join(",")], queryFn: () => legsFn({ data: { tripIds } }) });
  const rosterQ = usePortalQuery({ queryKey: ["schedule-day-roster", date, workspaceId], queryFn: () => rosterGet({ data: { workspaceId: workspaceId!, date } }), enabled: !!workspaceId });
  const partnersQ = usePortalQuery({ queryKey: ["shared-partner-drivers", date, workspaceId], queryFn: () => partnerFn({ data: { workspaceId: workspaceId!, date } }), enabled: !!workspaceId });
  const patientIds = [...new Set(trips.map(t => t.saved_patient_id).filter(Boolean))] as string[];
  const prefQ = usePortalQuery({ queryKey: ["patient-driver-prefs", patientIds.join(",")], queryFn: () => prefFn({ data: { patientIds: patientIds.filter(id => /^[0-9a-f-]{36}$/.test(id)) } }) });

  const rows = useMemo(() => [...((legsQ.data ?? []) as LegRow[]).filter(r => !demoLegs[`${r.trip_id}:${r.leg_key}`]), ...Object.values(demoLegs)], [legsQ.data, demoLegs]);
  const legs = useMemo(() => dayLegs(trips, rows, date), [trips, rows, date]);
  const overlaps = useMemo(() => legOverlaps(legs), [legs]);
  const vehicles = (vehiclesQ.data ?? []) as any[];
  const vehicleLabel = (id: string | null | undefined) => { const v = vehicles.find(x => x.id === id); return v ? `${v.name ?? "Vehicle"} · ${String(v.vehicle_type ?? v.type ?? "type not recorded").replace(/_/g, " ")}` : null; };

  const own: BoardDriver[] = ((driversQ.data ?? []) as any[]).filter(d => d.status === "active" || legs.some(l => l.driverId === d.id)).map(d => ({ id: d.id, name: `${d.first_name ?? ""} ${d.last_name ?? ""}`.trim(), city: d.city ?? null, kind: driverKind(d), vehicle: vehicleLabel(d.primary_vehicle_id), reason: driverDayReason(d, date), raw: d }));
  const partners: BoardDriver[] = ((partnersQ.data ?? []) as any[]).map(p => ({ id: p.driver_id, name: p.display_name, city: p.city, kind: "referral", vehicle: null, reason: null, raw: p }));
  // Preview-only synthetic columns (?demoColumns=N) for wide-board checks; never in live mode.
  const demoCols = preview.active && typeof window !== "undefined" ? Math.min(150, Number(new URLSearchParams(window.location.search).get("demoColumns") ?? 0) || 0) : 0;
  const synthetic: BoardDriver[] = Array.from({ length: demoCols }, (_, i) => ({ id: `preview-col-${i}`, name: `Demo Driver ${i + 1}`, city: "Orlando", kind: i % 3 === 1 ? "contractor" : "provider", vehicle: null, reason: null, raw: { status: "active", availability: { mode: "flexible" } } }));
  const all = [...own, ...partners, ...synthetic];
  const persisted = ((rosterQ.data ?? []) as { driver_id: string }[]).map(r => r.driver_id);
  const local = order[date] ?? [];
  const boardIds = [...new Set([...synthetic.map(d => d.id), ...local, ...persisted, ...legs.map(l => l.driverId).filter(Boolean) as string[]])].filter(id => all.some(d => d.id === id));
  const board = boardIds.map(id => all.find(d => d.id === id)!);
  const pool = all.filter(d => !boardIds.includes(d.id));
  const unscheduled = legs.filter(l => !l.driverId || !boardIds.includes(l.driverId));
  const startH = Math.min(6, ...legs.map(l => Math.floor((toMin(l.start) ?? 600) / 60)));
  const endH = Math.max(20, ...legs.map(l => Math.ceil((toMin(l.end) ?? 0) / 60)));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);

  const refresh = () => ["schedule-legs", "day-reservations", "schedule-day-roster", "provider-trips", "month-reservations", "schedule-notice-history"].forEach(k => qc.invalidateQueries({ queryKey: [k] }));

  async function addToBoard(id: string, at?: number) {
    const d = all.find(x => x.id === id); if (!d) return;
    if (d.reason) { toast.error(`${d.name}: ${d.reason}. Not placed.`); return; }
    setOrder(p => { const cur = [...new Set([...(p[date] ?? []), ...boardIds])].filter(x => x !== id); cur.splice(at ?? cur.length, 0, id); return { ...p, [date]: cur }; });
    if (!preview.active && workspaceId && d.kind !== "referral") { try { await rosterSave({ data: { workspaceId, date, driverId: id, scheduled: true } }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Driver could not be added."); } }
  }
  async function removeFromBoard(id: string) {
    if (legs.some(l => l.driverId === id)) { toast.error("Return this driver’s legs to Unscheduled first."); return; }
    setOrder(p => ({ ...p, [date]: (p[date] ?? boardIds).filter(x => x !== id) }));
    const d = all.find(x => x.id === id);
    if (!preview.active && workspaceId && d?.kind !== "referral" && persisted.includes(id)) { try { await rosterSave({ data: { workspaceId, date, driverId: id, scheduled: false } }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Driver could not be removed."); } }
  }
  function swap(from: string, to: string) { setOrder(p => { const cur = [...boardIds]; const a = cur.indexOf(from), b = cur.indexOf(to); if (a < 0 || b < 0) return p; [cur[a], cur[b]] = [cur[b]!, cur[a]!]; return { ...p, [date]: cur }; }); }

  /** Shared by mouse/touch drops and the details controls. Overlaps save with a warning; off duty, time off and vehicle rules block. */
  async function placeLeg(legId: string, driverId: string | null, start?: string) {
    const leg = legs.find(l => l.id === legId); if (!leg || busy) return;
    const next = start ? movedLeg(leg, start) : { start: leg.start, end: leg.end };
    const d = driverId ? all.find(x => x.id === driverId) : null;
    if (driverId) {
      if (!d) return;
      if (d.reason) { toast.error(`${d.name}: ${d.reason}. Previous placement unchanged.`); return; }
      if (!next.start || !next.end) { toast.error("Review this leg’s times before scheduling."); return; }
      if (d.kind !== "referral" && !onShift(d.raw, new Date(date + "T12:00:00").getDay(), [toMin(next.start)!, toMin(next.end)!])) { toast.error(`${d.name} is off duty at ${time(next.start)}. Previous placement unchanged.`); return; }
      if (d.kind === "referral" && !preview.active) { toast.error("Shared partner drivers are visible for availability only. Send this booking through Network referrals to use them."); return; }
    }
    const vehicleId = driverId ? (leg.vehicleId ?? d?.raw?.primary_vehicle_id ?? null) : null;
    const row: LegRow = { trip_id: leg.tripId, leg_key: leg.key, leg_date: leg.date, driver_id: driverId, vehicle_id: vehicleId, start_time: next.start, end_time: next.end };
    const pref = driverId ? preferred(leg) : null;
    if (pref && pref.id !== driverId) toast.info(`Patient preference (advisory): ${pref.name}. Placement still saved.`);
    const warn = (n: number) => n && toast.warning(`Saved with ${n} overlapping leg${n > 1 ? "s" : ""} for ${d?.name} around ${time(next.start)}.`);
    if (preview.active) {
      const sim = { ...demoLegs, [leg.id]: row };
      setDemoLegs(sim);
      const after = legOverlaps(dayLegs(trips, [...rows.filter(r => `${r.trip_id}:${r.leg_key}` !== leg.id), row], date)).get(leg.id)?.length ?? 0;
      toast.info("Preview schedule updated — nothing saved or sent."); warn(after); return;
    }
    setBusy(true);
    try { const res = await assignFn({ data: { tripId: leg.tripId, leg: leg.key, date: leg.date, driverId, vehicleId, start: next.start, end: next.end } }); toast.success(driverId ? "Leg scheduled" : "Leg returned to Unscheduled"); warn(res.overlaps.length); refresh(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Leg not saved. Previous placement unchanged."); }
    finally { setBusy(false); }
  }

  function dropOnColumn(e: React.DragEvent, driverId: string) {
    e.preventDefault();
    const t = e.dataTransfer;
    if (t.types.includes(DRIVER_MIME)) { const id = t.getData(DRIVER_MIME); if (id) void addToBoard(id, boardIds.indexOf(driverId) + 1); return; }
    const legId = t.getData(LEG_MIME) || (t.getData(RESV_DND_MIME) ? `${t.getData(RESV_DND_MIME)}:outbound` : "");
    if (!legId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mins = startH * 60 + Math.max(0, Math.round((e.clientY - rect.top - grab.current) / PX / 15) * 15);
    void placeLeg(legId, driverId, `${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`);
  }
  function slide(dir: number) { const el = viewport.current; if (!el) return; const col = el.querySelector<HTMLElement>("[data-driver-column]")?.offsetWidth ?? 150; el.scrollBy({ left: dir * col, behavior: "smooth" }); }
  const pan = useRef<{ x: number; left: number } | null>(null);

  const current = legs.find(l => l.id === openLeg) ?? null;
  const preferred = (l: ScheduleLeg) => { const t = trips.find(x => x.id === l.tripId); const id = t?.saved_patient_id ? (prefQ.data as any)?.[t.saved_patient_id] : null; return id ? all.find(d => d.id === id) ?? null : null; };

  return (
    <div className="space-y-4">
      <div className="sched-top">
        <section className="sched-panel" aria-label="Schedule date">
          <div className="flex items-center justify-center gap-1">
            <DsButton type="button" variant="ghost" className="schedule-nav-btn" onClick={() => setDate(addMonths(date, -1))} aria-label="Previous month"><ChevronsLeft className="size-5" /></DsButton>
            <DsButton type="button" variant="ghost" className="schedule-nav-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft className="size-5" /></DsButton>
            <div className="min-w-0 flex-1 text-center"><p className="ds-subheading text-ds-primary" aria-live="polite">{fmtDate(date)}</p>{date !== todayISO() && <button type="button" className="ds-caption font-bold text-ds-link underline-offset-2 hover:underline" onClick={() => setDate(todayISO())}>Today</button>}</div>
            <DsButton type="button" variant="ghost" className="schedule-nav-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight className="size-5" /></DsButton>
            <DsButton type="button" variant="ghost" className="schedule-nav-btn" onClick={() => setDate(addMonths(date, 1))} aria-label="Next month"><ChevronsRight className="size-5" /></DsButton>
          </div>
        </section>
        <section className="sched-panel" aria-label="Available drivers" onDragOver={e => { if (e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(COLUMN_MIME); if (id) { e.preventDefault(); void removeFromBoard(id); } }}>
          <h3 className="ds-label text-ds-primary">Available drivers ({pool.filter(d => !d.reason).length})</h3>
          <ul className="sched-pool">
            {pool.map(d => <li key={d.id} draggable={!d.reason} tabIndex={0} data-pool-driver={d.id} data-kind={d.kind} aria-disabled={!!d.reason} aria-label={`${d.name}, ${DRIVER_KIND_LABEL[d.kind]}, ${d.reason ?? "available"}. Press Enter to add to the board.`}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void addToBoard(d.id); } }} onDoubleClick={() => void addToBoard(d.id)}
              onDragStart={e => { e.dataTransfer.setData(DRIVER_MIME, d.id); e.dataTransfer.effectAllowed = "move"; }} className="sched-pool-card">
              <span className={`sched-dot ${d.reason ? "is-off" : "is-on"}`} aria-hidden="true" /><span className="grid min-w-0"><span className="block truncate font-semibold">{d.name}</span><span className="block truncate ds-caption">{d.reason ?? d.city ?? "City not on file"}</span></span>
            </li>)}
            {!pool.length && <li className="ds-caption">Every available driver is on the board.</li>}
          </ul>
        </section>
      </div>

      <div className="sched-board">
        <aside className="sched-unscheduled" aria-label={`Unscheduled legs (${unscheduled.length})`} onDragOver={e => { if (e.dataTransfer.types.includes(LEG_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(LEG_MIME); if (id) { e.preventDefault(); void placeLeg(id, null); } }}>
          <h3 className="sched-unscheduled-head">Unscheduled ({unscheduled.length})</h3>
          <ul>{unscheduled.map(l => <li key={l.id}><LegCard leg={l} time={time} onOpen={() => setOpenLeg(l.id)} wide onGrab={y => (grab.current = y)} /></li>)}
            {!unscheduled.length && <li className="ds-caption p-2">No legs waiting.</li>}</ul>
        </aside>
        <div className="sched-grid-wrap">
          <button type="button" className="sched-edge is-left" onClick={() => slide(-1)} aria-label="Show previous driver"><ChevronLeft className="size-5" /></button>
          <button type="button" className="sched-edge is-right" onClick={() => slide(1)} aria-label="Show next driver"><ChevronRight className="size-5" /></button>
          <div ref={viewport} className="sched-viewport" role="region" aria-label="Driver schedule" tabIndex={0}
            onPointerDown={e => { if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest("[draggable=true],button")) return; pan.current = { x: e.clientX, left: e.currentTarget.scrollLeft }; }}
            onPointerMove={e => { if (pan.current) e.currentTarget.scrollLeft = pan.current.left - (e.clientX - pan.current.x); }}
            onPointerUp={() => (pan.current = null)} onPointerLeave={() => (pan.current = null)}>
            <div className="sched-grid" style={{ gridTemplateColumns: `var(--sched-time) repeat(${board.length + 1}, var(--sched-col))` }}>
              <div className="sched-corner" />
              {board.map(d => <DriverHeader key={d.id} d={d} legCount={legs.filter(l => l.driverId === d.id).length} onSwap={swap} onRemove={() => removeFromBoard(d.id)} />)}
              <div className="sched-head is-empty" data-kind="empty" onDragOver={e => { if (e.dataTransfer.types.includes(DRIVER_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(DRIVER_MIME); if (id) { e.preventDefault(); void addToBoard(id); } }}><span className="ds-caption">Drag a driver here</span></div>
              <div className="sched-times" style={{ height: hours.length * HOUR_PX }}>{hours.map(h => <span key={h} style={{ height: HOUR_PX }}>{time(`${String(h).padStart(2, "0")}:00`)}</span>)}</div>
              {board.map(d => <div key={d.id} data-driver-column={d.id} className="sched-col" style={{ height: hours.length * HOUR_PX }} onDragOver={e => { if (!e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => dropOnColumn(e, d.id)}>
                {hours.map((h, i) => <span key={h} className="sched-hline" style={{ top: i * HOUR_PX }} aria-hidden="true" />)}
                {legs.filter(l => l.driverId === d.id && toMin(l.start) !== null).map(l => { const s = toMin(l.start)!, en = Math.max(toMin(l.end) ?? s + 60, s + 20); return <div key={l.id} className="sched-block-pos" style={{ top: (s - startH * 60) * PX, height: (en - s) * PX }}><LegCard leg={l} time={time} onOpen={() => setOpenLeg(l.id)} overlap={overlaps.get(l.id)} onGrab={y => (grab.current = y)} /></div>; })}
              </div>)}
              <div className="sched-col is-empty" style={{ height: hours.length * HOUR_PX }} onDragOver={e => { if (e.dataTransfer.types.includes(DRIVER_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(DRIVER_MIME); if (id) { e.preventDefault(); void addToBoard(id); } }} />
            </div>
          </div>
        </div>
      </div>
      {(tripsQ.isError || legsQ.isError) && <p role="alert" className="ds-support text-ds-error">Schedule could not load. Existing assignments are unchanged.</p>}

      <LegDetails leg={current} trips={trips} legs={legs} board={board} pool={pool} overlap={current ? overlaps.get(current.id) : undefined} preferred={current ? preferred(current) : null} time={time} busy={busy} preview={preview.active}
        onClose={() => setOpenLeg(null)} onPlace={(d, s) => { if (current) void placeLeg(current.id, d, s).then(() => setOpenLeg(null)); }}
        onCancelBooking={async () => { if (!current) return; if (preview.active) { toast.info("Preview only — no booking was canceled."); setOpenLeg(null); return; } try { await cancelFn({ data: { trip_id: current.tripId, status: "canceled", reason: "Canceled from Schedule" } }); toast.success("Booking canceled"); refresh(); setOpenLeg(null); } catch (e) { toast.error(e instanceof Error ? e.message : "You do not have permission to cancel this booking."); } }} />
    </div>
  );
}

function DriverHeader({ d, legCount, onSwap, onRemove }: { d: BoardDriver; legCount: number; onSwap: (a: string, b: string) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="sched-head" data-kind={d.kind} draggable onDragStart={e => { e.dataTransfer.setData(COLUMN_MIME, d.id); e.dataTransfer.effectAllowed = "move"; }}
    onDragOver={e => { if (e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(COLUMN_MIME); if (id && id !== d.id) { e.preventDefault(); onSwap(id, d.id); } }}>
    <div className="flex min-w-0 items-center gap-1"><span className="truncate font-semibold">{d.name}</span>
      <span className="sched-info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
        <button type="button" aria-label={`Vehicle and classification for ${d.name}`} aria-expanded={open} onClick={() => setOpen(true)} onKeyDown={e => { if (e.key === "Escape") setOpen(false); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}><List className="size-3.5" /></button>
        {open && <span role="tooltip" className="sched-tip"><strong>{DRIVER_KIND_LABEL[d.kind]}</strong><br />{d.kind === "referral" ? "Vehicle details are not shared by the partner" : d.vehicle ? `Vehicle: ${d.vehicle}` : "No vehicle assigned"}{legCount === 0 && <><br /><button type="button" className="underline" onMouseDown={e => e.preventDefault()} onClick={onRemove}>Remove from board</button></>}</span>}
      </span></div>
    <span className="block truncate ds-caption">{d.city ?? "City not on file"}</span>
  </div>;
}

function LegCard({ leg, time, onOpen, overlap, wide, onGrab }: { leg: ScheduleLeg; time: (v: string | null) => string; onOpen: () => void; overlap?: ScheduleLeg[]; wide?: boolean; onGrab: (y: number) => void }) {
  return <div role="button" tabIndex={0} draggable data-leg={leg.id} data-booking-type={leg.type} className={`sched-leg ${wide ? "is-wide" : ""}`}
    aria-label={`${BOOKING_LABEL[leg.type]} leg ${leg.index + 1} of ${leg.count}, ${leg.patient}, ${time(leg.start)}${overlap ? ", overlaps another leg" : ""}. Open details.`}
    onClick={onOpen} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
    onDragStart={e => { e.dataTransfer.setData(LEG_MIME, leg.id); e.dataTransfer.effectAllowed = "move"; onGrab(wide ? 0 : e.nativeEvent.offsetY); }}>
    <span className="sched-leg-type">{BOOKING_LABEL[leg.type]}{leg.count > 1 ? ` · Leg ${leg.index + 1}/${leg.count}` : ""}{leg.referral ? " · Referral" : ""}</span>
    <span className="font-semibold">{time(leg.start)}–{time(leg.end)} · {leg.patient}</span>
    {wide ? <><span className="sched-leg-addr">{leg.from.address}, {leg.from.city}</span><span className="sched-leg-addr">→ {leg.to.address}, {leg.to.city}</span></> : <span className="truncate">{leg.from.city} → {leg.to.city}</span>}
    {overlap && <span className="sched-overlap"><AlertTriangle className="size-3" aria-hidden="true" />Overlaps {overlap.map(o => `${time(o.start)}–${time(o.end)}`).join(", ")}</span>}
  </div>;
}

function LegDetails({ leg, trips, legs, board, pool, overlap, preferred, time, busy, preview, onClose, onPlace, onCancelBooking }: { leg: ScheduleLeg | null; trips: any[]; legs: ScheduleLeg[]; board: BoardDriver[]; pool: BoardDriver[]; overlap?: ScheduleLeg[]; preferred: BoardDriver | null; time: (v: string | null) => string; busy: boolean; preview: boolean; onClose: () => void; onPlace: (driverId: string | null, start?: string) => void; onCancelBooking: () => void }) {
  const openDetails = useRequestDetails();
  const [driver, setDriver] = useState("");
  const [start, setStart] = useState("");
  const [confirm, setConfirm] = useState(false);
  if (!leg) return null;
  const siblings = legs.filter(l => l.tripId === leg.tripId);
  const choices = [...board, ...pool].filter(d => !d.reason);
  const trip = trips.find(t => t.id === leg.tripId);
  return <Dialog open onOpenChange={o => { if (!o) { setConfirm(false); onClose(); } }}>
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>{leg.patient} · {BOOKING_LABEL[leg.type]}</DialogTitle><DialogDescription>Leg {leg.index + 1} of {leg.count} · {leg.date} · {time(leg.start)}–{time(leg.end)}</DialogDescription></DialogHeader>
      <div className="space-y-3 ds-support">
        <p><strong>Pickup:</strong> {leg.from.address}, {leg.from.city}<br /><strong>Drop-off:</strong> {leg.to.address}, {leg.to.city}</p>
        <p><strong>Driver:</strong> {[...board, ...pool].find(d => d.id === leg.driverId)?.name ?? "Unscheduled"}</p>
        {overlap && <p className="sched-overlap"><AlertTriangle className="size-3" aria-hidden="true" />Same driver also has {overlap.map(o => `${o.patient} ${time(o.start)}–${time(o.end)}`).join(", ")}. Saved anyway.</p>}
        {preferred && <p className="ds-caption">Patient preference (advisory): {preferred.name}</p>}
        {siblings.length > 1 && <p className="ds-caption">Other legs keep their own placement: {siblings.filter(s => s.id !== leg.id).map(s => `Leg ${s.index + 1} ${time(s.start)}`).join(" · ")}</p>}
        <fieldset className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <legend className="ds-label mb-1">Place this leg</legend>
          <select className="portal-control" aria-label="Driver for this leg" value={driver || leg.driverId || ""} onChange={e => setDriver(e.target.value)}><option value="">Choose driver</option>{choices.map(d => <option key={d.id} value={d.id}>{d.name} · {DRIVER_KIND_LABEL[d.kind]}</option>)}</select>
          <input type="time" step={60} className="portal-control" aria-label="Leg start time" value={start || leg.start || ""} onChange={e => setStart(e.target.value)} />
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <DsButton size="sm" disabled={busy || !(driver || leg.driverId)} onClick={() => onPlace(driver || leg.driverId, start || leg.start || undefined)}>Save placement</DsButton>
          {leg.driverId && <DsButton size="sm" variant="ghost" disabled={busy} onClick={() => onPlace(null)}>Return to Unscheduled</DsButton>}
          <DsButton size="sm" variant="ghost" onClick={() => { onClose(); openDetails({ kind: "trip", id: leg.tripId }); }}>Open booking</DsButton>
        </div>
        <div className="border-t border-ds-border pt-3">
          {!confirm ? <DsButton size="sm" variant="ghost" className="text-ds-error" disabled={!trip} onClick={() => setConfirm(true)}>Cancel booking…</DsButton>
            : <div role="alert" className="space-y-2"><p>Cancel the whole booking for {leg.patient}, all {leg.count} leg{leg.count > 1 ? "s" : ""}? Permission is checked when you confirm.{preview ? " Preview: nothing is changed." : ""}</p><div className="flex gap-2"><DsButton size="sm" className="bg-ds-error" onClick={onCancelBooking}>Yes, cancel booking</DsButton><DsButton size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep booking</DsButton></div></div>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
