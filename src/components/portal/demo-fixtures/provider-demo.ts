/**
 * PROVIDER DEMO FIXTURES — Master Admin Provider Preview only.
 *
 * Synthetic, in-memory data for invented Florida businesses. Never written to
 * any table, never read by live (non-preview) queries, never counted.
 *
 * SINGLE REMOVAL POINT: set PROVIDER_DEMO_ENABLED to false (or delete this
 * file and its one import in preview-data.tsx) to remove every provider demo.
 */
import { scheduleDemoTrips, scheduleRangeDemoTrips, scheduleRangeDemoLegs } from "./schedule-demo";
import type { SettlementRow } from "@/lib/network-settlements.functions";
import type { NetworkOffer, NetworkActivity, OfferSafeDetail, ReferralLeg } from "@/lib/trip-network.functions";
import type { LedgerRow } from "@/lib/provider-ops.functions";
import type { NetworkPaymentRow } from "@/lib/network-payments.functions";

export const PROVIDER_DEMO_ENABLED = true;
export const DEMO_NOTICE = "Preview only — no information was saved, sent or charged.";

const H = 3600e3, D = 86400e3;
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
const day = (offsetDays: number) => iso(offsetDays * D).slice(0, 10);
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const fee = (c: number) => Math.round(c * 0.02);

/* ---------- Fleet ---------- */
export const DEMO_DRIVERS = [
  { id: "preview-driver-1", workspace_id: "preview-ws", mfn_id: "MFN-P-DEMO-DRIVER", credential_status: "Preview evidence — not verified", first_name: "Dana", last_name: "Driverly (Demo)", phone: "(555) 010-0001", email: "dana.demo@example.com", status: "active", employment_type: "employee_w2", pay_type: "hourly", availability: { mode: "weekly", days: {} }, service_capabilities: ["wheelchair"], primary_vehicle_id: "preview-vehicle-1", contractor_pricing: {} },
  { id: "preview-driver-2", workspace_id:'preview-ws', first_name: "Sam", last_name: "Sample (Demo)", phone: "(555) 010-0002", email: "", status: "active", employment_type: "independent_contractor", pay_type: "independent_contractor", availability: { mode: "flexible" }, service_capabilities: ["ambulatory"], primary_vehicle_id: null, contractor_pricing: {} },
  { id: "preview-driver-3", first_name: "Rae", last_name: "Retired (Demo)", phone: "(555) 010-0003", email: "", status: "inactive", employment_type: "employee_w2", pay_type: "hourly", availability: { mode: "flexible" }, service_capabilities: ["ambulatory"], primary_vehicle_id: null, contractor_pricing: {} },
];
export const DEMO_VEHICLES = [
  { id: "preview-vehicle-1", workspace_id:'preview-ws', name: "Van 02 (Demo)", make:'Demo',model:'Accessible Van',model_year:2024,vehicle_category:'wheelchair',vehicle_type:'wheelchair_van',service_capabilities:['wheelchair'],accessibility_equipment:'Demo ramp',masked_vin:'•••••••••••••1234',insurance_expiry:'2027-05-01',evidence_status:'under_review',regional_service_areas:{areas:[{country:'US',state:'FL',countyEquivalent:'Orange',locality:'Orlando',postalCode:'32801',timezone:'America/New_York',region:'central',evidence:'provider_entered'}],crossState:false,radius:null},notes:'Synthetic vehicle history — no real assignments.', plate: "DEMO01", type: "wheelchair", capacity: 4, wheelchair_capacity:2, wheelchair_positions: 2, status: "active", assigned_driver_id: "preview-driver-1" },
  { id: "preview-vehicle-2", name: "Van 05 (Demo)", plate: "DEMO02", type: "ambulatory", capacity: 4, wheelchair_positions: 0, status: "active", assigned_driver_id: null },
];

