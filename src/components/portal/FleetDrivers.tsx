import { W2PaySettings } from "@/components/portal/W2PaySettings";
import { StatusPill } from "@/components/ds/status";
import { useState } from "react";
import { Settings } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";

import { ScheduleEmailPreview } from "@/components/portal/ScheduleEmailPreview";
import { DsButton, DsField, DsInput } from "@/components/ds/controls";
import { DriverDialog, VehicleDialog, availabilitySummary, DriverAvailabilitySharing } from "@/components/dashboard/FleetPanel";
import { SplitBoard, SplitProfile, SplitGroup, SplitFacts, SplitActions, SplitTabs } from "@/components/portal/SplitView";
import type { ExportColumn } from "@/lib/table-export";
import { usePortalPreview, usePortalQuery } from "@/components/portal/preview-data";
import { useRecordEditAccess } from "@/components/portal/use-record-edit-access";
import { listDrivers, listVehicles, getVehicleForEditing } from "@/lib/fleet.functions";
import { listSharedPartnerDrivers, getOperatingLocation } from "@/lib/schedule-legs.functions";
import { fleetRows, driverKind, driverAreaLocation, vehiclesWithoutDriver, isOnVacation, type FleetDriver, type FleetVehicle } from "@/lib/fleet-table";

const KIND_LABEL = { provider: "W2", contractor: "W9", referral: "Referral" } as const;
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
type FleetEntry = { key: string; driver?: FleetDriver; vehicles?: FleetVehicle[]; referral?: Referral; vehicle?: FleetVehicle };
type Tool = 'sharing' | 'route' | null;
const referralHours = (r: Referral) => r.day_start && r.day_end ? `Today ${r.day_start.slice(0, 5)}–${r.day_end.slice(0, 5)}` : "Not shared today";
const Kind = ({ kind }: { kind: keyof typeof KIND_LABEL }) => <span className="fleet-kind mr-1.5 shrink-0 rounded-ds-sm px-1.5 text-[11px] font-bold text-ds-primary" data-kind={kind}>{KIND_LABEL[kind]}</span>;

