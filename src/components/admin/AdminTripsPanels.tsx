import { StatusPill } from "@/components/ds/status";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listAllTripsAdmin, listAllReservationsAdmin } from "@/lib/admin-trips.functions";
import { AdminReservationDetailModal } from "./AdminReservationDetailModal";


import {RecordTable} from '@/components/portal/RecordTable';
import {legColumns} from '@/lib/leg-columns';
import {useLegClock} from '@/components/portal/use-leg-clock';
import {tripLegTableRows,type TripLegTableRow} from '@/lib/trip-table-legs';

const STATUS_OPTIONS = ["all", "pending", "assigned", "in_progress", "completed", "canceled", "no_show"];

function StatusBadge({ status }: { status: string | null | undefined }) {
  return <StatusPill status={status ?? "unknown"} />;
}

export function AdminTripsPanel() {
  const clock = useLegClock();
  const fetch = useServerFn(listAllTripsAdmin);
  const [status, setStatus] = useState("all");
  const q = useQuery({
    queryKey: ["admin-trips", status],
    queryFn: () => fetch({ data: { status } }),
  });

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-sm p-4 flex flex-wrap gap-3 items-center">
        <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Status</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}
          className="border border-border rounded-sm px-3 py-2 bg-background text-sm">
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        <span className="text-xs text-muted-foreground ml-auto">{q.data?.length ?? 0} trips</span>
      </div>

      <div className="bg-card border border-border rounded-sm overflow-x-auto">
        <RecordTable<TripLegTableRow<any>> tableId="admin-trips" rows={(q.data ?? []).flatMap((t:any)=>tripLegTableRows(t,t.schedule_legs??[]))} rowKey={r=>r.id} empty={q.isLoading?'Loading trips…':q.error?(q.error as Error).message:'No trips found.'} columns={[
          {id:'id',label:'Trip ID',render:r=>r.first?r.booking.display_id ?? r.booking.id.slice(0,8):''},
          {id:'patient',label:'Patient',width:240,render:r=>r.first?`${r.booking.patient_first_name} ${r.booking.patient_last_name}`:''},
          ...legColumns<TripLegTableRow<any>>(r=>r.view,{clock,parts:['city','zip'],hideable:false,sortable:false}),
          {id:'original',label:'Original provider',width:250,hideable:true,render:r=>r.first?r.booking.original_provider_name ?? '—':''},
          {id:'assigned',label:'Assigned provider',width:250,render:r=>r.first?r.booking.assigned_provider_name ?? 'Unassigned':''},
          {id:'source',label:'Source',hideable:true,render:r=>r.first?r.booking.source ?? '—':''},
          {id:'status',label:'Status',width:230,minWidth:210,wrap:true,render:r=>r.first?<StatusBadge status={r.booking.status}/>:''},
          {id:'payment',label:'Payment',width:230,minWidth:210,wrap:true,render:r=>r.first?<StatusBadge status={r.booking.payment_status}/>:''},
          {id:'charge',label:'Charge',render:r=>r.first?fmtUsd(r.booking.cost_total,false):''},
          {id:'referral',label:'Referral fee',hideable:true,render:r=>r.first?fmtUsd(r.booking.referral_fee_cents,true):''},
          {id:'fee',label:'Platform fee',hideable:true,render:r=>r.first?fmtUsd(r.booking.platform_fee_cents,true):''},
          {id:'net',label:'Provider net',render:r=>r.first?fmtUsd(r.booking.provider_payout_cents,true):''},
        ]}/>

      </div>
    </div>
  );
}

function fmtUsd(v: number | null | undefined, isCents: boolean): string {
  if (v == null) return "—";
  const n = isCents ? Number(v) / 100 : Number(v);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}


type ResvState = "unconfirmed" | "booked" | "past" | "history";
const RESV_TABS: { id: ResvState; label: string; blurb: string }[] = [
  { id: "unconfirmed", label: "Unconfirmed", blurb: "New reservations awaiting approval, payment, provider assignment, or dispatch review." },
  { id: "booked", label: "Booked", blurb: "Confirmed and assigned reservations ready to be completed." },
  { id: "past", label: "Past", blurb: "Completed or canceled reservations from the last 30 days." },
  { id: "history", label: "Trip History", blurb: "Permanent record of completed reservations older than 30 days." },
];