/* ---------- Earnings ---------- */
export const DEMO_LEDGER: LedgerRow[] = [
  { id: "dl1", date: day(-1), driver: "Dana Driverly (Demo)", employment: "Employee", category: "payment", status: "paid", amountCents: 64000, reference: "Weekly pay DEMO" },
  { id: "dl2", date: day(-2), driver: "Sam Sample (Demo)", employment: "Contractor", category: "payment", status: "pending", amountCents: 41250, reference: "Contractor run DEMO" },
  { id: "dl3", date: day(-3), driver: "Dana Driverly (Demo)", employment: "Employee", category: "adjustment", status: "recorded", amountCents: 2500, reference: "Wait-time bonus DEMO" },
  { id: "dl4", date: day(-4), driver: "Sam Sample (Demo)", employment: "Contractor", category: "payment", status: "failed", amountCents: 18000, reference: "Returned payment DEMO" },
];
export function demoLedger(f: { start: string; end: string; driverId: string; category: string; status: string }) {
  const rows = DEMO_LEDGER.filter((r) => r.date >= f.start && r.date <= f.end && (f.category === "all" || r.category === f.category) && (f.status === "all" || r.status === f.status)
    && (!f.driverId || r.driver.startsWith(f.driverId === "preview-driver-1" ? "Dana" : "Sam")));
  return {
    rows,
    totals: { adjustmentsCents: rows.filter((r) => r.category === "adjustment").reduce((s, r) => s + r.amountCents, 0), paymentsCents: rows.filter((r) => r.category === "payment").reduce((s, r) => s + r.amountCents, 0) },
    workspaceMfn: "MFN-A-DEMO00",
    drivers: [{ id: "preview-driver-1", name: "Dana Driverly (Demo)" }, { id: "preview-driver-2", name: "Sam Sample (Demo)" }],
  };
}
const DRIVER_EARNINGS = { trips: { completed_count: 18, pickup_legs: 22, total_miles: 412, wait_minutes: 95, canceled_count: 1, worked_hours: 38, worked_days: 5 }, pay_type: "hourly", lines: [], gross_cents: 98000, adjustments_cents: 2500, amount_paid_cents: 64000, outstanding_cents: 36500, adjustments: [], payments: [] };
const DEMO_TRIP_EARNINGS = [
  { id: 'demo-leg-w2:w2', tripId: uuid(51), reference: 'MFN-T-DEMO51', payee: 'Dana Driverly (Demo)', driverId: 'preview-driver-1', kind: 'w2', legLabel: 'Outbound', legDate: day(-1), completedAt: iso(-5 * H), amountCents: 12500, paymentStatus: 'Driver balance' },
  { id: 'demo-leg-w9:w9', tripId: uuid(52), reference: 'MFN-T-DEMO52', payee: 'Sam Sample (Demo)', driverId: 'preview-driver-2', kind: 'w9', legLabel: 'Return', legDate: day(-2), completedAt: iso(-8 * H), amountCents: 9500, paymentStatus: 'Driver balance' },
  { id: 'demo-leg-referral:referral', tripId: uuid(53), reference: 'MFN-T-DEMO53', payee: 'Gulfside Rides (Demo)', driverId: null, kind: 'referral', legLabel: 'All referred legs', legDate: day(-3), completedAt: iso(-12 * H), amountCents: 14000, paymentStatus: 'Settlement status' },
];
function demoTripEarnings(f: { start: string; end: string }) { return DEMO_TRIP_EARNINGS.filter(r => r.legDate >= f.start && r.legDate <= f.end); }

