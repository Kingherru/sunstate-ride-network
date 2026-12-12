import { dayVehicleFor, matchesVehicle } from '@/lib/schedule-range-query';
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRouteContext } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, List, AlertTriangle, GripVertical, Ban } from "lucide-react";
import { onShift } from "@/lib/schedule-eligibility";
import { listVehicles } from "@/lib/fleet.functions";
import { updateTripStatus } from "@/lib/trips.functions";
import { getDayLayout, getDayRoster, setDayLayout, setDayRoster } from "@/lib/schedule-roster.functions";
import { getPortalPreferences } from "@/lib/portal-preferences.functions";
import { clockTime, driverDayReason } from "@/lib/schedule-planning";
import { listMyDrivers, listReservationsForDay } from "@/lib/schedule-board.functions";
import { assignScheduleLeg, completeScheduleLeg, getTripForEdit, listPartnerReferralLegs, listPatientDriverPreferences, listScheduleLegs, listSharedPartnerDrivers } from "@/lib/schedule-legs.functions";
import { BOOKING_LABEL, DRIVER_KIND_LABEL, dayLegs, driverKind, withPartnerLegs, type PartnerLegRow, legOverlaps, vehicleClashes, toMin, type LegRow, type ScheduleLeg } from "@/lib/schedule-legs";
import { dispatchInfo, lanes } from "@/lib/schedule-dispatch";
import { ReservationReviewDialog } from "@/components/dashboard/ReservationReviewDialog";
import { usePortalPreview, usePortalQuery } from "@/components/portal/preview-data";
import { MiniMonth } from "@/components/portal/MiniMonth";
import { DsButton } from "@/components/ds/controls";
import { placeLabel } from "@/lib/place-label";
import { ShareTripControl } from "@/components/portal/TripNetwork";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export const RESV_DND_MIME = "application/x-reservation-id";
const LEG_MIME = "application/x-mfn-leg", DRIVER_MIME = "application/x-mfn-day-driver", COLUMN_MIME = "application/x-mfn-column";
const HOUR_PX = 96, PX = HOUR_PX / 60; // 1.6px per minute: a 7:34 leg sits exactly 4 minutes (6.4px) below the 7:30 tick.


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
  const [dayVehicles, setDayVehicles] = useState<Record<string, Record<string, string | null>>>({});
  const [picker, setPicker] = useState(false);
  const [demoLegs, setDemoLegs] = useState<Record<string, LegRow>>({});
  const [openLeg, setOpenLeg] = useState<string | null>(null);
  // Display-only board filters; overlaps, eligibility and placement always use every leg.
  const [fDriver, setFDriver] = useState("all"), [fVehicle, setFVehicle] = useState("all"), [fStatus, setFStatus] = useState("all"), [hideEmpty, setHideEmpty] = useState(false), [activeOnly, setActiveOnly] = useState(true);
  const [busy, setBusy] = useState(false);
  const [carry, setCarry] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<any>(null);
  const editFn = useServerFn(getTripForEdit);
  async function openEdit(tripId: string) { setOpenLeg(null); if (preview.active) { toast.info("Preview only — booking editing is not available."); return; } try { setEditRow(await editFn({ data: { tripId } })); } catch { toast.error("You do not have permission to edit this booking."); } }
  const viewport = useRef<HTMLDivElement>(null);
  
  const prefs = usePortalQuery({ queryKey: ["portal-preferences"], queryFn: () => getPortalPreferences() });
  const clock = (prefs.data as any)?.schedule_clock ?? "12";
  const time = (v: string | null | undefined) => (v ? clockTime(v, clock) : "Time review");
  const driversFn = useServerFn(listMyDrivers), resvFn = useServerFn(listReservationsForDay), legsFn = useServerFn(listScheduleLegs), partnerFn = useServerFn(listSharedPartnerDrivers), prefFn = useServerFn(listPatientDriverPreferences);
  const assignFn = useServerFn(assignScheduleLeg), rosterGet = useServerFn(getDayRoster), rosterSave = useServerFn(setDayRoster), cancelFn = useServerFn(updateTripStatus);
  const driversQ = usePortalQuery({ queryKey: ["my-drivers"], queryFn: () => driversFn(), refetchOnWindowFocus: true, refetchInterval: 60_000 });
  const vehiclesQ = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const tripsQ = usePortalQuery({ queryKey: ["day-reservations", date], queryFn: () => resvFn({ data: { date } }) });
  const trips = ((tripsQ.data ?? []) as any[]).filter(t => t.trip_kind !== "delivery");
  const tripIds = trips.map(t => t.id).filter((id: string) => /^[0-9a-f-]{36}$/.test(id));
  const legsQ = usePortalQuery({ queryKey: ["schedule-legs", date, tripIds.join(",")], queryFn: () => legsFn({ data: { tripIds } }) });
  const layoutGet = useServerFn(getDayLayout), layoutSave = useServerFn(setDayLayout);
  const layoutQ = usePortalQuery({ queryKey: ["schedule-day-layout", date, workspaceId], queryFn: () => layoutGet({ data: { workspaceId: workspaceId!, date } }), enabled: !!workspaceId && !preview.active });
  const rosterQ = usePortalQuery({ queryKey: ["schedule-day-roster", date, workspaceId], queryFn: () => rosterGet({ data: { workspaceId: workspaceId!, date } }), enabled: !!workspaceId });
  const partnersQ = usePortalQuery({ queryKey: ["shared-partner-drivers", date, workspaceId], queryFn: () => partnerFn({ data: { workspaceId: workspaceId!, date } }), enabled: !!workspaceId, refetchInterval: 60_000, refetchOnWindowFocus: true });
  const patientIds = [...new Set(trips.map(t => t.saved_patient_id).filter(Boolean))] as string[];
  const prefQ = usePortalQuery({ queryKey: ["patient-driver-prefs", patientIds.join(",")], queryFn: () => prefFn({ data: { patientIds: patientIds.filter(id => /^[0-9a-f-]{36}$/.test(id)) } }) });

  const rows = useMemo(() => [...((legsQ.data ?? []) as LegRow[]).filter(r => !demoLegs[`${r.trip_id}:${r.leg_key}`]), ...Object.values(demoLegs)], [legsQ.data, demoLegs]);
  const partnerLegsFn = useServerFn(listPartnerReferralLegs);
  const partnerLegsQ = usePortalQuery({ queryKey: ["schedule-legs", "partner", date, workspaceId], queryFn: () => partnerLegsFn({ data: { workspaceId: workspaceId!, from: date, to: date } }), enabled: !!workspaceId && !preview.active });
  const legs = useMemo(() => withPartnerLegs(dayLegs(trips, rows, date), (partnerLegsQ.data ?? []) as PartnerLegRow[], date), [trips, rows, date, partnerLegsQ.data]);
  const overlaps = useMemo(() => legOverlaps(legs), [legs]);
  const vehicles = (vehiclesQ.data ?? []) as any[];
  const vehicleLabel = (id: string | null | undefined) => { const v = vehicles.find(x => x.id === id); return v ? `${v.name ?? "Vehicle"} · ${String(v.vehicle_type ?? v.type ?? "type not recorded").replace(/_/g, " ")}` : null; };

  const own: BoardDriver[] = ((driversQ.data ?? []) as any[]).map(d => ({ id: d.id, name: `${d.first_name ?? ""} ${d.last_name ?? ""}`.trim(), city: d.city ?? null, kind: driverKind(d), vehicle: vehicleLabel(d.primary_vehicle_id), reason: driverDayReason(d, date), raw: d }));
  const partners: BoardDriver[] = ((partnersQ.data ?? []) as any[]).map(p => ({ id: p.driver_id, name: p.display_name, city: p.city, kind: "referral", vehicle: null, reason: null, raw: p }));
  // Preview-only synthetic columns (?demoColumns=N) for wide-board checks; never in live mode.
  const demoCols = preview.active && typeof window !== "undefined" ? Math.min(150, Number(new URLSearchParams(window.location.search).get("demoColumns") ?? 0) || 0) : 0;
  const synthetic: BoardDriver[] = Array.from({ length: demoCols }, (_, i) => ({ id: `preview-col-${i}`, name: `Demo Driver ${i + 1}`, city: "Orlando", kind: i % 3 === 1 ? "contractor" : "provider", vehicle: null, reason: null, raw: { status: "active", availability: { mode: "flexible" } } }));
  const all = [...own, ...partners, ...synthetic];
  // Known only when every own driver with a state on file shares one; otherwise no Out of state label.
  const ownStates = [...new Set(own.map(d => d.raw?.state).filter(Boolean).map((x: string) => x.toUpperCase()))];
  const homeState = ownStates.length === 1 ? ownStates[0]! : null;
  const persisted = ((rosterQ.data ?? []) as { driver_id: string }[]).map(r => r.driver_id);
  const saved = (layoutQ.data as { order: string[]; vehicles: Record<string, string | null> } | undefined);
  const local = order[date] ?? saved?.order ?? [];
  const vehicleFor = dayVehicles[date] ?? saved?.vehicles ?? {};
  const boardIds = [...new Set([...local, ...synthetic.map(d => d.id), ...persisted, ...legs.map(l => l.driverId).filter(Boolean) as string[]])].filter(id => all.some(d => d.id === id));
  const board = boardIds.map(id => all.find(d => d.id === id)!);
  const pool = all.filter(d => !boardIds.includes(d.id));
  const unscheduled = legs.filter(l => !l.driverId || !boardIds.includes(l.driverId));
  const legStatus = (l: ScheduleLeg) => l.status ?? trips.find(t => t.id === l.tripId)?.status ?? "scheduled";
  const legShown = (l: ScheduleLeg) => matchesVehicle(fVehicle, l.vehicleId) && (fStatus === "all" || legStatus(l) === fStatus);
  const shownUnscheduled = unscheduled.filter(l => legShown(l) && (fDriver === "all" || l.driverId === fDriver));
  const shownBoard = board.filter(d => (fDriver === "all" || d.id === fDriver) && (!activeOnly || !d.raw?.status || d.raw.status === "active" || legs.some(l => l.driverId === d.id)) && (matchesVehicle(fVehicle, dayVehicleFor({ id: d.id, primary_vehicle_id: d.raw?.primary_vehicle_id }, vehicleFor)) || legs.some(l => l.driverId === d.id && legShown(l))) && (!hideEmpty || legs.some(l => l.driverId === d.id && legShown(l))));
  // Visible pool only; `pool` stays complete for pickers and eligibility. Status/Hide Empty don't apply: pool drivers hold no legs today.
  const shownPool = pool.filter(d => (fDriver === "all" || d.id === fDriver) && (!activeOnly || !d.raw?.status || d.raw.status === "active") && matchesVehicle(fVehicle, dayVehicleFor({ id: d.id, primary_vehicle_id: d.raw?.primary_vehicle_id }, vehicleFor)));
  const legStatuses = [...new Set(legs.map(legStatus))].sort();
  const startH = Math.min(6, ...legs.map(l => Math.floor((toMin(l.start) ?? 600) / 60)));
  const endH = Math.max(20, ...legs.map(l => Math.ceil((toMin(l.end) ?? 0) / 60)));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);

  const refresh = () => ["schedule-legs", "day-reservations", "schedule-day-roster", "provider-trips", "month-reservations", "schedule-notice-history"].forEach(k => qc.invalidateQueries({ queryKey: [k] }));

  /** Saves the day's column order and day-only vehicles; permanent driver defaults never change. */
  async function saveLayout(nextOrder: string[], nextVehicles: Record<string, string | null> = vehicleFor) {
    setOrder(p => ({ ...p, [date]: nextOrder })); setDayVehicles(p => ({ ...p, [date]: nextVehicles }));
    if (preview.active || !workspaceId) return;
    const ids = nextOrder.filter(id => /^[0-9a-f-]{36}$/.test(id));
    const own = Object.fromEntries(Object.entries(nextVehicles).filter(([k]) => all.some(d => d.id === k && d.kind !== "referral")));
    try { await layoutSave({ data: { workspaceId, date, order: ids, vehicles: own } }); qc.invalidateQueries({ queryKey: ["schedule-day-layout"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Board order not saved."); }
  }
  async function addToBoard(id: string, at?: number, vehicleId?: string | null) {
    const d = all.find(x => x.id === id); if (!d) return;
    if (d.reason) { toast.error(`${d.name}: ${d.reason}. Not placed.`); return; }
    const cur = boardIds.filter(x => x !== id); cur.splice(at ?? cur.length, 0, id);
    await saveLayout(cur, vehicleId !== undefined && d.kind !== "referral" ? { ...vehicleFor, [id]: vehicleId } : vehicleFor);
    if (!preview.active && workspaceId && d.kind !== "referral") { try { await rosterSave({ data: { workspaceId, date, driverId: id, scheduled: true } }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Driver could not be added."); } }
  }
  async function removeFromBoard(id: string) {
    if (legs.some(l => l.driverId === id)) { toast.error("Return this driver’s legs to Unscheduled first."); return; }
    const rest = { ...vehicleFor }; delete rest[id];
    await saveLayout(boardIds.filter(x => x !== id), rest);
    const d = all.find(x => x.id === id);
    if (!preview.active && workspaceId && d?.kind !== "referral" && persisted.includes(id)) { try { await rosterSave({ data: { workspaceId, date, driverId: id, scheduled: false } }); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Driver could not be removed."); } }
  }
  /** Moves a whole column (its legs travel with it) to the target's position; saved for this day. */
  function moveColumn(from: string, to: string) { const cur = boardIds.filter(x => x !== from); const b = boardIds.indexOf(to), a = boardIds.indexOf(from); if (a < 0 || b < 0) return; cur.splice(cur.indexOf(to) + (a < b ? 1 : 0), 0, from); void saveLayout(cur); }

  /** Shared by mouse/touch drops and the details controls. Overlaps save with a warning; off duty, time off and vehicle rules block. */
  const [referralDraft, setReferralDraft] = useState<{ tripId: string; legId: string; partner: string; partnerWorkspaceId: string } | null>(null);
  async function placeLeg(legId: string, driverId: string | null) {
    setCarry(null);
    const leg = legs.find(l => l.id === legId); if (!leg || busy) return;
    // Assignment only: the booked date and times never change here (the server enforces the same rule).
    const next = { start: leg.start, end: leg.end };
    const d = driverId ? all.find(x => x.id === driverId) : null;
    if (driverId) {
      if (!d) return;
      if (d.reason) { toast.error(`${d.name}: ${d.reason}. Previous placement unchanged.`); return; }
      if (!next.start || !next.end) { toast.error("Review this leg’s times in the booking before scheduling."); return; }
      if (d.kind !== "referral" && !onShift(d.raw, new Date(date + "T12:00:00").getDay(), [toMin(next.start)!, toMin(next.end)!])) { toast.error(`${d.name} is off duty at ${time(next.start)}. Previous placement unchanged.`); return; }
      if (d.kind === "referral") {
        // Never assigns: opens the existing referral review for this one leg; the partner assigns after accepting.
        if (leg.referredOut || (leg.performingWorkspaceId && leg.performingWorkspaceId !== workspaceId) || (!leg.legId && !preview.active)) { toast.error("Only your own scheduled legs can be referred. Previous placement unchanged."); return; }
        if (!d.raw?.partner_workspace_id) { toast.error("The receiving provider is unavailable. No referral prepared."); return; }
        setReferralDraft({ tripId: leg.tripId, legId: leg.legId ?? leg.id, partner: d.name, partnerWorkspaceId: d.raw.partner_workspace_id }); return;
      }
    }
    // Day-only column vehicle first, then the leg's own vehicle when staying with the same driver, then the driver's default.
    const vehicleId = driverId ? (Object.prototype.hasOwnProperty.call(vehicleFor, driverId) ? dayVehicleFor({ id: driverId }, vehicleFor) : (leg.driverId === driverId ? leg.vehicleId : null) ?? d?.raw?.primary_vehicle_id ?? null) : null;
    if (vehicleId) { const clash = vehicleClashes({ ...leg, start: next.start, end: next.end, date: leg.date }, vehicleId, legs); if (clash.length) { toast.error(`Vehicle ${vehicleLabel(vehicleId) ?? ""} is already booked ${clash.map(c => `${time(c.start)}–${time(c.end)}`).join(", ")}. Choose another vehicle for this column. Previous placement unchanged.`); return; } }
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
    if (legId) void placeLeg(legId, driverId); // the drop height never changes the booked time
  }
  function slide(dir: number) { const el = viewport.current; if (!el) return; const col = el.querySelector<HTMLElement>("[data-driver-column]")?.offsetWidth ?? 150; el.scrollBy({ left: dir * col, behavior: "smooth" }); }
  const pan = useRef<{ x: number; left: number } | null>(null), poolPan = useRef<{ x: number; left: number } | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const syncEdges = () => { const el = viewport.current; if (!el) return; const left = el.scrollLeft > 2, right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2; setEdges(p => (p.left === left && p.right === right ? p : { left, right })); };
  useEffect(() => { syncEdges(); const el = viewport.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(syncEdges); ro.observe(el); return () => ro.disconnect(); }, [board.length]);

  const current = legs.find(l => l.id === openLeg) ?? null;
  const tripOf = (l: ScheduleLeg) => trips.find(t => t.id === l.tripId);
  const preferred = (l: ScheduleLeg) => { const t = trips.find(x => x.id === l.tripId); const id = t?.saved_patient_id ? (prefQ.data as any)?.[t.saved_patient_id] : null; return id ? all.find(d => d.id === id) ?? null : null; };

  return (
    <div className="space-y-4">
      <div className="sched-top">
        <section className="sched-panel sched-date-panel" aria-label="Schedule date">
          <div className="sched-date-nav">
            <button type="button" className="sched-day-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft className="size-5" /></button>
            <div className="min-w-0 text-center"><p className="ds-subheading text-ds-primary" aria-live="polite">{fmtDate(date)}</p>{date !== todayISO() && <button type="button" className="ds-caption font-bold text-ds-link underline-offset-2 hover:underline" onClick={() => setDate(todayISO())}>Today</button>}</div>
            <button type="button" className="sched-day-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight className="size-5" /></button>
          </div>
          <MiniMonth value={date} onPick={setDate} />
        </section>
        <section className="sched-panel" aria-label="Available drivers" onDragOver={e => { if (e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(COLUMN_MIME); if (id) { e.preventDefault(); void removeFromBoard(id); } }}>
          <h3 className="ds-label text-ds-primary">Available drivers ({shownPool.filter(d => !d.reason).length})</h3>
          <ul className="sched-pool" onPointerDown={e => { if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest("[data-pool-driver]")) return; poolPan.current = { x: e.clientX, left: e.currentTarget.scrollLeft }; }}
            onPointerMove={e => { if (poolPan.current) e.currentTarget.scrollLeft = poolPan.current.left - (e.clientX - poolPan.current.x); }} onPointerUp={() => (poolPan.current = null)} onPointerLeave={() => (poolPan.current = null)}>
            {shownPool.map(d => <li key={d.id} draggable={!d.reason} tabIndex={0} data-pool-driver={d.id} data-kind={d.kind} aria-disabled={!!d.reason} aria-label={`${d.name}, ${DRIVER_KIND_LABEL[d.kind]}, ${d.reason ?? "available"}. Press Enter to add to the board.`}
              onKeyDown={e => { if (d.reason) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void addToBoard(d.id); } }} onDoubleClick={() => { if (!d.reason) void addToBoard(d.id); }}
              onDragStart={e => { if (d.reason) { e.preventDefault(); return; } e.dataTransfer.setData(DRIVER_MIME, d.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setDragImage(e.currentTarget, 16, 16); }} className="sched-pool-card" title={d.reason ? `Unavailable: ${d.reason}` : undefined}
              onDragOver={e => { if (d.kind === "referral" && !d.reason && e.dataTransfer.types.includes(LEG_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(LEG_MIME); if (d.kind === "referral" && id) { e.preventDefault(); e.stopPropagation(); void placeLeg(id, d.id); } }}>
              {d.reason ? <Ban className="size-3.5 text-ds-error" aria-hidden="true" /> : <GripVertical className="size-4 sched-grip" aria-hidden="true" />}<span className="grid min-w-0"><span className="block truncate font-semibold">{d.name}</span>{d.reason ? <span className="block truncate ds-caption">{`Unavailable · ${d.reason}`}</span> : <PlaceLabel d={d} homeState={homeState} />}</span>
            </li>)}
            {!shownPool.length && <li className="ds-caption">{pool.length ? "No available drivers match these filters." : "Every available driver is on the board."}</li>}
          </ul>
        </section>
      </div>

      <div className="sched-filters" role="group" aria-label="Board filters">
        <select aria-label="Filter by vehicle" className="sched-filter" value={fVehicle} onChange={e => setFVehicle(e.target.value)}><option value="all">All Vehicles</option><option value="none">No vehicle</option>{vehicles.filter(v => !activeOnly || !v.status || v.status === "active").map(v => <option key={v.id} value={v.id}>{v.name ?? "Vehicle"}</option>)}</select>
        <select aria-label="Filter by driver" className="sched-filter" value={fDriver} onChange={e => setFDriver(e.target.value)}><option value="all">All Drivers</option>{all.map(d => <option key={d.id} value={d.id}>{d.name || "Driver"}</option>)}</select>
        <select aria-label="Filter by status" className="sched-filter" value={fStatus} onChange={e => setFStatus(e.target.value)}><option value="all">All Statuses</option>{legStatuses.map(s => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}</select>
        <label className="sched-filter sched-filter-check"><input type="checkbox" checked={hideEmpty} onChange={e => setHideEmpty(e.target.checked)} />Hide Empty Drivers</label>
        <label className="sched-filter sched-filter-check"><input type="checkbox" checked={activeOnly} onChange={e => setActiveOnly(e.target.checked)} />Active Only</label>
      </div>
      <div className="sched-board">
        <aside className="sched-unscheduled" aria-label={`Unscheduled legs (${shownUnscheduled.length})`} onDragOver={e => { if (e.dataTransfer.types.includes(LEG_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(LEG_MIME); if (id) { e.preventDefault(); void placeLeg(id, null); } }}>
          <h3 className="sched-unscheduled-head">{carry ? <button type="button" className="w-full text-left underline" onClick={() => void placeLeg(carry, null)}>Unscheduled ({shownUnscheduled.length}) · place here</button> : <>Unscheduled ({shownUnscheduled.length})</>}</h3>
          <ul>{shownUnscheduled.map(l => <li key={l.id}><LegCard leg={l} trip={tripOf(l)} time={time} onOpen={() => setOpenLeg(l.id)} wide onCarry={() => setCarry(l.id)} carried={carry === l.id} /></li>)}
            {!shownUnscheduled.length && <li className="ds-caption p-2">No legs waiting.</li>}</ul>
        </aside>
        <div className="sched-grid-wrap">
          <button type="button" className="sched-edge is-left" data-needed={edges.left} onClick={() => slide(-1)} aria-label="Show previous driver"><ChevronLeft className="size-5" /></button>
          <button type="button" className="sched-edge is-right" data-needed={edges.right} onClick={() => slide(1)} aria-label="Show next driver"><ChevronRight className="size-5" /></button>
          <div ref={viewport} className="sched-viewport" role="region" aria-label="Driver schedule" tabIndex={0} onScroll={syncEdges}
            onPointerDown={e => { if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest("[draggable=true],button")) return; pan.current = { x: e.clientX, left: e.currentTarget.scrollLeft }; }}
            onPointerMove={e => { if (pan.current) e.currentTarget.scrollLeft = pan.current.left - (e.clientX - pan.current.x); }}
            onPointerUp={() => (pan.current = null)} onPointerLeave={() => (pan.current = null)}>
            <div className="sched-grid" style={{ gridTemplateColumns: `var(--sched-time) repeat(${shownBoard.length + 1}, minmax(var(--sched-col), 1fr))` }}>
              <div className="sched-corner" />
              {shownBoard.map(d => <DriverHeader key={d.id} d={d} homeState={homeState} dayVehicle={vehicleFor[d.id] ? vehicleLabel(vehicleFor[d.id]) : null} legCount={legs.filter(l => l.driverId === d.id).length} onSwap={moveColumn} onRemove={() => removeFromBoard(d.id)} onPlace={carry ? () => void placeLeg(carry, d.id) : undefined} />)}
              <div className="sched-head is-empty" data-kind="empty" onDragOver={e => { if (e.dataTransfer.types.includes(DRIVER_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(DRIVER_MIME); if (id) { e.preventDefault(); void addToBoard(id); } }}><button type="button" className="sched-empty-pick" onClick={() => setPicker(true)} aria-label="Choose a driver and vehicle for a new column"><span className="ds-caption font-semibold">+ Add driver</span><span className="ds-caption">or drag one here</span></button></div>
              <div className="sched-times" style={{ height: hours.length * HOUR_PX }}>{hours.map(h => <span key={h} style={{ height: HOUR_PX }}>{time(`${String(h).padStart(2, "0")}:00`)}</span>)}</div>
              {shownBoard.map(d => <div key={d.id} data-driver-column={d.id} className="sched-col" style={{ height: hours.length * HOUR_PX }} onDragOver={e => { if (!e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => dropOnColumn(e, d.id)}>
                {hours.flatMap((h, i) => [0, 15, 30, 45].map(m => <span key={`${h}:${m}`} className={`sched-hline${m ? m === 30 ? " is-half" : " is-quarter" : ""}`} style={{ top: i * HOUR_PX + m * PX }} aria-hidden="true" />))}
                {carry && <button type="button" className="absolute inset-0 z-[1] cursor-copy" aria-label={`Assign the picked-up leg to ${d.name}`} onClick={() => void placeLeg(carry, d.id)} />}
                {(() => { const { iv, res } = lanes(legs.filter(l => l.driverId === d.id && toMin(l.start) !== null && legShown(l))); return iv.map(({ l, s, e: en }) => { const ln = res.get(l.id)!; return <div key={l.id} className="sched-block-pos" style={{ top: (s - startH * 60) * PX, height: (en - s) * PX, left: `calc(${(ln.lane / ln.of) * 100}% + 3px)`, width: `calc(${100 / ln.of}% - 6px)` }}><LegCard leg={l} trip={tripOf(l)} time={time} onOpen={() => setOpenLeg(l.id)} overlap={overlaps.get(l.id)} onCarry={() => setCarry(l.id)} carried={carry === l.id} /></div>; }); })()}
              </div>)}
              <div className="sched-col is-empty" style={{ height: hours.length * HOUR_PX }} onDragOver={e => { if (e.dataTransfer.types.includes(DRIVER_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(DRIVER_MIME); if (id) { e.preventDefault(); void addToBoard(id); } }} />
            </div>
          </div>
        </div>
      </div>
      {carry && <p role="status" aria-live="polite" className="sched-carry ds-support">Picked up {legs.find(l => l.id === carry)?.patient ?? "leg"} — tap or press Enter on a driver column, or on Unscheduled, to assign. Times stay as booked. <button type="button" className="underline" onClick={() => setCarry(null)}>Cancel</button></p>}
      {(tripsQ.isError || legsQ.isError) && <p role="alert" className="ds-support text-ds-error">Schedule could not load. Existing assignments are unchanged.</p>}

      <ColumnPicker open={picker} onClose={() => setPicker(false)} drivers={pool} vehicles={vehicles.filter(v => !v.status || v.status === "active")}
        onPick={async (id, vehicleId) => { setPicker(false); await addToBoard(id, undefined, vehicleId); }} />
      <LegDetails key={current?.id ?? "none"} leg={current} trips={trips} legs={legs} board={board} pool={pool} overlap={current ? overlaps.get(current.id) : undefined} preferred={current ? preferred(current) : null} time={time} busy={busy} preview={preview.active}
        onClose={() => setOpenLeg(null)} onEdit={() => current && void openEdit(current.tripId)}
        onCancelBooking={async () => { if (!current) return; if (preview.active) { toast.info("Preview only — no booking was canceled."); setOpenLeg(null); return; } try { await cancelFn({ data: { trip_id: current.tripId, status: "canceled", reason: "Canceled from Schedule" } }); toast.success("Booking canceled"); refresh(); setOpenLeg(null); } catch (e) { toast.error(e instanceof Error ? e.message : "You do not have permission to cancel this booking."); } }} />
      {referralDraft && <ShareTripControl key={referralDraft.legId} tripId={referralDraft.tripId} legIds={[referralDraft.legId]} partnerName={referralDraft.partner} partnerWorkspaceId={referralDraft.partnerWorkspaceId} defaultOpen onClosed={() => { setReferralDraft(null); refresh(); }} />}
      {editRow && <ReservationReviewDialog row={editRow} open startEditing canApprove onOpenChange={v => { if (!v) { setEditRow(null); refresh(); } }} />}
    </div>
  );
}

function PlaceLabel({ d, homeState }: { d: BoardDriver; homeState: string | null }) {
  const x = placeLabel(d.city, d.raw?.state, homeState);
  return <span className="block truncate ds-caption" title={x.tip}>{x.place}{x.out && <> | <strong>Out of state</strong></>}</span>;
}
function DriverHeader({ d, dayVehicle, legCount, onSwap, onRemove, onPlace, homeState = null }: { homeState?: string | null; d: BoardDriver; dayVehicle: string | null; legCount: number; onSwap: (a: string, b: string) => void; onRemove: () => void; onPlace?: (() => void) | undefined }) {
  const [open, setOpen] = useState(false);
  return <div className="sched-head" data-kind={d.kind} draggable onDragStart={e => { e.dataTransfer.setData(COLUMN_MIME, d.id); e.dataTransfer.effectAllowed = "move"; }}
    onDragOver={e => { if (e.dataTransfer.types.includes(COLUMN_MIME)) e.preventDefault(); }} onDrop={e => { const id = e.dataTransfer.getData(COLUMN_MIME); if (id && id !== d.id) { e.preventDefault(); onSwap(id, d.id); } }}>
    <div className="flex min-w-0 items-center gap-1">{onPlace ? <button type="button" className="truncate font-semibold underline" onClick={onPlace} aria-label={`Assign the picked-up leg to ${d.name}`}>{d.name}</button> : <span className="truncate font-semibold">{d.name}</span>}
      <span className="sched-info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
        <button type="button" aria-label={`Vehicle and classification for ${d.name}`} aria-expanded={open} onClick={() => setOpen(true)} onKeyDown={e => { if (e.key === "Escape") setOpen(false); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}><List className="size-3.5" /></button>
        {open && <span role="tooltip" className="sched-tip"><strong>{DRIVER_KIND_LABEL[d.kind]}</strong><br />{d.kind === "referral" ? "Vehicle details are not shared by the partner" : dayVehicle ? `Today's vehicle: ${dayVehicle}` : d.vehicle ? `Vehicle: ${d.vehicle}` : "No vehicle assigned"}{legCount === 0 && <><br /><button type="button" className="underline" onMouseDown={e => e.preventDefault()} onClick={onRemove}>Remove from board</button></>}</span>}
      </span></div>
    <PlaceLabel d={d} homeState={homeState} />
  </div>;
}

/** Enter opens details; Space or a long touch press picks the leg up for keyboard/touch assignment. */
function LegCard({ leg, trip, time, onOpen, overlap, wide, onCarry, carried }: { leg: ScheduleLeg; trip?: any; time: (v: string | null) => string; onOpen: () => void; overlap?: ScheduleLeg[] | undefined; wide?: boolean; onCarry: () => void; carried: boolean }) {
  const press = useRef<{ t: number; held: boolean } | null>(null);
  const x = dispatchInfo(leg, trip);
  return <div role="button" tabIndex={0} draggable data-leg={leg.id} data-booking-type={leg.type} data-carried={carried || undefined} className={`sched-leg ${wide ? "is-wide" : ""}`}
    aria-label={`${BOOKING_LABEL[leg.type]} leg ${leg.index + 1} of ${leg.count}, ${leg.patient}, ${time(leg.start)}${overlap ? ", overlaps another leg" : ""}. Enter opens details; Space picks it up to assign.`}
    onClick={() => { if (press.current?.held) { press.current = null; return; } onOpen(); }}
    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); onOpen(); } else if (e.key === " ") { e.preventDefault(); onCarry(); } }}
    onPointerDown={e => { if (e.pointerType === "mouse") return; const t = window.setTimeout(() => { if (press.current) { press.current.held = true; onCarry(); } }, 450); press.current = { t, held: false }; }}
    onPointerUp={() => { if (press.current && !press.current.held) { window.clearTimeout(press.current.t); press.current = null; } }}
    onPointerCancel={() => { if (press.current) window.clearTimeout(press.current.t); press.current = null; }}
    onContextMenu={e => { if (press.current) e.preventDefault(); }}
    onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData(LEG_MIME, leg.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setDragImage(e.currentTarget, 12, 12); }}>
    <span className="sched-leg-type">{BOOKING_LABEL[leg.type]}{leg.count > 1 ? ` · Leg ${leg.index + 1}/${leg.count}` : ""}{leg.referral ? " · Referral" : ""}</span>
    <span className="font-semibold">{time(leg.start)} · {leg.patient || "Passenger name not available"}</span>
    <span>Drop-off{x.dropEstimate ? " (est.)" : ""} {time(leg.end)}{x.appointment ? ` · Appt ${time(x.appointment)}` : ""}</span>
    {[x.miles, x.duration, x.mobility].filter(Boolean).length > 0 && <span className="truncate">{[x.miles, x.duration, x.mobility].filter(Boolean).join(" · ")}</span>}
    {x.phone && <span className="truncate">{x.phone}</span>}
    {wide ? <><span className="sched-leg-addr">{x.pickupAddr ?? "Pickup address not on file"}</span><span className="sched-leg-addr">→ {x.dropAddr ?? "Drop-off address not on file"}</span></> : <span className="truncate">{leg.from.city} → {leg.to.city}</span>}
    {(x.payment || x.status) && <span className="truncate">{[x.payment, x.status].filter(Boolean).join(" · ")}</span>}
    {overlap && <span className="sched-overlap"><AlertTriangle className="size-3" aria-hidden="true" />Overlaps {overlap.map(o => `${time(o.start)}–${time(o.end)}`).join(", ")}</span>}
  </div>;
}

function LegDetails({ leg, trips, legs, board, pool, overlap, preferred, time, preview, onClose, onEdit, onCancelBooking }: { leg: ScheduleLeg | null; trips: any[]; legs: ScheduleLeg[]; board: BoardDriver[]; pool: BoardDriver[]; overlap?: ScheduleLeg[] | undefined; preferred: BoardDriver | null; time: (v: string | null) => string; busy: boolean; preview: boolean; onClose: () => void; onEdit: () => void; onCancelBooking: () => void }) {
  const [confirm, setConfirm] = useState(false);
  if (!leg) return null;
  const siblings = legs.filter(l => l.tripId === leg.tripId);
  const trip = trips.find(t => t.id === leg.tripId);
  return <Dialog open onOpenChange={o => { if (!o) { setConfirm(false); onClose(); } }}>
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>{leg.patient} · {BOOKING_LABEL[leg.type]}</DialogTitle><DialogDescription>Leg {leg.index + 1} of {leg.count} · {leg.date} · {time(leg.start)}–{time(leg.end)}</DialogDescription></DialogHeader>
      <div className="space-y-3 ds-support">
        {(() => { const x = dispatchInfo(leg, trip), na = "Not on file"; return <dl className="sched-dl">
          <dt>Pickup</dt><dd>{time(leg.start)} · {x.pickupAddr ?? na}</dd>
          <dt>Drop-off{x.dropEstimate ? " (estimate)" : ""}</dt><dd>{time(leg.end)} · {x.dropAddr ?? na}</dd>
          <dt>Appointment</dt><dd>{x.appointment ? time(x.appointment) : na}</dd>
          <dt>Miles / duration</dt><dd>{[x.miles, x.duration].filter(Boolean).join(" · ") || na}</dd>
          <dt>Passenger phone</dt><dd>{x.phone ?? na}</dd>
          <dt>Mobility</dt><dd>{x.mobility ?? na}</dd>
          <dt>Payment (booking level, not driver pay)</dt><dd>{x.payment ?? na}</dd>
          <dt>Dispatch status</dt><dd>{x.status ?? na}</dd>
        </dl>; })()}
        <p><strong>Driver:</strong> {[...board, ...pool].find(d => d.id === leg.driverId)?.name ?? "Unscheduled"}</p>
        {overlap && <p className="sched-overlap"><AlertTriangle className="size-3" aria-hidden="true" />Same driver also has {overlap.map(o => `${o.patient} ${time(o.start)}–${time(o.end)}`).join(", ")}. Saved anyway.</p>}
        {preferred && <p className="ds-caption">Patient preference (advisory): {preferred.name}</p>}
        {siblings.length > 1 && <p className="ds-caption">Other legs keep their own placement: {siblings.filter(s => s.id !== leg.id).map(s => `Leg ${s.index + 1} ${time(s.start)}`).join(" · ")}</p>}
        <div className="flex flex-wrap gap-2">
          {trip && <DsButton size="sm" variant="ghost" onClick={onEdit}>Open booking to edit</DsButton>}
        </div>
        <LegCompletion leg={leg} preview={preview} />
        <div className="border-t border-ds-border pt-3">
          {!confirm ? <DsButton size="sm" variant="ghost" className="text-ds-error" disabled={!trip} onClick={() => setConfirm(true)}>Cancel booking…</DsButton>
            : <div role="alert" className="space-y-2"><p>Cancel the whole booking for {leg.patient}, all {leg.count} leg{leg.count > 1 ? "s" : ""}? Permission is checked when you confirm.{preview ? " Preview: nothing is changed." : ""}</p><div className="flex gap-2"><DsButton size="sm" className="bg-ds-error" onClick={onCancelBooking}>Yes, cancel booking</DsButton><DsButton size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep booking</DsButton></div></div>}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}

/** Completion by the performing provider; the payout is set in the booking (W-9/referral) or by W-2 pay settings. */
function LegCompletion({ leg, preview }: { leg: ScheduleLeg; preview: boolean }) {
  const qc = useQueryClient();
  const doneFn = useServerFn(completeScheduleLeg);
  const [busy, setBusy] = useState(false);
  const done = leg.status === "completed";
  if (leg.referredOut) return <p className="ds-caption">Referred to a partner provider{leg.referralAmountCents != null ? ` · referral share $${(leg.referralAmountCents / 100).toFixed(2)}` : ""}. The partner schedules and completes this leg.</p>;
  const run = async () => {
    if (preview) { toast.info("Preview: nothing is saved."); return; }
    if (!leg.legId) { toast.error("Assign this leg to a driver first."); return; }
    setBusy(true);
    try { await doneFn({ data: { legId: leg.legId } }); toast.success("Leg marked completed."); qc.invalidateQueries({ queryKey: ["schedule-legs"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Not saved."); } finally { setBusy(false); }
  };
  return <div className="space-y-2 border-t border-ds-border pt-3">
    {!leg.driverId && <p className="ds-caption">Drag this leg onto a driver column (or press Space, then choose a column) to assign it.</p>}
    {done ? <p className="ds-caption">This leg is completed. Other legs keep their own status.</p>
      : <DsButton size="sm" disabled={busy || !leg.driverId} onClick={run}>Mark this leg completed</DsButton>}
  </div>;
}

function ColumnPicker({ open, onClose, drivers, vehicles, onPick }: { open: boolean; onClose: () => void; drivers: BoardDriver[]; vehicles: any[]; onPick: (driverId: string, vehicleId: string | null) => void }) {
  const [driver, setDriver] = useState(""), [vehicle, setVehicle] = useState("");
  useEffect(() => { if (open) { setDriver(""); setVehicle(""); } }, [open]);
  const pick = drivers.find(d => d.id === driver);
  return <Dialog open={open} onOpenChange={o => { if (!o) onClose(); }}>
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>Add a driver column</DialogTitle><DialogDescription>The vehicle applies to this day only. The driver's usual vehicle is not changed.</DialogDescription></DialogHeader>
      <label className="grid gap-1 ds-label">Driver
        <select className="portal-control" value={driver} onChange={e => setDriver(e.target.value)}>
          <option value="">Choose a driver</option>
          {drivers.map(d => <option key={d.id} value={d.id} disabled={!!d.reason}>{d.name}{d.reason ? ` — ${d.reason}` : ""}</option>)}
        </select></label>
      <label className="grid gap-1 ds-label">Vehicle for this day
        <select className="portal-control" value={vehicle} onChange={e => setVehicle(e.target.value)} disabled={!pick || pick.kind === "referral"}>
          <option value="">{pick?.kind === "referral" ? "Partner vehicle (not shared)" : "Driver's usual vehicle"}</option>
          {vehicles.map(v => <option key={v.id} value={v.id}>{v.name ?? "Vehicle"} · {String(v.vehicle_type ?? v.type ?? "type not recorded").replace(/_/g, " ")}</option>)}
        </select></label>
      <div className="flex justify-end gap-2"><DsButton type="button" variant="ghost" onClick={onClose}>Cancel</DsButton><DsButton type="button" disabled={!pick || !!pick.reason} onClick={() => pick && onPick(pick.id, vehicle || pick.raw?.primary_vehicle_id || null)}>Add column</DsButton></div>
    </DialogContent>
  </Dialog>;
}
