import { useMemo, useState } from "react";
import { formatUsDate, formatUsTime, partialAddress, pendingBadge } from '@/lib/trip-form-rules';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { listReservationsByState, updateTripStatus } from "@/lib/trips.functions";
import { SavedTripsPanel, type TripDraft } from "@/components/dashboard/SavedTripsPanel";
import { RESV_DND_MIME } from "@/components/dashboard/ScheduleCalendarPanel";
import { downloadCms1500 } from "@/lib/cms-form";
import { formatMinutes } from "@/components/maps/RoutePreview";
import { ReservationReviewDialog } from "@/components/dashboard/ReservationReviewDialog";
import { listReferralReservations, confirmReferralReservation } from "@/lib/referrals.functions";
import { isTripPaid, WAITING_ON_PAYMENT_LABEL, WAITING_ON_PAYMENT_NOTE } from "@/lib/payment-gate";
import { usePortalPreview, usePortalMutation, usePortalQuery, previewBlocked } from "@/components/portal/preview-data";
import { ShareTripControl } from '@/components/portal/TripNetwork';
import { useRequestDetails } from '@/components/portal/request-detail-context';
import {matchesReservationCategory,reservationCategory,type ReservationCategory} from '@/lib/provider-reservation-groups';
import {CopyProviderTrip} from '@/components/portal/CopyProviderTrip';
import {ContractorAssignment} from '@/components/portal/ContractorAssignment';



type Row = {
  id: string;
  status: string;
  pickup_address: string;
  pickup_address_details?: string | null;
  pickup_city: string | null;
  dropoff_address: string;
  dropoff_city: string | null;
  pickup_date: string;
  pickup_time: string;
  appointment_time: string | null;
  return_pickup_time: string | null;
  return_dropoff_time: string | null;
  return_date: string | null;
  round_trip: boolean | null;
  trip_type: string | null;
  transport_type: string | null;
  dispatch_source: string | null;
  requester_user_id: string | null;
  service_level: string | null;
  needs_wheelchair: boolean | null;
  distance_miles: number | null;
  estimated_cost_cents: number | null;
  estimated_duration_seconds: number | null;
  estimated_duration_traffic_seconds: number | null;
  payer: string | null;
  is_medicaid: boolean | null;
  created_at?: string | null;
};

function isMedicaidTrip(r: { is_medicaid?: boolean | null; payer?: string | null }) {
  return !!r.is_medicaid || (!!r.payer && r.payer.toLowerCase().includes("medicaid"));
}

function MedicaidBadge() {
  return (
    <span
      title="Medicaid-funded trip — check credentials & authorization before assigning"
      className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-sm"
    >
      <span aria-hidden>★</span> Medicaid
    </span>
  );
}

function sourceBadge(src: string | null, hasRequester: boolean) {
  const v = (src ?? (hasRequester ? "provider" : "auto")).toLowerCase();
  if (v === "auto")
    return <span className="bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm">My Florida NEMT Auto Match</span>;
  if (v === "provider")
    return <span className="bg-accent/15 text-accent text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm">Provider Submitted</span>;
  if (v === "facility")
    return <span className="bg-blue-100 text-blue-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm">Facility Submitted</span>;
  return <span className="bg-muted text-muted-foreground text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm">Patient Submitted</span>;
}

function mobilityLabel(r: { transport_type?: string | null; needs_wheelchair?: boolean | null; service_level?: string | null }): string {
  const t = (r.transport_type ?? "").toLowerCase();
  if (t === "stretcher" || (r.service_level ?? "").toLowerCase() === "stretcher") return "Stretcher";
  if (t === "wheelchair" || r.needs_wheelchair) return "Wheelchair";
  return "Ambulatory";
}

function fmtRelative(iso?: string | null): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (isNaN(then)) return "";
  const diff = Math.max(0, Date.now() - then);
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}


// Open-request pool (claiming) intentionally removed in Pass 3C: providers see only offered/assigned trips.