/* ---------- Network settlements (one per lifecycle state) ---------- */
function settlement(n: number, o: Partial<SettlementRow> & { payout: number }): SettlementRow {
  const nf = fee(o.payout); const proc = Math.ceil((o.payout + nf + 30) / (1 - 0.029)) - (o.payout + nf);
  return {
    id: uuid(n), mfn_id: `MFN-S-DEMO${String(n).padStart(2, "0")}`, source_mfn_id: `MFN-R-DEMO${n}`, side: "receiver",
    sender_workspace_mfn_id: "MFN-A-DEMO11", receiver_workspace_mfn_id: "MFN-A-DEMO00",
    receiver_payout_cents: o.payout, network_fee_cents: nf, processing_fee_cents: proc, processing_fee_rule: "sandbox_estimate_card",
    sender_total_due_cents: o.payout + nf + proc, currency: "usd", completed_at: iso(-2 * H), review_window_ends_at: null, payment_deadline_at: null,
    payment_succeeded_at: null, verification_tier_snapshot: null, hold_days: null, release_eligible_at: null, dispute_opened_at: null, dispute_resolved_at: null,
    transferred: false, paid_out: false, stripe_environment: "sandbox", state: "under_review", created_at: iso(-3 * D),
    counterparty_name: o.side === "sender" ? "Gulfside Rides (Demo)" : "Bayview Medical Transport (Demo)", counterparty_account_type: "provider", counterparty_organization_type: "transportation_provider",
    counterparty_mfn_id: o.side === "sender" ? (o.receiver_workspace_mfn_id ?? "MFN-A-DEMO12") : "MFN-A-DEMO11",
    accepted_amount_cents: o.payout, posted_amount_cents: o.payout, agreement_kind: "referral", listing_code: null, awarded_legs: [1, 2], settlement_count: 1,
    events: [{ event_type: "referral_accepted", actor_mfn_id: "MFN-P-DEMO01", created_at: iso(-3 * D) }, { event_type: "completion_confirmed", actor_mfn_id: "MFN-P-DEMO02", created_at: iso(-2 * H) }],
    ...o,
  } as SettlementRow;
}
export const DEMO_SETTLEMENTS: SettlementRow[] = [
  settlement(1, { payout: 8500, state: "under_review", review_window_ends_at: iso(22 * H), payment_deadline_at: iso(4 * D) }),
  settlement(2, { payout: 9200, side: "sender", sender_workspace_mfn_id: "MFN-A-DEMO00", receiver_workspace_mfn_id: "MFN-A-DEMO12", state: "under_review", review_window_ends_at: iso(-2 * H), payment_deadline_at: iso(3 * D) }),
  settlement(3, { payout: 12000, state: "held", payment_succeeded_at: iso(-2 * D), verification_tier_snapshot: "verified", hold_days: 10, release_eligible_at: iso(8 * D) }),
  settlement(4, { payout: 15000, state: "held", payment_succeeded_at: iso(-1 * D), verification_tier_snapshot: "super_verified", hold_days: 4, release_eligible_at: iso(3 * D) }),
  settlement(5, { payout: 7800, state: "held", payment_succeeded_at: iso(-11 * D), verification_tier_snapshot: "verified", hold_days: 10, release_eligible_at: iso(-1 * D) }),
  settlement(6, { payout: 6400, state: "held", payment_succeeded_at: iso(-12 * D), verification_tier_snapshot: "verified", hold_days: 10, release_eligible_at: iso(-2 * D), transferred: true, transfer_status: "created", payout_status: "pending" }),
  settlement(7, { payout: 11000, state: "held", payment_succeeded_at: iso(-20 * D), verification_tier_snapshot: "super_verified", hold_days: 4, release_eligible_at: iso(-16 * D), transferred: true, paid_out: true, payout_status: "paid" }),
  settlement(8, { payout: 5600, state: "disputed", dispute_opened_at: iso(-5 * H) }),
  settlement(9, { payout: 4300, state: "failed" }),
  // Approved illustration: $124 return-only accepted as posted, and a poster-confirmed $138 counter for original legs 2 and 4.
  settlement(10, { payout: 12400, state: "pending_completion", completed_at: null, agreement_kind: "posted", listing_code: "MKT-DEMO-01", awarded_legs: [2], created_at: iso(-1 * D) }),
  settlement(11, { payout: 13800, side: "sender", sender_workspace_mfn_id: "MFN-A-DEMO00", receiver_workspace_mfn_id: "MFN-A-DEMO12", state: "pending_completion", completed_at: null, agreement_kind: "counter", posted_amount_cents: 12400, listing_code: "MKT-DEMO-10", awarded_legs: [2, 4], created_at: iso(-1 * D) }),
  // Legacy record with no stored award details.
  settlement(12, { payout: 5200, state: "held", payment_succeeded_at: iso(-30 * D), hold_days: 10, release_eligible_at: iso(-20 * D), created_at: iso(-40 * D), counterparty_name: null, counterparty_account_type: null, counterparty_mfn_id: null, sender_workspace_mfn_id: null, accepted_amount_cents: null, posted_amount_cents: null, awarded_legs: null, settlement_count: null }),
];

