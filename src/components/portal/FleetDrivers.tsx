import { StatusPill } from "@/components/ds/status";
import { useState } from "react";
import { Settings } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { W2PaySettings } from "@/components/portal/W2PaySettings";
import { ScheduleEmailPreview } from "@/components/portal/ScheduleEmailPreview";
import { DsButton, DsField, DsInput } from "@/components/ds/controls";
import { DriverDialog, VehicleDialog, availabilitySummary, DriverAvailabilitySharing } from "@/components/dashboard/FleetPanel";
import { PortalTabbedLayout } from "@/components/portal/PortalTabbedLayout";
import { usePortalPreview, usePortalQuery } from "@/components/portal/preview-data";
import { useRecordEditAccess } from "@/components/portal/use-record-edit-access";
import { listDrivers, listVehicles, getVehicleForEditing } from "@/lib/fleet.functions";
import { listSharedPartnerDrivers, getOperatingLocation } from "@/lib/schedule-legs.functions";
import { listMyDrivers } from "@/lib/schedule-board.functions";
import { fleetRows, driverKind, driverAreaLocation, vehiclesWithoutDriver, isOnVacation, type FleetDriver, type FleetVehicle } from "@/lib/fleet-table";

type Section = "fleet" | "availability" | "pay";
export function FleetDrivers(_: { initial?: "vehicles" | "drivers" } = {}) {
  const [section, setSection] = useState<Section>("fleet");
  const { access } = useRouteContext({ strict: false }) as { access?: { primary?: { id?: string; role?: string } } };
  const preview = usePortalPreview();
  const ws = preview.active ? "preview-ws" : access?.primary?.id, canPay = preview.active || ["owner", "admin"].includes(access?.primary?.role ?? "");
  return <div className="portal-compact-module min-w-0 max-w-full space-y-5"><PortalTabbedLayout label="Fleet sections" queryKey="view" value={section} onChange={setSection} options={[
    { value: "fleet", label: "Fleet & Drivers" }, { value: "availability", label: "Assignments & Availability" }, { value: "pay", label: "Driver Pay (W-2)" },
  ]} >{section === "pay" ? (ws && canPay ? <W2PaySettings workspaceId={ws} canEdit={canPay} /> : <p className="ds-support">W-2 driver pay can be changed by the business owner or an admin.</p>) : section === "availability" ? <div className="space-y-5"><Availability /><section className="portal-business-section min-w-0"><DriverAvailabilitySharing /></section><RoutePreparation /></div> : <FleetTable />}</PortalTabbedLayout></div>;
}

const KIND_LABEL = { provider: "W-2", contractor: "W-9", referral: "Referral" } as const;
const VEHICLE_TYPE: Record<string, string> = { sedan: "Sedan", suv: "SUV", van: "Van", wheelchair_van: "Wheelchair van", stretcher_van: "Stretcher van", ambulance: "Ambulance" };
const cap = (s?: string | null) => s ? s.replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) : "Not set";

