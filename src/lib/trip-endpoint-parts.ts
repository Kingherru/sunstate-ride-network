/** Main-trip unit/suite and entry code per endpoint (0194). Passenger bookings only; Medical Delivery never carries them. */
export const ENDPOINT_PART_COLUMNS = ['pickup_unit', 'pickup_access_code', 'dropoff_unit', 'dropoff_access_code'] as const;
export const ENDPOINT_PART_LIMIT: Record<(typeof ENDPOINT_PART_COLUMNS)[number], number> = { pickup_unit: 60, pickup_access_code: 40, dropoff_unit: 60, dropoff_access_code: 40 };
type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : '');
/** Saved booking -> form values when a request or trip is copied into a new form. */
export function endpointPartsForm(row: Row) {
  return { pickupUnit: s(row['pickup_unit']), pickupAccessCode: s(row['pickup_access_code']), dropoffUnit: s(row['dropoff_unit']), dropoffAccessCode: s(row['dropoff_access_code']) };
}
/** Only the fields that differ from the saved booking; a deliberately emptied field is sent as null so it clears. */
export function changedFieldPatch(draft: Record<string, unknown>, row: Row): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const k of Object.keys(draft)) { const v = draft[k]; if (String(v ?? '') !== String(row[k] ?? '')) patch[k] = v === '' ? null : v; }
  return patch;
}