export const DEMO_NETWORK_PAYMENTS: NetworkPaymentRow[] = [
  { id: uuid(41), mfn_id: "MFN-R-DEMO41", source_mfn_id: "MFN-A-DEMO11", completed_at: iso(-2 * H), due_at: iso(3 * D), initiated_at: null, paid_at: null, dispute_opened_at: null, dispute_resolved_at: null, state: "awaiting_completion" as never, can_complete: true, can_dispute: false, can_resolve: false },
];

/* ---------- Network offers & distributions ---------- */
const demoAddress = (street: string | null, city: string, zip: string | null = null, unit: string | null = null, accessCode: string | null = null) => ({ street, city, state: 'FL', zip, unit, building: null, accessCode });
const DEMO_RETURN_GENERAL: ReferralLeg = { id: 'demo-return-leg', key: 'return', sequence: 1, number: 2, legCount: 2, date: day(2), pickupTime: '15:30:00', appointmentTime: null, estimatedDropoffTime: '16:20:00', estimatedMiles: null, pickup: demoAddress(null, 'St. Petersburg'), dropoff: demoAddress(null, 'Clearwater') };
const DEMO_RETURN_PRIVATE: ReferralLeg = { ...DEMO_RETURN_GENERAL, pickup: demoAddress('200 Synthetic Clinic', 'St. Petersburg', '33701', 'Suite 4', 'DEMO-ACCESS'), dropoff: demoAddress('100 Synthetic Home', 'Clearwater', '33755') };
const DEMO_MULTI_PRIVATE: ReferralLeg[] = [
  { id: 'demo-multi-leg-2', key: 'stop-0', sequence: 1, number: 2, legCount: 4, date: day(3), pickupTime: '13:00:00', appointmentTime: null, estimatedDropoffTime: '13:45:00', estimatedMiles: null, pickup: demoAddress('300 Synthetic Appointment', 'Tampa', '33602'), dropoff: demoAddress('400 Synthetic Stop', 'Brandon', '33511', 'Suite B') },
  { id: 'demo-multi-leg-4', key: 'stop-2', sequence: 3, number: 4, legCount: 4, date: day(3), pickupTime: '15:10:00', appointmentTime: null, estimatedDropoffTime: '16:00:00', estimatedMiles: null, pickup: demoAddress('500 Synthetic Stop', 'Riverview', '33578'), dropoff: demoAddress('600 Synthetic Destination', 'Lithia', '33547') },
];
const OFFER_IN: NetworkOffer = { id: uuid(21), mfn_id: "MFN-O-DEMO21", distribution_id: uuid(31), source_mfn_id: "MFN-A-DEMO11", service_type: "passenger_transportation", pickup_area: "Clearwater, Pinellas", destination_area: "St. Petersburg, Pinellas", pickup_date: day(2), pickup_time: "09:30:00", trip_type: "round_trip", estimated_miles: 14, amount_cents: 9500, capability: "Wheelchair", expires_at: iso(6 * H), status: "pending", provider_workspace_id: "preview-ws", referral_mode: 'directed', referral_legs: [DEMO_RETURN_GENERAL], original_offer_cents: 9500, transport_type: 'wheelchair' };
const OFFER_COUNTER: NetworkOffer = { ...OFFER_IN, id: uuid(22), mfn_id: "MFN-O-DEMO22", pickup_area: "Tampa, Hillsborough", destination_area: "Brandon, Hillsborough", trip_type: "one_way", estimated_miles: 11, amount_cents: 7200, original_offer_cents: 7200, capability: "Ambulatory", status: "countered", referral_legs: [{ ...DEMO_RETURN_GENERAL, id: 'demo-one-way', key: 'outbound', sequence: 0, number: 1, legCount: 1, date: day(2), pickupTime: '09:30:00', appointmentTime: '10:15:00', pickup: demoAddress(null, 'Tampa'), dropoff: demoAddress(null, 'Brandon') }] };
export const DEMO_OFFERS: NetworkOffer[] = [OFFER_IN, OFFER_COUNTER,
 {...OFFER_IN,id:uuid(23),mfn_id:'MFN-O-DEMO23',expires_at:iso(5*60000)},
 {...OFFER_IN,id:uuid(24),mfn_id:'MFN-O-DEMO24',status:'accepted',referral_legs:[DEMO_RETURN_PRIVATE]},
 {...OFFER_IN,id:uuid(25),mfn_id:'MFN-O-DEMO25',status:'unavailable'},
 {...OFFER_IN,id:uuid(26),mfn_id:'MFN-O-DEMO26',status:'expired',expires_at:iso(-H)},
 {...OFFER_IN,id:uuid(28),mfn_id:'MFN-O-DEMO28',status:'declined',expires_at:iso(-H)},
 {...OFFER_IN,id:uuid(27),mfn_id:'MFN-O-DEMO27',status:'pending'},
];