function Gear({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="ml-1 inline-grid h-6 w-6 shrink-0 place-items-center rounded-ds-sm align-middle text-ds-primary hover:bg-ds-sky focus-visible:outline-2 disabled:opacity-40"><Settings className="h-3.5 w-3.5" aria-hidden /></button>;
}

type Referral = { driver_id: string; display_name: string; city: string | null; state?: string | null; zip?: string | null; day_start: string | null; day_end: string | null };
type Loc = { city: string | null; state: string | null; zip: string | null };
/** Opted-in partner drivers (availability + partner operating location only) and this business's operating location. */
function useFleetContext() {
  const preview = usePortalPreview();
  const { access } = useRouteContext({ strict: false }) as { access?: { primary?: { id?: string } } };
  const workspaceId = access?.primary?.id ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const rq = usePortalQuery({ queryKey: ["shared-partner-drivers", today, workspaceId], queryFn: () => listSharedPartnerDrivers({ data: { workspaceId, date: today } }), enabled: preview.active || !!workspaceId, refetchInterval: 60_000, refetchOnWindowFocus: true });
  const lq = usePortalQuery({ queryKey: ["operating-location", workspaceId], queryFn: () => getOperatingLocation({ data: { workspaceId } }), enabled: preview.active || !!workspaceId });
  return { today, referrals: (rq.data ?? []) as Referral[], loc: (lq.data ?? { city: null, state: null, zip: null }) as Loc };
}
const locCells = (l: Loc | Referral) => <><td>{l.city || ""}</td><td>{l.state || ""}</td><td>{l.zip || ""}</td></>;
const Kind = ({ kind }: { kind: keyof typeof KIND_LABEL }) => <span className="fleet-kind mr-1.5 shrink-0 rounded-ds-sm px-1.5 text-[11px] font-bold text-ds-primary" data-kind={kind}>{KIND_LABEL[kind]}</span>;

/** One compact table: each driver once, one line per assigned vehicle; referral drivers come from the existing opt-in sharing read. */
function FleetTable() {
  const preview = usePortalPreview();
  const qc = useQueryClient();
  const canDriver = useRecordEditAccess("drivers"), canVehicle = useRecordEditAccess("vehicles");
  const { today, referrals, loc } = useFleetContext();
  const dq = usePortalQuery({ queryKey: ["drivers"], queryFn: () => listDrivers(), refetchOnWindowFocus: true, refetchInterval: 60_000 });
  const vq = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const [editing, setEditing] = useState<{ kind: "driver" | "vehicle"; row: any } | null>(null);
  const drivers = (dq.data ?? []) as FleetDriver[], vehicles = (vq.data ?? []) as FleetVehicle[];
  const rows = fleetRows(drivers, vehicles);
  const missing = vehiclesWithoutDriver(drivers, vehicles);
  const saved = () => { setEditing(null); void qc.invalidateQueries({ queryKey: ["drivers"] }); void qc.invalidateQueries({ queryKey: ["vehicles"] }); void qc.invalidateQueries({ queryKey: ["my-drivers"] }); };
  async function editVehicle(v: FleetVehicle) {
    if (!canVehicle(v.id)) return;
    if (preview.active) { setEditing({ kind: "vehicle", row: { ...v, vin: "" } }); return; }
    try { setEditing({ kind: "vehicle", row: await getVehicleForEditing({ data: { id: v.id } }) }); } catch { toast.error("Authorized vehicle editing required."); }
  }
  const form = editing && (editing.kind === "driver"
    ? <DriverDialog inline key={editing.row.id ?? "new-driver"} d={editing.row} vehicles={vehicles} onClose={() => setEditing(null)} onSaved={saved} />
    : <VehicleDialog inline key={editing.row.id ?? "new-vehicle"} v={editing.row} drivers={drivers} onClose={() => setEditing(null)} onSaved={saved} />);
  const vehicleCell = (v: FleetVehicle | undefined) => v ? <span className="inline-flex max-w-full items-center"><span className="truncate">{v.name}{v.plate ? ` (${v.plate})` : ""}</span>{canVehicle(v.id) && <Gear label={`Edit vehicle ${v.name}`} onClick={() => void editVehicle(v)} />}</span> : <span className="text-muted-foreground">No vehicle</span>;
  return <section className="portal-business-section min-w-0 space-y-3">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h2 className="ds-label truncate uppercase text-ds-primary">Fleet &amp; Drivers</h2>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: "driver", row: { status: "active" } })}>+ Add Driver</button>
        <button type="button" className="fleet-btn" onClick={() => setEditing({ kind: "vehicle", row: { vehicle_type: "sedan", status: "active" } })}>+ Add Vehicle</button>
      </div>
    </div>
    {form}
    {missing.length > 0 && <div role="region" aria-label="Missing Driver" className="rounded-ds-sm border border-ds-sky-border bg-ds-bg px-3 py-2">
      <h3 className="ds-caption font-bold uppercase text-ds-primary">Missing Driver</h3>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">{missing.map(v => <li key={v.id} className="inline-flex items-center"><span className="truncate">{v.name}{v.plate ? ` (${v.plate})` : ""} · {VEHICLE_TYPE[v.vehicle_type ?? ""] ?? cap(v.vehicle_type)}</span>{canVehicle(v.id) && <Gear label={`Edit vehicle ${v.name}`} onClick={() => void editVehicle(v)} />}</li>)}</ul>
    </div>}
    {dq.isError || vq.isError ? <p role="alert" className="ds-support text-ds-error">Fleet couldn't load. <button className="underline" onClick={() => { void dq.refetch(); void vq.refetch(); }}>Try again</button></p>
      : dq.isLoading ? <p className="ds-support">Loading…</p>
      : <div className="min-w-0 overflow-x-auto"><table className="fleet-table" aria-label="Fleet and drivers">
        <thead><tr><th>Driver Name</th><th>Employment Type</th><th>Phone</th><th>Email</th><th>Vehicle</th><th>Vehicle Type</th><th>City</th><th>State</th><th>ZIP</th><th>Status</th><th>Availability</th></tr></thead>
        <tbody>
          {rows.length === 0 && referrals.length === 0 && <tr><td colSpan={11} className="text-muted-foreground">No drivers yet.</td></tr>}
          {rows.map(({ driver: d, vehicles: vs }) => {
            const kind = driverKind(d.employment_type), lines = vs.length ? vs : [undefined], away = isOnVacation(d, today);
            return lines.map((v, i) => <tr key={`${d.id}-${v?.id ?? "none"}`}>
              {i === 0 && <><td rowSpan={lines.length}><span className="inline-flex max-w-full items-center"><span className="fleet-kind mr-1.5 shrink-0 rounded-ds-sm px-1.5 text-[11px] font-bold text-ds-primary" data-kind={kind}>{KIND_LABEL[kind]}</span><span className="truncate font-semibold">{d.first_name} {d.last_name}</span>{canDriver(d.id) && <Gear label={`Edit driver ${d.first_name} ${d.last_name}`} onClick={() => setEditing({ kind: "driver", row: d })} />}</span></td>
                <td rowSpan={lines.length}>{KIND_LABEL[kind]}</td><td rowSpan={lines.length}>{d.phone || "—"}</td><td rowSpan={lines.length}>{d.email || "—"}</td></>}
              <td>{vehicleCell(v)}</td><td>{v ? VEHICLE_TYPE[v.vehicle_type ?? ""] ?? cap(v.vehicle_type) : "—"}</td>
              {i === 0 && <>{(() => { const a = driverAreaLocation(d.regional_service_areas); return [a.city ?? loc.city, a.state ?? (a.zip ? null : loc.state), a.zip ?? loc.zip]; })().map((x, k) => <td key={k} rowSpan={lines.length}>{x || ""}</td>)}<td rowSpan={lines.length}>{cap(d.status)}</td><td rowSpan={lines.length}>{away ? <StatusPill tone="yellow" status="Vacation" /> : availabilitySummary(d.availability)}</td></>}
            </tr>);
          })}
          {referrals.map(r => <tr key={`ref-${r.driver_id}`}>
            <td><span className="inline-flex max-w-full items-center"><span className="fleet-kind mr-1.5 shrink-0 rounded-ds-sm px-1.5 text-[11px] font-bold text-ds-primary" data-kind="referral">Referral</span><span className="truncate font-semibold">{r.display_name}</span></span></td>
            <td>Referral</td><td className="text-muted-foreground">Not shared</td><td className="text-muted-foreground">Not shared</td><td className="text-muted-foreground">Partner vehicle</td><td>—</td>{locCells(r)}<td>Shared</td><td>{r.day_start && r.day_end ? `Today ${r.day_start.slice(0, 5)}–${r.day_end.slice(0, 5)}` : "Not shared today"}</td>
          </tr>)}
        </tbody></table></div>}
  </section>;
}