export function AdminReservationsPanel() {
  const clock = useLegClock();
  const fetch = useServerFn(listAllReservationsAdmin);
  const [state, setState] = useState<ResvState>("unconfirmed");
  const [status, setStatus] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["admin-reservations", state, status],
    queryFn: () => fetch({ data: { reservation_state: state, status } }),
  });

  const counts = useQuery({
    queryKey: ["admin-reservations", "counts"],
    queryFn: async () => {
      const [u, b, p, h] = await Promise.all([
        fetch({ data: { reservation_state: "unconfirmed" } }),
        fetch({ data: { reservation_state: "booked" } }),
        fetch({ data: { reservation_state: "past" } }),
        fetch({ data: { reservation_state: "history" } }),
      ]);
      return { unconfirmed: u.length, booked: b.length, past: p.length, history: h.length };
    },
  });

  const meta = RESV_TABS.find((t) => t.id === state) ?? RESV_TABS[0];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight">Reservations</h2>
        <p className="text-xs text-muted-foreground">
          Lifecycle: Create Trip → Unconfirmed → Booked → Completed (Trip History). Single source of truth per reservation.
        </p>
      </div>

      <div className="inline-flex bg-card border border-border rounded-sm p-1 flex-wrap">
        {RESV_TABS.map((t) => {
          const c = counts.data?.[t.id];
          const active = state === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setState(t.id)}
              className={`text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-sm inline-flex items-center gap-2 ${
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {t.label}
              {typeof c === "number" && (
                <span className={`inline-flex items-center justify-center min-w-[1.25rem] px-1 py-0.5 rounded-sm text-[10px] font-mono ${
                  active ? "bg-primary-foreground/20" : "bg-muted text-foreground"
                }`}>{c}</span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">{meta?.blurb}</p>

      <div className="bg-card border border-border rounded-sm p-4 flex flex-wrap gap-3 items-center">
        <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Status</label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}
          className="border border-border rounded-sm px-3 py-2 bg-background text-sm">
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
        </select>
        <span className="text-xs text-muted-foreground ml-auto">{q.data?.length ?? 0} reservations</span>
      </div>

      <div className="bg-card border border-border rounded-sm overflow-x-auto">
        <RecordTable<TripLegTableRow<any>> tableId="admin-reservations" rows={(q.data ?? []).flatMap((r:any)=>tripLegTableRows(r,r.schedule_legs??[]))} rowKey={r=>r.id} onRowClick={r=>setOpenId(r.booking.id)} rowLabel={r=>`Open reservation ${r.booking.id.slice(0,8)}`} empty={q.isLoading?'Loading reservations…':q.error?(q.error as Error).message:'No reservations in this bucket.'} columns={[
          {id:'patient',label:'Patient',width:240,render:r=>r.first?`${r.booking.patient_first_name} ${r.booking.patient_last_name}`:''},
          ...legColumns<TripLegTableRow<any>>(r=>r.view,{clock,parts:['city','zip'],hideable:false,sortable:false}),
          {id:'type',label:'Type',render:r=>r.first?r.booking.transport_type ?? '—':''},
          {id:'status',label:'Status',minWidth:210,width:230,wrap:true,render:r=>r.first?<StatusBadge status={r.booking.status}/>:''},
          {id:'assigned',label:'Assigned',render:r=>r.first?r.booking.assigned_provider_id?'Yes':'—':''},
          {id:'created',label:'Created',hideable:true,render:r=>r.first?r.booking.created_at?new Date(r.booking.created_at).toLocaleDateString():'—':''},
        ]}/>

      </div>

      {openId && (
        <AdminReservationDetailModal reservationId={openId} onClose={() => setOpenId(null)} />
      )}
    </div>
  );
}