export const DEMO_ACTIVITY: NetworkActivity[] = [
  { id: uuid(31), mfn_id: "MFN-D-DEMO31", source_mfn_id: "MFN-A-DEMO00", source_business: "Bayshore Mobility Co. (Demo)", receiver_business: 'Gulfside Rides (Demo)', receiver_mfn_id: 'MFN-A-DEMO01', referral_mode: 'directed', trip_type: 'multi_trip', transport_type: 'wheelchair', referral_legs: DEMO_MULTI_PRIVATE, pickup_area: "Largo, Pinellas", destination_area: "Tampa, Hillsborough", pickup_date: day(3), pickup_time: "13:00", capability: "Wheelchair", amount_cents: 11000, expires_at: iso(20 * H), status: "negotiating", current_radius: 20, can_manage: true,
    offers: [{ ...OFFER_COUNTER, id: uuid(32), mfn_id: "MFN-O-DEMO32", wave_id: "w1", status: "countered", amount_cents: 12500, provider_workspace_id: "demo-ws-a" }, { ...OFFER_IN, id: uuid(33), mfn_id: "MFN-O-DEMO33", wave_id: "w1", status: "declined", amount_cents: 11000, provider_workspace_id: "demo-ws-b" }],
    waves: [{ id: "w1", radius_miles: 20, sent_at: iso(-4 * H) }],
    negotiations: [{ id: "n1", offer_id: uuid(32), side: "sender", action: "offered", amount_cents: 11000, business_note: "Weekday afternoon pickup", created_at: iso(-4 * H) }, { id: "n2", offer_id: uuid(32), side: "receiver", action: "countered", amount_cents: 12500, business_note: "Longer wait expected", created_at: iso(-2 * H) }],
    events: [{ id: "e1", event_type: "distribution_created", created_at: iso(-5 * H), actor_mfn_id: "MFN-P-DEMO01" }, { id: "e2", event_type: "wave_sent", created_at: iso(-4 * H), actor_mfn_id: "MFN-P-DEMO01" }] },
  { id: uuid(34), mfn_id: "MFN-D-DEMO34", source_mfn_id: "MFN-A-DEMO00", source_business: "Bayshore Mobility Co. (Demo)", receiver_business: 'Gulfside Rides (Demo)', receiver_mfn_id: 'MFN-A-DEMO01', referral_mode: 'directed', trip_type: 'round_trip', transport_type: 'ambulatory', referral_legs: [DEMO_RETURN_PRIVATE], pickup_area: "Dunedin, Pinellas", destination_area: "Clearwater, Pinellas", pickup_date: day(1), pickup_time: "08:00", capability: "Ambulatory", amount_cents: 6800, expires_at: iso(-1 * H), status: "provider_selected", current_radius: 20, can_manage: false,
    offers: [{ ...OFFER_IN, id: uuid(35), mfn_id: "MFN-O-DEMO35", wave_id: "w2", status: "accepted", amount_cents: 6800, provider_workspace_id: "demo-ws-a" }],
    waves: [{ id: "w2", radius_miles: 20, sent_at: iso(-30 * H) }],
    negotiations: [{ id: "n3", offer_id: uuid(35), side: "receiver", action: "accepted", amount_cents: 6800, business_note: null, created_at: iso(-26 * H) }],
    events: [{ id: "e3", event_type: "offer_accepted", created_at: iso(-26 * H), actor_mfn_id: "MFN-P-DEMO03" }] },
];