/** Fleet & Drivers: every driver once with vehicle, availability and pay beside the list; referral drivers come from the existing opt-in sharing read. */
export function FleetDrivers(_: { initial?: "vehicles" | "drivers" } = {}) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const { access } = useRouteContext({ strict: false }) as { access?: { primary?: { id?: string; role?: string } } };
  const ws = preview.active ? "preview-ws" : access?.primary?.id, canPay = preview.active || ["owner", "admin"].includes(access?.primary?.role ?? "");
  const canDriver = useRecordEditAccess("drivers"), canVehicle = useRecordEditAccess("vehicles");
  const { today, referrals, loc } = useFleetContext();
  const dq = usePortalQuery({ queryKey: ["drivers"], queryFn: () => listDrivers(), refetchOnWindowFocus: true, refetchInterval: 60_000 });
  const vq = usePortalQuery({ queryKey: ["vehicles"], queryFn: () => listVehicles() });
  const [tab, setTab] = useState("all"), [tool, setTool] = useState<Tool>(null), [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [editing, setEditing] = useState<{ kind: "driver" | "vehicle"; row: any } | null>(null);
  const drivers = (dq.data ?? []) as FleetDriver[], vehicles = (vq.data ?? []) as FleetVehicle[];
  const saved = () => { setEditing(null); for (const k of ["drivers", "vehicles", "my-drivers"]) void qc.invalidateQueries({ queryKey: [k] }); };
  async function editVehicle(v: FleetVehicle) {
    if (!canVehicle(v.id)) return;
    if (preview.active) { setEditing({ kind: "vehicle", row: { ...v, vin: "" } }); return; }
    try { setEditing({ kind: "vehicle", row: await getVehicleForEditing({ data: { id: v.id } }) }); } catch { toast.error("Authorized vehicle editing required."); }
  }
  const form = editing && (editing.kind === "driver"
    ? <DriverDialog inline key={editing.row.id ?? "new-driver"} d={editing.row} vehicles={vehicles} onClose={() => setEditing(null)} onSaved={saved} />
    : <VehicleDialog inline key={editing.row.id ?? "new-vehicle"} v={editing.row} drivers={drivers} onClose={() => setEditing(null)} onSaved={saved} />);
  const vehicleEntries: FleetEntry[] = vehicles.map(vehicle => ({ key: `veh-${vehicle.id}`, vehicle }));
  const entries: FleetEntry[] = [...fleetRows(drivers, vehicles).map(r => ({ key: r.driver.id, driver: r.driver, vehicles: r.vehicles })), ...referrals.map(r => ({ key: `ref-${r.driver_id}`, referral: r })), ...vehiclesWithoutDriver(drivers, vehicles).map(v => ({ key: `veh-${v.id}`, vehicle: v }))];
  const kindOf = (e: FleetEntry) => e.referral ? "referral" : e.vehicle ? "vehicle" : driverKind(e.driver!.employment_type);
  const nameOf = (e: FleetEntry) => e.referral ? e.referral.display_name : e.vehicle ? e.vehicle.name : `${e.driver!.first_name} ${e.driver!.last_name}`;
  const typeText = (v: FleetVehicle) => VEHICLE_TYPE[v.vehicle_type ?? ""] ?? cap(v.vehicle_type);
  const vehicleNames = (e: FleetEntry) => e.referral ? "Partner vehicle" : e.vehicle ? `${e.vehicle.name}${e.vehicle.plate ? ` (${e.vehicle.plate})` : ""}` : (e.vehicles ?? []).map(v => `${v.name}${v.plate ? ` (${v.plate})` : ""}`).join("; ") || "Unassigned";
  const availability = (e: FleetEntry) => e.referral ? "Shared" : e.vehicle ? (drivers.some(d => d.id === e.vehicle!.assigned_driver_id || d.primary_vehicle_id === e.vehicle!.id) ? "Assigned" : "Needs driver") : isOnVacation(e.driver!, today) ? "Vacation" : e.driver!.status === "active" ? "Available" : cap(e.driver!.status);
  const hours = (e: FleetEntry) => e.referral ? referralHours(e.referral) : e.vehicle ? "—" : isOnVacation(e.driver!, today) ? (e.driver!.vacation_end && e.driver!.vacation_end < "2099-01-01" ? `Vacation through ${e.driver!.vacation_end.slice(0, 10)}` : "Vacation") : availabilitySummary(e.driver!.availability);
  const place = (e: FleetEntry) => { if (e.referral) return { city: e.referral.city, state: e.referral.state ?? null, zip: e.referral.zip ?? null }; if (e.vehicle) return loc; const a = driverAreaLocation(e.driver!.regional_service_areas); return { city: a.city ?? loc.city, state: a.state ?? (a.zip ? null : loc.state), zip: a.zip ?? loc.zip }; };
  const label = (e: FleetEntry) => { const k = kindOf(e); return k === "vehicle" ? "Vehicle" : KIND_LABEL[k]; };
  const count = (k: string) => entries.filter(e => kindOf(e) === k).length;
  const rows = tab === "vehicle" ? vehicleEntries : tab === "all" ? entries : entries.filter(e => kindOf(e) === tab);
  const columns: ExportColumn<FleetEntry>[] = [
    { label: "Name", value: nameOf }, { label: "Type", value: label }, { label: "Phone", value: e => e.driver?.phone ?? (e.referral ? "Not shared" : "") }, { label: "Email", value: e => e.driver?.email ?? (e.referral ? "Not shared" : "") },
    { label: "Status", value: e => e.driver ? cap(e.driver.status) : e.vehicle ? cap((e.vehicle as { status?: string | null }).status) : "Shared" }, { label: "Vehicle", value: vehicleNames },
    { label: "Vehicle type", value: e => e.vehicle ? typeText(e.vehicle) : (e.vehicles ?? []).map(typeText).join("; ") }, { label: "City", value: e => place(e).city }, { label: "State", value: e => place(e).state }, { label: "ZIP", value: e => place(e).zip },
    { label: "Availability", value: availability }, { label: "Working hours", value: hours },
  ];
  const vehicleFacts = (v: FleetVehicle & { make?: string; model?: string; color?: string; capacity?: number; insurance_expiry?: string }) => <SplitFacts key={v.id} items={[["Vehicle", <span className="inline-flex max-w-full items-center">{v.name}{canVehicle(v.id) && <Gear label={`Edit vehicle ${v.name}`} onClick={() => void editVehicle(v)} />}</span>], ["Make", v.make || "Not recorded"], ["Model", v.model || "Not recorded"], ["Service", typeText(v)], ["Plate", v.plate || "—"], ["Color", v.color || "Not recorded"], ["Capacity", v.capacity ?? "Not recorded"], ["Insurance expiry", v.insurance_expiry || "Not recorded"], ["Assigned driver", drivers.find(d => d.id === v.assigned_driver_id || d.primary_vehicle_id === v.id) ? nameOf({ key: "", driver: drivers.find(d => d.id === v.assigned_driver_id || d.primary_vehicle_id === v.id)! }) : "Needs driver"]]} />;
  const detail = (e: FleetEntry) => { const name = nameOf(e), where = place(e);
    if (editing?.row.id && (editing.kind === "driver" ? editing.row.id === e.driver?.id : editing.row.id === e.vehicle?.id || (e.vehicles ?? []).some(v => v.id === editing.row.id))) return <>{form}</>;
    const head = <SplitProfile name={name} sub={[[where.city, where.state].filter(Boolean).join(", "), label(e)].filter(Boolean).join(" · ")} pill={<StatusPill tone={availability(e) === "Vacation" ? "yellow" : undefined} status={availability(e)} />} />;
    if (e.vehicle) return <>{head}<SplitGroup title="Vehicle">{vehicleFacts(e.vehicle)}</SplitGroup>{canVehicle(e.vehicle.id) && <SplitActions><DsButton size="sm" onClick={() => void editVehicle(e.vehicle!)}>Edit vehicle or assign driver</DsButton></SplitActions>}</>;
    const d = e.driver, w2 = kindOf(e) === "provider", edit = d && canDriver(d.id) ? <SplitActions><DsButton size="sm" aria-label={`Edit driver ${name}`} onClick={() => setEditing({ kind: "driver", row: d })}>Edit driver</DsButton></SplitActions> : null;
    return <>{head}<SplitTabs label={`${name} record`} tabs={[
      { id: "overview", label: "Overview", content: () => <><SplitFacts items={[["Phone", d?.phone || (d ? "—" : "Not shared")], ["Email", d?.email || (d ? "—" : "Not shared")], ["Location", [where.city, where.state, where.zip].filter(Boolean).join(", ") || "—"], ["Driver type", label(e)], ["Driver’s license", (d as (FleetDriver & { license_expiry?: string }) | undefined)?.license_expiry ? `Expiry ${(d as FleetDriver & { license_expiry: string }).license_expiry}` : "Not recorded"], ["Insurance", "See authorized insurance documents in Edit driver"], ["Assigned vehicle", vehicleNames(e)], ["Availability", availability(e)]]} /><SplitGroup title="Working hours" tone="route"><p className="ds-body font-semibold">{hours(e)}</p></SplitGroup>{edit}</> },
      { id: "vehicle", label: "Vehicle", content: () => <>{d ? ((e.vehicles ?? []).length ? <SplitGroup title="Assigned vehicles"><div className="grid gap-3">{e.vehicles!.map(vehicleFacts)}</div></SplitGroup> : <p className="ds-support">No vehicle assigned.</p>) : <SplitFacts items={[["Vehicle", "Partner vehicle"], ["Service", "—"]]} />}{d && canDriver(d.id) && <SplitActions><DsButton size="sm" onClick={() => setEditing({ kind: "driver", row: d })}>Change vehicle assignment</DsButton></SplitActions>}</> },
      { id: "availability", label: "Availability", content: () => <><SplitGroup title="Working hours" tone="route"><p className="ds-body font-semibold">{hours(e)}</p></SplitGroup><SplitFacts items={[["Available for assignments", availability(e) === "Available" || availability(e) === "Shared" ? "Yes" : "No"], ["Status", d ? cap(d.status) : "Shared"]]} />{d && canDriver(d.id) && <SplitActions><DsButton size="sm" onClick={() => setEditing({ kind: "driver", row: d })}>Change availability</DsButton></SplitActions>}</> },
      { id: "pay", label: "Driver pay", content: () => !d ? <p className="ds-support">Referral driver pay is agreed on each offered leg.</p> : canDriver(d.id) ? <><SplitGroup title="Individual negotiated pay"><p className="ds-support">Edit this driver's saved hourly, daily or contractor rates in the original full form. W-2 default pay and approved shift hours for the whole business are below.</p></SplitGroup><DriverDialog inline key={d.id} d={d} vehicles={vehicles} onClose={() => setEditing(null)} onSaved={saved} />{w2 && ws && canPay && <W2PaySettings workspaceId={ws} canEdit={canPay} />}</> : w2 && ws && canPay ? <W2PaySettings workspaceId={ws} canEdit={canPay} /> : <p className="ds-support">Driver pay requires authorized record editing.</p> },
    ]} /></>; };
  return <div className="portal-compact-module min-w-0 max-w-full">
    <SplitBoard<FleetEntry> title="Fleet & Drivers" sub="Manage vehicle assignments, availability and pay." label="Fleet and drivers"
      actions={<><button type="button" className="psv-btn" aria-expanded={tool === "sharing"} onClick={() => setTool(tool === "sharing" ? null : "sharing")}>Availability sharing</button><button type="button" className="psv-btn" aria-expanded={tool === "route"} onClick={() => setTool(tool === "route" ? null : "route")}>Route preparation</button><button type="button" className="psv-btn" onClick={() => setEditing({ kind: "vehicle", row: { vehicle_type: "sedan", status: "active" } })}>+ Add Vehicle</button><button type="button" className="psv-btn psv-btn-primary" onClick={() => setEditing({ kind: "driver", row: { status: "active" } })}>+ Add Driver</button></>}
      banner={<>{editing && !editing.row.id && <div className="psv-banner">{form}</div>}{tool === "sharing" && <div className="psv-banner"><DriverAvailabilitySharing /></div>}{tool === "route" && <div className="psv-banner space-y-4"><div className="max-w-xs"><DsField label="Schedule date">{p => <DsInput {...p} type="date" value={date} onChange={ev => setDate(ev.target.value)} />}</DsField></div><ScheduleEmailPreview selectedDate={date} /></div>}</>}
      tabs={[{ id: "all", label: "All", count: entries.length }, { id: "provider", label: "W2", count: count("provider") }, { id: "contractor", label: "W9", count: count("contractor") }, ...(count("referral") ? [{ id: "referral", label: "Referral", count: count("referral") }] : []), { id: "vehicle", label: "Vehicles", count: vehicles.length }]}
      tab={tab} onTab={setTab} rows={rows} rowKey={e => e.key}
      item={e => ({ title: nameOf(e), pill: kindOf(e) === "vehicle" ? <span className="ds-caption font-semibold">Vehicle</span> : <Kind kind={kindOf(e) as keyof typeof KIND_LABEL} />, sub: `${[place(e).city, place(e).state].filter(Boolean).join(", ") || "Location not set"} · ${vehicleNames(e)}`, sub2: `${availability(e)} · ${hours(e)}` })} detail={detail}
      searchPlaceholder="Search by primary details or city" searchText={e => [nameOf(e), label(e), e.driver?.phone, e.driver?.email, vehicleNames(e), place(e).city, place(e).zip, availability(e)].join(" ")} filterLabel="All availability" filterOf={availability}
      note="Select a record to view details" empty="No drivers yet."
      body={dq.isError || vq.isError ? <p role="alert" className="ds-support text-ds-error">Fleet couldn't load. <button className="underline" onClick={() => { void dq.refetch(); void vq.refetch(); }}>Try again</button></p> : dq.isLoading ? <p className="ds-support">Loading…</p> : undefined}
      csv={{ file: "fleet-drivers", columns, record: e => [[], ["Vehicle", "Plate", "Vehicle type"], ...(e.vehicle ? [e.vehicle] : e.vehicles ?? []).map(v => [v.name, v.plate ?? "", typeText(v)])] }} />
  </div>;
}