/** Read-only availability table over the same authorized driver records; assignment happens on the Schedule board. */
function Availability() {
  const q = usePortalQuery({ queryKey: ["my-drivers"], queryFn: () => listMyDrivers(), refetchOnWindowFocus: true, refetchInterval: 60_000 });
  const vq = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const rows = (q.data ?? []) as FleetDriver[];
  if (q.isError) return <p role="alert" className="ds-support text-ds-error">Availability could not be loaded.</p>;
  const { today, referrals, loc } = useFleetContext();
  const vehicles = (vq.data ?? []) as FleetVehicle[];
  return <section className="portal-business-section min-w-0"><h2 className="ds-label mb-2 uppercase text-ds-primary">Assignments &amp; Availability</h2>
    <div className="min-w-0 overflow-x-auto"><table className="fleet-table" aria-label="Assignments and availability"><thead><tr><th>Driver</th><th>Employment Type</th><th>Status</th><th>Assigned vehicles</th><th>City</th><th>State</th><th>ZIP</th><th>Availability</th></tr></thead>
    <tbody>{rows.length === 0 && referrals.length === 0 ? <tr><td colSpan={8} className="text-muted-foreground">No authorized drivers yet.</td></tr> : rows.map(d => {
      const kind = driverKind(d.employment_type);
      const vs = fleetRows([d], vehicles)[0]?.vehicles ?? [];
      return <tr key={d.id}><td className="font-semibold">{d.first_name} {d.last_name}</td><td><span className="fleet-kind rounded-ds-sm px-1.5 text-[11px] font-bold text-ds-primary" data-kind={kind}>{KIND_LABEL[kind]}</span></td><td>{cap(d.status)}</td><td>{vs.map(v => v.name).join(", ") || "—"}</td>{(() => { const a = driverAreaLocation(d.regional_service_areas); return locCells({ city: a.city ?? loc.city, state: a.state ?? (a.zip ? null : loc.state), zip: a.zip ?? loc.zip }); })()}<td>{isOnVacation(d, today) ? <StatusPill tone="yellow" status={d.vacation_end && d.vacation_end < "2099-01-01" ? `Vacation through ${d.vacation_end.slice(0, 10)}` : "Vacation"} /> : availabilitySummary(d.availability)}</td></tr>;
    })}
    {referrals.map(r => <tr key={`ref-${r.driver_id}`}><td className="font-semibold">{r.display_name}</td><td><Kind kind="referral" /></td><td>Shared</td><td className="text-muted-foreground">Partner vehicle</td>{locCells(r)}<td>{r.day_start && r.day_end ? `Today ${r.day_start.slice(0, 5)}–${r.day_end.slice(0, 5)}` : "Not shared today"}</td></tr>)}</tbody></table></div></section>;
}

function RoutePreparation() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  return <section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">Route preparation</h2><div className="portal-business-body space-y-4"><div className="max-w-xs"><DsField label="Schedule date">{p => <DsInput {...p} type="date" value={date} onChange={e => setDate(e.target.value)} />}</DsField></div><ScheduleEmailPreview selectedDate={date} /></div></section>;
}