export function demoOfferDetail(id: string): OfferSafeDetail {
  const o = [...DEMO_OFFERS, ...DEMO_ACTIVITY.flatMap((a) => a.offers)].find((x) => x.id === id) ?? OFFER_IN;
  const sourceActivity = DEMO_ACTIVITY.find(a => a.offers.some(x => x.id === o.id));
  const source = !!sourceActivity, open = ["pending", "countered", "revised"].includes(o.status);
  const referralLegs = sourceActivity?.referral_legs ?? o.referral_legs;
  return {
    activity_revision:2,can_message:open||o.status==='accepted',pickup_timezone:id===uuid(22)?'America/Chicago':'America/New_York',offer_version:iso(-H),sender_mfn_id:'MFN-A-DEMO01',sender_business:'Bayshore Mobility Co. (Demo)',receiver_business:sourceActivity?.receiver_business??'Sunshine Coast Transport (Demo)',receiver_mfn_id:sourceActivity?.receiver_mfn_id??'MFN-A-DEMO02',match_explanation:[id===uuid(22)?'Region service-area match':'County service-area match','Eligible vehicle and driver','Explicit operating time reviewed'],pilot_reason:id===uuid(27)?'Pilot emergency stop':id===uuid(25)?'Eligibility evidence unavailable':id===uuid(26)?'Assignment rolled back — offer unavailable':undefined,
    offer_mfn_id: o.mfn_id, status: o.status, viewer: source ? 'sender' : 'receiver', distribution_stage_miles: 20, distribution_status: o.status === "accepted" ? "provider_selected" : "offers_sent", referral_mode: 'directed', trip_type: sourceActivity?.trip_type ?? o.trip_type, transport_type: sourceActivity?.transport_type ?? o.transport_type, original_offer_cents: sourceActivity?.amount_cents ?? o.original_offer_cents ?? o.amount_cents, referral_legs: referralLegs,
    stages: [{ radius_miles: 20, sent_at: iso(-4 * H) }],
    versions: [{ side: "source", action: "offered", amount_cents: sourceActivity?.amount_cents ?? o.original_offer_cents ?? o.amount_cents, created_at: iso(-4 * H) }, ...(o.status === "countered" ? [{ side: "provider", action: "countered", amount_cents: o.amount_cents, created_at: iso(-2 * H) }] : [])],
    events: [{ event_type: "offer_sent", created_at: iso(-4 * H) },...(o.status==='accepted'?[{event_type:'provider_selected',created_at:iso(-H)},{event_type:'trip_assignment_reserved',created_at:iso(-H)}]:[])],
    latest_negotiation: o.status === "countered" ? { side: "provider", action: "countered", amount_cents: o.amount_cents, created_at: iso(-2 * H) } : null,
    verification_tier: "super_verified", receiver_payout_cents: o.amount_cents, network_fee_cents: fee(o.amount_cents), processing_fee_rule: "sandbox_estimate_card",
    sender_total_before_processing_cents: o.amount_cents + fee(o.amount_cents), payment_ack_at: iso(-5 * H), accepted: o.status === "accepted",
    actions: { accept: open&&id!==uuid(27), counter: open&&id!==uuid(27), decline: open&&id!==uuid(27) },
  };
}

export const DEMO_PROVIDERS = [
  { workspace_id: "demo-ws-a", business_name: "Gulfside Rides (Demo)", mfn_id: "MFN-A-DEMO01", description: "Wheelchair and ambulatory transportation across Pinellas. Demo listing.", cities: ["Clearwater", "Largo", "Dunedin"], counties: ["Pinellas"], zips: [], service_types: ["Wheelchair", "Ambulatory"], medical_delivery: false, accepting_connections: true, is_saved: true, business_contact_email: "", business_contact_phone: "", hours: "Mon–Fri 6:00 AM – 8:00 PM", verification_level: "gold" },
  { workspace_id: "demo-ws-b", business_name: "Suncoast Care Transit (Demo)", mfn_id: "MFN-A-DEMO02", description: "Stretcher and bariatric service for Hillsborough and Pasco. Demo listing.", cities: ["Tampa", "Brandon"], counties: ["Hillsborough", "Pasco"], zips: [], service_types: ["Stretcher", "Bariatric"], medical_delivery: true, accepting_connections: true, is_saved: false, business_contact_email: "", business_contact_phone: "", hours: "Daily 24 hours", verification_level: "blue" },
  { workspace_id: "demo-ws-c", business_name: "Palm Coast Mobility (Demo)", mfn_id: "MFN-A-DEMO03", description: "Ambulatory rides in Flagler and Volusia. Demo listing.", cities: ["Palm Coast", "Daytona Beach"], counties: ["Flagler", "Volusia"], zips: [], service_types: ["Ambulatory"], medical_delivery: false, accepting_connections: true, is_saved: false, business_contact_email: "", business_contact_phone: "", hours: "Mon–Sat 7:00 AM – 6:00 PM", verification_level: "semi" },
];

