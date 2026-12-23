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
import { SplitView, SplitProfile, SplitGroup, SplitFacts, SplitActions } from "@/components/portal/SplitView";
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
    { value: "fleet", label: "Fleet & Drivers" }, { value: "availability", label: "Assignments & Availability" }, { value: "pay", label: "Driver Pay (W2)" },
  ]} >{section === "pay" ? (ws && canPay ? <W2PaySettings workspaceId={ws} canEdit={canPay} /> : <p className="ds-support">W2 driver pay can be changed by the business owner or an admin.</p>) : section === "availability" ? <div className="space-y-5"><Availability /><section className="portal-business-section min-w-0"><DriverAvailabilitySharing /></section><RoutePreparation /></div> : <FleetTable />}</PortalTabbedLayout></div>;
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
type FleetEntry = { key: string; driver?: FleetDriver; vehicles?: FleetVehicle[]; referral?: Referral };
const referralHours = (r: Referral) => r.day_start && r.day_end ? `Today ${r.day_start.slice(0, 5)}–${r.day_end.slice(0, 5)}` : "Not shared today";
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
      : <SplitView<FleetEntry> label="Fleet and drivers" rows={[...rows.map(r => ({ key: r.driver.id, driver: r.driver, vehicles: r.vehicles })), ...referrals.map(r => ({ key: `ref-${r.driver_id}`, referral: r }))]} rowKey={e => e.key} empty="No drivers yet."
          item={e => { if (e.referral) return { title: e.referral.display_name, pill: <Kind kind="referral" />, sub: 'Partner vehicle · Shared', sub2: referralHours(e.referral) }; const d = e.driver!, vs = e.vehicles ?? []; return { title: `${d.first_name} ${d.last_name}`, pill: <Kind kind={driverKind(d.employment_type)} />, sub: vs.length ? vs.map(v => v.name).join(', ') : 'No vehicle', sub2: `${cap(d.status)} · ${isOnVacation(d, today) ? 'Vacation' : availabilitySummary(d.availability)}` }; }}
          detail={e => { if (e.referral) { const r = e.referral; return <>
            <SplitProfile name={r.display_name} sub="Referral driver · shared by a connected provider" pill={<StatusPill status="Shared" />} />
            <SplitGroup title="Driver"><SplitFacts items={[['Employment type', 'Referral'], ['Phone', 'Not shared'], ['Email', 'Not shared'], ['Status', 'Shared']]} /></SplitGroup>
            <SplitGroup title="Vehicle and type"><SplitFacts items={[['Vehicle', 'Partner vehicle'], ['Vehicle type', '—']]} /></SplitGroup>
            <SplitGroup title="Location"><SplitFacts items={[['City', r.city || '—'], ['State', r.state || '—'], ['ZIP', r.zip || '—']]} /></SplitGroup>
            <SplitGroup title="Availability"><p className="ds-body font-semibold">{referralHours(r)}</p></SplitGroup>
          </>; }
            const d = e.driver!, vs = e.vehicles ?? [], kind = driverKind(d.employment_type), name = `${d.first_name} ${d.last_name}`, a = driverAreaLocation(d.regional_service_areas);
            return <>
              <SplitProfile name={name} sub={`${KIND_LABEL[kind]} driver`} pill={<StatusPill status={cap(d.status)} />} />
              <SplitGroup title="Driver"><SplitFacts items={[['Employment type', KIND_LABEL[kind]], ['Phone', d.phone || '—'], ['Email', d.email || '—'], ['Status', cap(d.status)]]} /></SplitGroup>
              <SplitGroup title="Vehicle and type">{vs.length ? <div className="grid gap-3">{vs.map(v => <SplitFacts key={v.id} items={[['Vehicle', vehicleCell(v)], ['Vehicle type', VEHICLE_TYPE[v.vehicle_type ?? ""] ?? cap(v.vehicle_type)]]} />)}</div> : <p className="ds-support">No vehicle</p>}</SplitGroup>
              <SplitGroup title="Location"><SplitFacts items={[['City', a.city ?? loc.city ?? '—'], ['State', a.state ?? (a.zip ? null : loc.state) ?? '—'], ['ZIP', a.zip ?? loc.zip ?? '—']]} /></SplitGroup>
              <SplitGroup title="Availability">{isOnVacation(d, today) ? <StatusPill tone="yellow" status="Vacation" /> : <p className="ds-body font-semibold">{availabilitySummary(d.availability)}</p>}</SplitGroup>
              {canDriver(d.id) && <SplitActions><DsButton size="sm" aria-label={`Edit driver ${name}`} onClick={() => setEditing({ kind: "driver", row: d })}>Edit driver</DsButton></SplitActions>}
            </>; }} />}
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
    <SplitView<FleetEntry> label="Assignments and availability" rows={[...rows.map(d => ({ key: d.id, driver: d, vehicles: fleetRows([d], vehicles)[0]?.vehicles ?? [] })), ...referrals.map(r => ({ key: `ref-${r.driver_id}`, referral: r }))]} rowKey={e => e.key} empty="No authorized drivers yet."
      item={e => e.referral ? { title: e.referral.display_name, pill: <Kind kind="referral" />, sub: 'Partner vehicle', sub2: referralHours(e.referral) } : { title: `${e.driver!.first_name} ${e.driver!.last_name}`, pill: <Kind kind={driverKind(e.driver!.employment_type)} />, sub: (e.vehicles ?? []).map(v => v.name).join(', ') || 'No assigned vehicle', sub2: isOnVacation(e.driver!, today) ? 'Vacation' : availabilitySummary(e.driver!.availability) }}
      detail={e => { const r = e.referral, d = e.driver, a = d ? driverAreaLocation(d.regional_service_areas) : null; const place = r ? { city: r.city, state: r.state ?? null, zip: r.zip ?? null } : { city: a!.city ?? loc.city, state: a!.state ?? (a!.zip ? null : loc.state), zip: a!.zip ?? loc.zip }; const name = r ? r.display_name : `${d!.first_name} ${d!.last_name}`; return <>
        <SplitProfile name={name} sub={r ? 'Referral driver' : `${KIND_LABEL[driverKind(d!.employment_type)]} driver`} pill={<StatusPill status={r ? 'Shared' : cap(d!.status)} />} />
        <SplitGroup title="Assignment"><SplitFacts items={[['Employment type', r ? 'Referral' : KIND_LABEL[driverKind(d!.employment_type)]], ['Status', r ? 'Shared' : cap(d!.status)], ['Assigned vehicles', r ? 'Partner vehicle' : (e.vehicles ?? []).map(v => v.name).join(', ') || '—']]} /></SplitGroup>
        <SplitGroup title="Location"><SplitFacts items={[['City', place.city || '—'], ['State', place.state || '—'], ['ZIP', place.zip || '—']]} /></SplitGroup>
        <SplitGroup title="Availability">{r ? <p className="ds-body font-semibold">{referralHours(r)}</p> : isOnVacation(d!, today) ? <StatusPill tone="yellow" status={d!.vacation_end && d!.vacation_end < "2099-01-01" ? `Vacation through ${d!.vacation_end.slice(0, 10)}` : "Vacation"} /> : <p className="ds-body font-semibold">{availabilitySummary(d!.availability)}</p>}</SplitGroup>
      </>; }} /></section>;
}

function RoutePreparation() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  return <section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">Route preparation</h2><div className="portal-business-body space-y-4"><div className="max-w-xs"><DsField label="Schedule date">{p => <DsInput {...p} type="date" value={date} onChange={e => setDate(e.target.value)} />}</DsField></div><ScheduleEmailPreview selectedDate={date} /></div></section>;
}