/**
 * Reservations panel — three lifecycle sections:
 *   • Unconfirmed  — newly created, awaiting approval/payment/assignment
 *   • Booked       — confirmed & assigned, still upcoming
 *   • Past         — scheduled time has elapsed but not completed, or canceled
 *
 * Completed trips move straight into Trip History (permanent record).
 * A DB trigger plus a 5-minute recompute keep `reservation_state` in sync —
 * one source of truth shared by the Admin, Dispatch, and Provider portals.
 */
type ResvState = "unconfirmed" | "booked" | "past" | "canceled";
type ResvSection = ResvState | "drafts";
type Scope = "requester" | "provider" | "ops";
type AssignFilter = "all" | "assigned" | "unassigned";

const STATE_META: Record<ResvState, { label: string; blurb: string }> = {
  unconfirmed: {
    label: "Unconfirmed",
    blurb: "Newly created trips waiting on approval, payment, provider assignment, or dispatch review.",
  },
  booked: {
    label: "Booked",
    blurb: "Confirmed and assigned reservations whose pickup time is still ahead.",
  },
  past: {
    label: "Past",
    blurb: "Reservations whose scheduled time has passed but that aren't completed yet. Still editable — mark them completed here and they move to Trip History.",
  },
  canceled: {
    label: "Canceled",
    blurb: "Trips you canceled or that were declined. Kept here for reference — you can still review or duplicate them.",
  },
};

const CANCELED_STATUSES = new Set<string>(RESERVATION_CANCELED_STATUSES);
import { RESERVATION_CANCELED_STATUSES, reservationQueryKey } from "@/lib/reservation-buckets";

/** A referral this provider accepted in the Referrals tab, still awaiting their confirmation. */
function isPendingReferralReservation(r: any, userId: string) {
  return (
    r?.referral_status === "accepted" &&
    r?.assigned_provider_id === userId &&
    ["accepted", "assigned"].includes(String(r?.status ?? "").toLowerCase())
  );
}

/**
 * Referral Reservations — approved referrals only. The provider confirms here
 * (no invoice is sent) and the trip moves onto the Schedule Board.
 */