/** Query-key → fixture map consumed by preview-data.tsx (preview mode only). */
export const PROVIDER_DEMO_FIXTURES: Record<string, unknown> = PROVIDER_DEMO_ENABLED ? {
  drivers: DEMO_DRIVERS, vehicles: DEMO_VEHICLES,
  // Schedule board: Dana is off shift, Vic on time off, Sam booked 14:30, Lee free — exercises eligibility.
  "my-drivers": [...DEMO_DRIVERS, { id: "preview-driver-4", first_name: "Lee", last_name: "Ready (Demo)", status: "active", availability: { mode: "flexible" } }, { id: "preview-driver-5", first_name: "Vic", last_name: "Vacation (Demo)", status: "active", availability: { mode: "flexible" }, vacation_start: "2000-01-01", vacation_end: "2099-12-31" }].map((d: any, i: number) => ({ ...d, city: ['Orlando', 'Winter Park', 'Ocoee', 'Kissimmee', 'Apopka'][i] ?? 'Orlando' })),
  "work-hours": { weekly: {} },
  "driver-earnings": DRIVER_EARNINGS,
  "network-settlements": DEMO_SETTLEMENTS,
  "network-payments": DEMO_NETWORK_PAYMENTS,
  "network-offers": DEMO_OFFERS,
  "network-activity": DEMO_ACTIVITY,
  "referred-legs": [
    { id: 'demo-completed-received', trip_id: 'demo-received-trip', leg_key: 'return', leg_date: day(-1), start_time: '15:30', referral_distribution_id: uuid(31), status: 'completed', completed_at: iso(-D), referral_amount_cents: 9500, workspace_id: 'demo-ws-a', performing_workspace_id: 'preview-ws', retired_at: null },
    { id: 'demo-completed-sent', trip_id: 'demo-sent-trip', leg_key: 'return', leg_date: day(-2), start_time: '15:30', referral_distribution_id: uuid(34), status: 'completed', completed_at: iso(-2 * D), referral_amount_cents: 6800, workspace_id: 'preview-ws', performing_workspace_id: 'demo-ws-a', retired_at: null },
  ],
  "network-providers": DEMO_PROVIDERS,
  "offer-history": [],
  "provider-balance-detailed": { balance: { available_cents: 7800, pending_cents: 27000, lifetime_paid_out_cents: 11000 }, entries: [], cashouts: [] },
} : {};

