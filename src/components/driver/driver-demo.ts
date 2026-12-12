import type { DriverPortalData } from './DriverPortalView';
/** Synthetic preview data only; never real people or trips. One round trip split between two legs, one completed. */
export const DRIVER_DEMO: DriverPortalData = {
  settings: { first_name: 'Jordan', last_name: 'Demo', phone: '', email: 'jordan@example.invalid', pending_email: null, clock: '12', home_address: '10 Sample Lane', home_city: 'Tampa', home_state: 'FL', home_zip: '33602' },
  invites: [{ id: 'demo-invite', provider_workspace_id: 'demo-provider-incoming', provider_name: 'Sunshine Medical Rides', driver_name: 'Jordan Demo', invited_at: '2026-12-01T12:00:00Z', employment_type: 'independent_contractor' }],
  profiles: [{ driver_id: 'demo-driver', provider_name: 'Gulf Coast Transport', availability: { mode: 'weekly', days: { '1': { start: '07:00', end: '15:00' }, '2': { start: '07:00', end: '15:00' }, '3': { start: '07:00', end: '15:00' }, '4': { start: '07:00', end: '15:00' }, '5': { start: '07:00', end: '13:00' }, '0': { off: true }, '6': { off: true } } }, vacation_start: null, vacation_end: null, employment_type: 'independent_contractor', link_id: 'demo-link' }],
  connections: [{ driver_id: 'demo-driver', provider_workspace_id: 'demo-provider-driver', provider_name: 'Gulf Coast Transport', employment_type: 'independent_contractor', link_id: 'demo-link', status: 'connection_required', basis: 'W-9 accepted provider connection required', contractor_workspace_id: null }],
  legs: [
    { id: 'demo-l1', trip_id: 'demo-t1', leg_key: 'outbound', leg_date: '2026-12-07', start_time: '08:00:00', end_time: '09:00:00', status: 'completed', completed_at: '2026-12-07T14:05:00Z', payout_cents: 4500, payout_kind: 'w9', from_address: '100 Sample St', from_city: 'Tampa', to_address: '200 Clinic Way', to_city: 'Tampa', patient: 'Alex Demo', patient_first_name: 'Alex', patient_last_name: 'Demo', provider_name: 'Gulf Coast Transport', driver_id: 'demo-driver' },
    { id: 'demo-l2', trip_id: 'demo-t1', leg_key: 'return', leg_date: '2026-12-09', start_time: '13:00:00', end_time: '14:00:00', status: 'scheduled', completed_at: null, payout_cents: 3000, payout_kind: 'w9', from_address: '200 Clinic Way', from_city: 'Tampa', to_address: '100 Sample St', to_city: 'Tampa', patient: 'Alex D.', provider_name: 'Gulf Coast Transport', driver_id: 'demo-driver' },
  ],
};
/** Dates are set at render time, so Today is meaningful without a fixed preview clock. */
export function driverDemo(today: string): DriverPortalData {
  const sample = DRIVER_DEMO.legs[1];
  if (!sample) return DRIVER_DEMO;
  return { ...DRIVER_DEMO, earnings: DRIVER_DEMO.legs,
    legs: [
      { ...sample, id: 'demo-today-out', leg_key: 'outbound', leg_date: today, start_time: '08:00:00', from_address: '100 Sample St', to_address: '200 Clinic Way', patient_first_name: 'Alex', patient_last_name: 'Demo', offer_id: 'demo-offer-out', response_required: true, response_status: 'pending', payout_cents: 4500 },
      { ...sample, id: 'demo-today-return', leg_date: today, patient_first_name: 'Alex', patient_last_name: 'Demo', offer_id: 'demo-offer-return', response_required: true, response_status: 'accepted' },
      { ...sample, id: 'demo-fulfilled', leg_date: today, patient: null, patient_first_name: null, patient_last_name: null, from_address: null, from_city: null, to_address: null, to_city: null, response_required: true, response_status: 'fulfilled', offer_id: 'demo-old-offer' },
      { ...sample, id: 'demo-future-return', leg_date: '2028-06-15', patient_first_name: 'Alex', patient_last_name: 'Demo' },
    ],
  };
}
