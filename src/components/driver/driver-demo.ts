import type { DriverPortalData } from './DriverPortalView';
/** Synthetic preview data only; never real people or trips. One round trip split between two legs, one completed. */
export const DRIVER_DEMO: DriverPortalData = {
  fleet: { state: 'ok', rows: [{ driver_id: 'demo-driver', provider_name: 'Gulf Coast Transport', license_on_file: true, license_last4: '4821', license_expiry: '2027-08-31', license_file_at: '2026-11-02T15:00:00Z', license_state: 'FL', license_file_id: '00000000-0000-4000-8000-0000000000d1', license_file_name: 'Driver identification.pdf', vehicles: [{ id: 'demo-vehicle', unit: 'Unit 12', make: 'Toyota', model: 'Sienna', year: 2022, plate: 'DEMO 12', type: 'wheelchair_van', primary: true }] }, { driver_id: 'demo-driver-2', provider_name: 'Bayshore Mobility Co. (Demo)', license_on_file: false, license_last4: null, license_expiry: null, license_file_at: null, vehicles: [] }] },
  settings: { first_name: 'Jordan', last_name: 'Demo', phone: '', email: 'jordan@example.invalid', pending_email: null, clock: '12', home_address: '10 Sample Lane', home_city: 'Tampa', home_state: 'FL', home_zip: '33602' },
  invites: [{ id: 'demo-invite', provider_workspace_id: 'demo-provider-incoming', provider_name: 'Sunshine Medical Rides', driver_name: 'Jordan Demo', invited_at: '2026-12-01T12:00:00Z', employment_type: 'independent_contractor' }],
  profiles: [{ driver_id: 'demo-driver', provider_name: 'Gulf Coast Transport', availability: { mode: 'weekly', days: { '1': { start: '07:00', end: '15:00' }, '2': { start: '07:00', end: '15:00' }, '3': { start: '07:00', end: '15:00' }, '4': { start: '07:00', end: '15:00' }, '5': { start: '07:00', end: '13:00' }, '0': { off: true }, '6': { off: true } } }, vacation_start: null, vacation_end: null, employment_type: 'independent_contractor', link_id: 'demo-link' }],
  connections: [{ driver_id: 'demo-driver', provider_workspace_id: 'demo-provider-driver', provider_name: 'Gulf Coast Transport', employment_type: 'independent_contractor', link_id: 'demo-link', status: 'connection_required', basis: 'W-9 accepted provider connection required', contractor_workspace_id: null }],
  legs: [
    { id: 'demo-l1', trip_id: 'demo-t1', leg_key: 'outbound', leg_date: '2026-12-07', start_time: '08:00:00', end_time: '09:00:00', status: 'completed', completed_at: '2026-12-07T14:05:00Z', payout_cents: 4500, payout_kind: 'w9', from_address: '100 Sample St', from_city: 'Tampa', to_address: '200 Clinic Way', to_city: 'Tampa', patient: 'Alex Demo', patient_first_name: 'Alex', patient_last_name: 'Demo', provider_name: 'Gulf Coast Transport', driver_id: 'demo-driver' },
    { id: 'demo-l2', trip_id: 'demo-t1', leg_key: 'return', leg_date: '2026-12-09', start_time: '13:00:00', end_time: '14:00:00', status: 'scheduled', completed_at: null, payout_cents: 3000, payout_kind: 'w9', from_address: '200 Clinic Way', from_city: 'Tampa', to_address: '100 Sample St', to_city: 'Tampa', patient: 'Alex D.', provider_name: 'Gulf Coast Transport', driver_id: 'demo-driver' },
  ],
};
/** Approved illustration week Dec 7–13, 2026: one Round Trip (2 legs, $75) and one One Way ($45) = 3 completed legs, $120. Neighbouring and older rows sit outside that week. */
const paid = (id: string, trip: string, key: string, day: string, cents: number, assignment: string) => ({ id, trip_id: trip, leg_key: key, leg_date: day, status: 'completed' as const, completed_at: `${day}T15:00:00Z`, payout_cents: cents, provider_name: 'Gulf Coast Transport', driver_id: 'demo-driver', assignment });
export const DRIVER_DEMO_EARNINGS = [
  paid('demo-e-old', 'demo-t-old', 'outbound', '2026-11-12', 4000, 'One Way'),
  paid('demo-e-prev', 'demo-t-prev', 'outbound', '2026-12-06', 2500, 'One Way'),
  paid('demo-e-rt-out', 'demo-t-rt', 'outbound', '2026-12-08', 4500, 'Round Trip'),
  paid('demo-e-rt-ret', 'demo-t-rt', 'return', '2026-12-08', 3000, 'Round Trip'),
  paid('demo-e-ow', 'demo-t-ow', 'outbound', '2026-12-10', 4500, 'One Way'),
  paid('demo-e-next', 'demo-t-next', 'outbound', '2026-12-14', 3000, 'One Way'),
];
/** Dates are set at render time, so Today is meaningful without a fixed preview clock. */
export function driverDemo(today: string): DriverPortalData {
  const sample = DRIVER_DEMO.legs[1];
  if (!sample) return DRIVER_DEMO;
  return { ...DRIVER_DEMO, earnings: DRIVER_DEMO_EARNINGS, adjustments: [],
    legs: [
      { ...sample, id: 'demo-today-out', leg_key: 'outbound', leg_date: today, start_time: '08:00:00', from_address: '100 Sample St', to_address: '200 Clinic Way', patient_first_name: 'Alex', patient_last_name: 'Demo', offer_id: 'demo-offer-out', response_required: true, response_status: 'pending', payout_cents: 4500, requested_wait_minutes: 90 },
      { ...sample, id: 'demo-today-return', leg_date: today, patient_first_name: 'Alex', patient_last_name: 'Demo', offer_id: 'demo-offer-return', response_required: true, response_status: 'accepted' },
      { ...sample, id: 'demo-fulfilled', leg_date: today, patient: null, patient_first_name: null, patient_last_name: null, from_address: null, from_city: null, to_address: null, to_city: null, response_required: true, response_status: 'fulfilled', offer_id: 'demo-old-offer' },
      { ...sample, id: 'demo-future-return', leg_date: '2028-06-15', patient_first_name: 'Alex', patient_last_name: 'Demo' },
    ],
  };
}