/** Keyed fixtures whose value depends on the second queryKey element. */
export function providerDemoKeyed(queryKey: readonly unknown[]): unknown | undefined {
  if (!PROVIDER_DEMO_ENABLED) return undefined;
  if (queryKey[0] === 'provider-badges') return [{ workspace_id: String(queryKey[1]), level: String(queryKey[1]).includes('incoming') ? 'semi' : 'gold', legacy_verified: false, paused_reason: null }];
  if (queryKey[0] === 'reservations-by-state' && ['booked','unconfirmed','past','canceled'].includes(String(queryKey[1]))) return queryKey[1] === 'booked' ? [{ id: 'demo-owned-referral-trip', created_by: '00000000-0000-0000-0000-000000000000', requester_user_id: '00000000-0000-0000-0000-000000000000', assigned_provider_id: '00000000-0000-0000-0000-000000000000', source_workspace_id: 'preview-ws', network_distribution_id: null, network_provider_workspace_id: null, referral_target_id: null, can_share_network: true, status: 'confirmed', reservation_state: 'booked', patient_first_name: 'Pat', patient_last_name: 'Passenger (Demo)', pickup_date: day(2), pickup_time: '09:00', pickup_address: '100 Synthetic Pickup', pickup_city: 'Kissimmee', dropoff_address: '200 Synthetic Appointment', dropoff_city: 'Orlando', transport_type: 'ambulatory', round_trip: true }] : [];
  if (queryKey[0] === "day-reservations") return scheduleDemoTrips(String(queryKey[1]));
  if(queryKey[0] === "schedule-day-roster") return [];
  if (queryKey[0] === 'range-reservations') return scheduleRangeDemoTrips(String(queryKey[1]));
  if (queryKey[0] === 'schedule-legs') { if (queryKey[1] === 'partner-range') return [{id:'preview-partner-leg',trip_id:'preview-partner-only',leg_key:'return',seq:0,leg_count:1,leg_date:String(queryKey[2]),start_time:'15:17',end_time:'16:02',driver_id:'preview-driver-1',vehicle_id:'preview-vehicle-1',status:'scheduled',from_address:'100 Synthetic Partner Pickup',from_city:'Kissimmee',to_address:'200 Synthetic Partner Destination',to_city:'Orlando',payout_cents:2800,payout_kind:'w9',referral_amount_cents:5000,patient:'Partner P.',booking_ref:'MFN-T-PARTNER'}]; return queryKey[1] === 'range' ? scheduleRangeDemoLegs(String(queryKey[2])) : []; }
  if (queryKey[0] === 'operating-location') return { city: 'Orlando', state: 'FL', zip: '32801' };
  // Referral review prefill: synthetic route and the booking's two legs (ids match the Schedule preview leg ids).
  if (queryKey[0] === 'network-readiness') return { source_id: 'MFN-R-DEMO-REF', source_workspace_id: 'preview-ws', service_type: 'ambulatory', pickup_area: 'Kissimmee', destination_area: 'Orlando', pickup_date: '2026-12-13', pickup_time: '15:00', trip_type: 'round_trip', estimated_miles: 18, missing: [] };
  if (queryKey[0] === 'referral-legs') { const t = String(queryKey[1] ?? ''); return [{ id: `${t}:outbound`, key: 'outbound', seq: 0, from: 'Kissimmee', to: 'Orlando', date: '2026-12-13', start: '09:00', status: 'scheduled', held: false }, { id: `${t}:return`, key: 'return', seq: 1, from: 'Orlando', to: 'Kissimmee', date: '2026-12-13', start: '15:00', status: 'scheduled', held: false }]; }
  if (queryKey[0] === 'driver-share-partners') return [{ partnerId: 'demo-ws-a', name: 'Gulfside Rides (Demo)', enabled: true }];
  if (queryKey[0] === 'shared-partner-drivers') return [{ driver_id: 'preview-partner-1', partner_workspace_id: '00000000-0000-4000-8000-0000000000b1', display_name: 'Riley P.', city: 'Kissimmee', state: 'FL', zip: '34741', day_start: '07:00', day_end: '18:00' }, { driver_id: 'preview-partner-2', partner_workspace_id: '00000000-0000-4000-8000-0000000000b2', display_name: 'Jordan Q.', city: 'Valdosta', state: 'GA', zip: '31601', day_start: null, day_end: null }];
  if (queryKey[0] === 'patient-driver-prefs') return { 'preview-patient-pat': 'preview-driver-4' };
  if (queryKey[0] === 'month-reservations') { const m = String(queryKey[1]).slice(0, 8); return [['05','d'],['05',null],['12',null],['25','d'],['25',null],['25',null]].map(([d,dr],i)=>({id:`demo-month-${i}`,pickup_date:`${m}${d}`,driver_id:dr})); }
  if (queryKey[0] === 'offer-history') return demoOfferDetail(String(queryKey[1])).versions.map((v,i)=>({...v,id:`demo-history-${i}`,business_note:'Synthetic negotiation history',actor_business:v.side==='provider'?'Gulfside Rides (Demo)':'Bayshore Mobility Co. (Demo)',actor_mfn_id:v.side==='provider'?'MFN-P-DEMO02':'MFN-P-DEMO01'}));
  if (queryKey[0] === "offer-safe-detail") return demoOfferDetail(String(queryKey[1] ?? ""));
  if (queryKey[0] === "earnings-ledger") return demoLedger(queryKey[1] as never);
  if (queryKey[0] === "trip-earnings") return demoTripEarnings(queryKey[1] as never);
  return undefined;
}