export function ReferralReservationsSection({ userId }: { userId: string }) {
  const openDetails = useRequestDetails();
  const preview = usePortalPreview();
  const qc = useQueryClient();
  const listFn = useServerFn(listReferralReservations);
  const confirmFn = useServerFn(confirmReferralReservation);
  const [busyId, setBusyId] = useState<string | null>(null);

  const q = usePortalQuery({
    queryKey: ["referral-reservations", userId],
    queryFn: () => listFn(),
  });

  async function confirm(id: string) {
    if (preview.active) { previewBlocked(); return; }
    setBusyId(id);
    try {
      await confirmFn({ data: { trip_id: id } });
      toast.success("Referral confirmed — added to your Schedule Board");
      qc.invalidateQueries({ queryKey: ["referral-reservations"] });
      qc.invalidateQueries({ queryKey: ["reservations-by-state"] });
      qc.invalidateQueries({ queryKey: ["schedule-board"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not confirm this referral");
    } finally {
      setBusyId(null);
    }
  }

  const rows = (q.data ?? []) as any[];

  return (
    <section className="pt-6 mt-6 border-t border-border space-y-3">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight">Referral Reservations</h2>
        <p className="text-sm text-muted-foreground">
          Referrals you approved in the Referrals tab. Confirm here to place the trip on your Schedule Board — no invoice is sent from this section.
        </p>
      </div>

      {q.isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}
      {q.isError && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-sm p-4 text-sm text-destructive">
          Referral reservations could not be loaded. Please try again.
        </div>
      )}
      {!q.isLoading && !q.isError && rows.length === 0 && (
        <div className="bg-card border border-border rounded-sm p-5 text-sm text-muted-foreground">
          No approved referrals waiting on confirmation. Approve a referral in the Referrals tab and it will appear here.
        </div>
      )}

      <div className="space-y-3">
        {rows.map((r) => {
          const medicaid = isMedicaidTrip({ is_medicaid: r.is_medicaid_patient, payer: r.payer });
          return (
            <div
              key={r.id}
              tabIndex={0} role="button" aria-label="Open reservation details"
              onClick={e => { if (!(e.target as HTMLElement).closest('button')) openDetails({ kind: 'trip', id: r.id }); }}
              onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetails({ kind: 'trip', id: r.id }); } }}
              className={`rounded-sm p-4 flex items-start justify-between gap-3 flex-wrap border ${
                medicaid ? "bg-amber-50 border-amber-300 border-l-4" : "bg-card border-border"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="bg-violet-100 text-violet-800 text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm">
                    Approved Referral
                  </span>
                  {medicaid && <MedicaidBadge />}
                  <span className="bg-muted text-foreground text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm">{r.status}</span>
                </div>
                <div className="font-extrabold">
                  {r.patient_first_name} {r.patient_last_name}
                </div>
                <div className="text-xs text-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <span className="font-bold uppercase tracking-wide text-muted-foreground">Date:</span> {r.pickup_date}
                  </span>
                  <span>
                    <span className="font-bold uppercase tracking-wide text-muted-foreground">Pickup:</span> {r.pickup_time || "—"}
                  </span>
                  <span>
                    <span className="font-bold uppercase tracking-wide text-muted-foreground">Appointment:</span> {r.appointment_time || "—"}
                  </span>
                </div>
                <div className="text-sm text-muted-foreground mt-1">
                  {r.pickup_address}
                  {r.pickup_city ? `, ${r.pickup_city}` : ""} → {r.dropoff_address}
                  {r.dropoff_city ? `, ${r.dropoff_city}` : ""}
                </div>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => confirm(r.id)}
                  disabled={busyId === r.id}
                  className="text-xs font-bold bg-primary text-primary-foreground px-3 py-2 rounded-sm hover:bg-primary/90 disabled:opacity-50"
                  title="Confirm this referral and add it to the Schedule Board"
                >
                  {busyId === r.id ? "Confirming…" : "Confirm & Add to Schedule"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}




export function ReservationsPanel({
  userId,
  scope = "provider",
  onResumeDraft,
  hideReferrals = false,
  selectedState,
  hideLifecycleTabs = false,
  category, workspaceId, hideScheduling = false, compact = false,
}: {
  hideScheduling?: boolean;
  /** Compact summary rows; full authorized details load only in the popup. */
  compact?: boolean;
  userId: string;
  scope?: Scope;
  onResumeDraft?: (draft: TripDraft) => void;
  hideReferrals?: boolean;
  selectedState?: ResvState;
  hideLifecycleTabs?: boolean;
  category?: ReservationCategory | "referrals"; workspaceId?:string;
}) {
  const preview = usePortalPreview();
  const openDetails = useRequestDetails();
  const [section, setSection] = useState<ResvSection>("unconfirmed");
  const state: ResvState = selectedState ?? (section === "drafts" ? "unconfirmed" : section);
  const qc = useQueryClient();
  const cancelTripFn = useServerFn(updateTripStatus);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  async function cancelReservation(id: string) {
    if (preview.active) { previewBlocked(); return; }
    const reason = prompt("Cancel this reservation? Add an optional reason:", "");
    if (reason === null) return;
    setCancelingId(id);
    try {
      await cancelTripFn({ data: { trip_id: id, status: "canceled", reason: reason || null } });
      toast.success("Reservation canceled — moved to the Canceled section");
      qc.invalidateQueries({ queryKey: ["reservations-by-state"] });
      qc.invalidateQueries({ queryKey: ["my-trips"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Could not cancel this reservation");
    } finally {
      setCancelingId(null);
    }
  }
  const [assignFilter, setAssignFilter] = useState<AssignFilter>("all");
  const [payerFilter, setPayerFilter] = useState<"all" | "medicaid">("all");
  const [search, setSearch] = useState("");
  const [reviewing, setReviewing] = useState<any | null>(null);
  const fn = useServerFn(listReservationsByState);


  // Counts across all three buckets so the tab pill shows totals.
  const counts = usePortalQuery({
    queryKey: ["reservations-by-state", "counts", scope, userId],
    queryFn: async () => {
      const [u, b, p, c] = await Promise.all([
        fn({ data: { state: "unconfirmed", scope } }),
        fn({ data: { state: "booked", scope } }),
        fn({ data: { state: "past", scope } }),
        fn({ data: { state: "past", scope, canceled: true } }),
      ]);
      const canceled = c;
      return {
        unconfirmed: u.length,
        booked: b.length,
        past: p.length,
        canceled: canceled.length,
      };
    },
  });

  const q = usePortalQuery({
    queryKey: reservationQueryKey(state, scope, userId, !!category),
    queryFn: () => fn({ data: { state: state === "canceled" ? "past" : state, scope,organized:!!category,canceled:state==="canceled" } }),
  });
  const provider = usePortalQuery({
    queryKey: ["provider-profile-cms", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("member_profiles")
        .select("company_name, npi, city, phone")
        .eq("user_id", userId)
        .maybeSingle();
      return data;
    },
  });

  // "Canceled" is carved out of the Past bucket so canceled trips live in
  // their own section and stay accessible later.
  const allRows = ((q.data ?? []) as any[]).filter((r) => {
    if(category && state==="unconfirmed" && r.network_distribution_id && r.network_provider_workspace_id)return false;
    const canceled = CANCELED_STATUSES.has(String(r.status ?? "").toLowerCase());
    return state === "canceled" ? canceled : !canceled;
  });
  const rows = useMemo(() => allRows.filter((r) => {
    // Approved referrals live in their own Referral Reservations section below.
    if (!category && isPendingReferralReservation(r, userId)) return false;
    if(category && !matchesReservationCategory(r,category,workspaceId??'',userId))return false;
    // Trips routed to this provider that aren't paid yet stay in the Referrals
    // tab as "Waiting on Payment" — they appear here only after payment.
    if (
      !category && scope === "provider" &&
      r.assigned_provider_id === userId &&
      r.requester_user_id !== userId &&
      !isTripPaid(r) &&
      !CANCELED_STATUSES.has(String(r.status ?? "").toLowerCase())
    ) return false;
    if (assignFilter === "assigned" && !r.assigned_driver_id) return false;
    if (assignFilter === "unassigned" && r.assigned_driver_id) return false;
    if (payerFilter === "medicaid" && !isMedicaidTrip(r)) return false;
    if (search) {
      const s = search.toLowerCase();
      const hay = `${r.patient_first_name ?? ""} ${r.patient_last_name ?? ""} ${r.pickup_city ?? ""} ${r.dropoff_city ?? ""}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  }), [allRows, assignFilter, payerFilter, search, userId, scope,category,workspaceId]);


  const grouped = rows.reduce<Record<string, any[]>>((acc, r) => {
    (acc[r.pickup_date] ||= []).push(r);
    return acc;
  }, {});
  const dates = Object.keys(grouped).sort((a, b) =>
    state === "past" ? b.localeCompare(a) : a.localeCompare(b),
  );

  const meta = STATE_META[state];

  return (
    <div className="space-y-4">
      {!hideLifecycleTabs && <div>
        <h2 className="text-xl font-extrabold tracking-tight">Reservations</h2>
        <p className="text-sm text-muted-foreground">
          Create Trip → Unconfirmed → Booked → Past (time elapsed) → Completed (Trip History).
        </p>
      </div>}

      {/* Three lifecycle sections */}
      {!hideLifecycleTabs && <div className="inline-flex bg-card border border-border rounded-sm p-1 flex-wrap">
        {(["unconfirmed", "booked", "past", "canceled"] as ResvState[]).map((s) => {
          const c = (counts.data as any)?.[s];
          const active = section === s;
          return (
            <button
              key={s}
              onClick={() => setSection(s)}
              className={`text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-sm inline-flex items-center gap-2 ${
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {STATE_META[s].label}
              {typeof c === "number" && (
                <span className={`inline-flex items-center justify-center min-w-[1.25rem] px-1 py-0.5 rounded-sm text-[10px] font-mono ${
                  active ? "bg-primary-foreground/20" : "bg-muted text-foreground"
                }`}>{c}</span>
              )}
            </button>
          );
        })}
        {onResumeDraft && (
          <button
            onClick={() => setSection("drafts")}
            className={`text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-sm ${
              section === "drafts" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            Drafts
          </button>
        )}
      </div>}

      {section === "drafts" && onResumeDraft ? (
        <SavedTripsPanel variant="drafts" onResume={onResumeDraft} />
      ) : (<>

      {!compact && <p className="text-xs text-muted-foreground">{meta.blurb}</p>}

      <div className="portal-filter-grid">
        {!hideScheduling && <select
          value={assignFilter}
          onChange={(e) => setAssignFilter(e.target.value as AssignFilter)}
          className="text-xs font-bold uppercase tracking-wider bg-card border border-border rounded-sm px-3 py-2"
          aria-label="Filter by driver assignment"
        >
          <option value="all">All driver assignments</option>
          <option value="assigned">Driver assigned</option>
          <option value="unassigned">Unassigned</option>
        </select>}

        <select
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value as "all" | "medicaid")}
          className="text-xs font-bold uppercase tracking-wider bg-card border border-border rounded-sm px-3 py-2"
          aria-label="Filter by payer"
        >
          <option value="all">All payers</option>
          <option value="medicaid">Medicaid only</option>
        </select>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search patient or city…"
          className="text-xs bg-card border border-border rounded-sm px-3 py-2 min-w-0 w-full"
        />

        <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground self-center">
          {rows.length} of {allRows.length}
        </div>
      </div>

      {q.isLoading && <div className="text-sm text-muted-foreground">Loading…</div>}
      {!q.isLoading && rows.length === 0 && (
        <div className={compact ? "ds-support py-2 text-ds-muted" : "bg-card border border-border rounded-sm p-5 text-sm text-muted-foreground"}>
          {state === "unconfirmed"
            ? "No unconfirmed reservations. New trips will show up here first."
            : state === "booked"
            ? "No booked reservations yet. Confirmed & assigned trips appear here."
            : state === "canceled"
            ? "No canceled reservations."
            : "Nothing past due. Reservations move here once their pickup time passes, until they're completed."}
        </div>
      )}

      <div className={compact ? "space-y-3" : "space-y-6"}>
        {dates.map((date) => (
          <div key={date}>
            {!compact && <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
              {new Date(date + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric" })}
              <span className="ml-2 text-foreground">· {grouped[date].length} trip{grouped[date].length === 1 ? "" : "s"}</span>
            </div>}
            <div className={compact ? "" : "space-y-3"}>
              {grouped[date].map((r: any) => {
                const medicaid = isMedicaidTrip(r);
                const onDownloadCms = () => {
                  const p = provider.data;
                  downloadCms1500({
                    claim_id: r.id.slice(0, 8),
                    service_date: r.pickup_date,
                    patient_first_name: r.patient_first_name,
                    patient_last_name: r.patient_last_name,
                    patient_date_of_birth: r.patient_date_of_birth,
                    patient_gender: r.patient_gender,
                    patient_phone: r.patient_phone,
                    payer: r.payer,
                    medicaid_number: r.medicaid_number,
                    medicaid_plan: r.medicaid_plan,
                    authorization_number: r.authorization_number,
                    diagnosis_code: r.diagnosis_code,
                    provider_company: p?.company_name,
                    provider_npi: p?.npi,
                    provider_city: p?.city,
                    provider_phone: p?.phone,
                    service_level: r.service_level,
                    transport_type: r.transport_type,
                    round_trip: r.round_trip,
                    distance_miles: r.distance_miles,
                    charge_cents: r.estimated_cost_cents,
                    pickup_address: r.pickup_address,
                    pickup_city: r.pickup_city,
                    pickup_zip: r.pickup_zip,
                    pickup_time: r.pickup_time,
                    dropoff_address: r.dropoff_address,
                    dropoff_city: r.dropoff_city,
                    dropoff_zip: r.dropoff_zip,
                    appointment_time: r.appointment_time,
                  });
                  if (!p) toast.info("CMS form downloaded — add your NPI & business info in Account to auto-fill provider block 33.");
                };
                if (compact) {
                  const direction = reservationCategory(r, workspaceId ?? '', userId);
                  const badge = state === "unconfirmed" ? pendingBadge({ kind: 'trip', requester_user_id: r.requester_user_id, created_by: r.created_by }, userId) : STATE_META[state].label;
                  return (
                  <div key={r.id} data-compact-trip className="trip-compact-row" tabIndex={0} role="button" aria-label={`Open trip details for ${r.patient_first_name ?? ''} ${r.patient_last_name ?? ''}`}
                    onClick={e => { if (!(e.target as HTMLElement).closest('button,a')) openDetails({ kind: 'trip', id: r.id }); }}
                    onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetails({ kind: 'trip', id: r.id }); } }}>
                    <div className="min-w-0">
                      <div className="trip-card-heading"><span className="ds-label text-ds-primary">{r.patient_first_name} {r.patient_last_name}</span><div className="trip-card-badges"><span data-trip-badge={state === 'unconfirmed' ? 'Unconfirmed' : badge} className={`trip-mini-badge ${state === 'unconfirmed' ? 'ds-status-yellow' : 'bg-ds-sky text-ds-primary'}`}>{badge}</span>{category && direction !== 'owned' && <span data-trip-badge={direction === 'sent' ? 'Sent' : 'Received'} className="trip-mini-badge bg-ds-sky text-ds-primary">{direction === 'sent' ? 'Sent' : 'Received'}</span>}{medicaid && <MedicaidBadge />}{category && direction !== 'owned' && !isTripPaid(r) && <span className="trip-mini-badge ds-status-yellow">Waiting on Payment</span>}</div></div>
                      <p className="ds-support trip-card-date">{formatUsDate(r.pickup_date)}{r.pickup_time ? ` · ${formatUsTime(String(r.pickup_time))}` : ''}</p>
                      <p className="ds-support trip-card-route">{partialAddress(r.pickup_city, r.pickup_address)} → {partialAddress(r.dropoff_city, r.dropoff_address)}</p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {(scope === 'provider' || scope === 'ops') && (state === 'unconfirmed' || state === 'booked') && <button type="button" onClick={() => setReviewing(r)} className="trip-compact-action">{state === 'unconfirmed' ? 'Review' : 'Manage'}</button>}
                      {scope === 'provider' && r.can_share_network && <ShareTripControl tripId={r.id} />}
                      {workspaceId && state !== 'unconfirmed' && <CopyProviderTrip workspaceId={workspaceId} tripId={r.id}/>}
                    </div>
                  </div>);
                }
                return (
                <div
                  key={r.id}
                  tabIndex={0} role="button" aria-label="Open trip details"
                  onClick={e => { if (!(e.target as HTMLElement).closest('button,a,input,select')) openDetails({ kind: 'trip', id: r.id }); }}
                  onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetails({ kind: 'trip', id: r.id }); } }}
                  draggable={state === "booked" && !hideScheduling}
                  onDragStart={(e) => { if (state === "booked") { e.dataTransfer.setData(RESV_DND_MIME, r.id); e.dataTransfer.effectAllowed = "move"; } }}
                  className={`rounded-sm p-4 flex items-start justify-between gap-3 flex-wrap border ${
                    state === "booked" && !hideScheduling ? "cursor-grab active:cursor-grabbing" : ""
                  } ${medicaid ? "bg-amber-50 border-amber-300 border-l-4" : "bg-card border-border"}`}
                  title={state === "booked" && !hideScheduling ? "Drag onto the Schedule tab to (re)assign a driver and time" : undefined}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm ${
                        state === "unconfirmed" ? "bg-amber-100 text-amber-800"
                        : state === "booked" ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                      }`}>{r.status}</span>
                      {medicaid && <MedicaidBadge />}
                      {r.scheduled_start_time && (
                        <span className="bg-primary/10 text-primary text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm">
                          Sched {String(r.scheduled_start_time).slice(0,5)}
                        </span>
                      )}
                      {hideScheduling ? null : r.assigned_driver_id ? (
                        <span className="bg-muted text-foreground text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm">Driver assigned</span>
                      ) : (
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm">Unassigned</span>
                      )}
                      {state === "booked" && (r as any).priority_offer_accepted_at && (
                        <span
                          className="bg-violet-100 text-violet-800 text-[10px] font-bold uppercase px-2 py-0.5 rounded-sm"
                          title={`Referral accepted ${new Date((r as any).priority_offer_accepted_at).toLocaleString()}`}
                        >
                          Promoted from Referral · {new Date((r as any).priority_offer_accepted_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                        </span>
                      )}
                    </div>
                    <div className="font-extrabold">{r.patient_first_name} {r.patient_last_name}</div>
                    <div className="text-xs text-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span><span className="font-bold uppercase tracking-wide text-muted-foreground">Pickup:</span> {r.pickup_time || "—"}</span>
                      <span><span className="font-bold uppercase tracking-wide text-muted-foreground">Appointment:</span> {r.appointment_time || "—"}</span>
                      {medicaid && r.medicaid_number && (
                        <span><span className="font-bold uppercase tracking-wide text-muted-foreground">Medicaid #:</span> {r.medicaid_number}</span>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">
                      <div>{r.pickup_address}{r.pickup_city ? `, ${r.pickup_city}` : ""} → {r.dropoff_address}{r.dropoff_city ? `, ${r.dropoff_city}` : ""}</div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    {workspaceId && state!=="unconfirmed" && <CopyProviderTrip workspaceId={workspaceId} tripId={r.id}/>}
                    {category && !isTripPaid(r) && <span className="ds-caption">Waiting on Payment / Needs Confirmation</span>}
                    <button type="button" onClick={() => openDetails({ kind: 'trip', id: r.id })} className="text-xs font-bold border border-border px-3 py-2 rounded-sm hover:bg-muted text-center">View details</button>
                    {(scope === 'provider' || scope === 'ops') && <button type="button" onClick={() => setReviewing(r)} className="text-xs font-bold border border-border px-3 py-2 rounded-sm hover:bg-muted text-center">Manage reservation</button>}
                    {scope==='provider'&&!hideScheduling&&<ContractorAssignment tripId={r.id} service={r.transport_type}/>}
                    {scope==='provider' && r.can_share_network && <ShareTripControl tripId={r.id} />}
                    {(state === "unconfirmed" || state === "booked") && (
                      <button
                        type="button"
                        onClick={() => cancelReservation(r.id)}
                        disabled={cancelingId === r.id}
                        className="text-xs font-bold border border-destructive/40 text-destructive px-3 py-2 rounded-sm hover:bg-destructive/10 disabled:opacity-50"
                        title="Cancel this trip — it moves to the Canceled section and stays available for reference"
                      >
                        {cancelingId === r.id ? "Canceling…" : "Cancel trip"}
                      </button>
                    )}
                    {scope !== "requester" && (
                      <button
                        type="button"
                        onClick={onDownloadCms}
                        className="text-xs font-bold bg-primary text-primary-foreground px-3 py-2 rounded-sm hover:bg-primary/90"
                        title="Generate a CMS-1500 claim form pre-filled with trip, patient, and provider data"
                      >
                        Download CMS-1500
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      </>)}

      {scope === "provider" && !hideReferrals && <ReferralReservationsSection userId={userId} />}

      {reviewing && (
        <ReservationReviewDialog
          row={reviewing}
          open={!!reviewing}
          onOpenChange={(v) => { if (!v) setReviewing(null); }}
          canApprove={scope === "provider" || scope === "ops"}
        />
      )}
    </div>
  );
}

