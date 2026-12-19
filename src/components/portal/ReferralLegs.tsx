import type { ReactNode } from 'react';
import type { ReferralAddress, ReferralLeg } from '@/lib/trip-network.functions';
import { RecordTable, type RecordColumn } from './RecordTable';
import { clockTime } from '@/lib/schedule-planning';

export type ReferralClock = '12' | '24';
/** Stored local wall time through the shared display formatter: 12-hour unless the viewer chose 24-hour. */
export const referralTime = (value: string | null | undefined, clock: ReferralClock = '12') => value ? clockTime(value, clock) || 'Not recorded' : 'Not recorded';
/** Date-only value as MM/DD/YY read straight from its text, so it never shifts to another day. */
export const referralDate = (value: string | null | undefined) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? ''); return m ? `${m[2]}/${m[3]}/${m[1]!.slice(2)}` : 'Not recorded'; };

export const shortTime = (value: string | null | undefined) => value ? value.slice(0, 5) : 'Not recorded';
export function legAddressLine(address: ReferralAddress | undefined): string {
  if (!address) return 'Not recorded';
  const place = [address.city, address.state].filter(Boolean).join(', ');
  return address.street ? [address.street, place, address.zip].filter(Boolean).join(', ') : place || 'General area not recorded';
}

function Address({ label, value }: { label: string; value: ReferralAddress }) {
  const exact = !!value.street;
  return <div className="min-w-0"><h4 className="ds-label text-ds-primary">{label}</h4><p className="ds-body">{legAddressLine(value)}</p>
    {exact ? <>{value.unit && <p className="ds-support">Apartment / suite: {value.unit}</p>}{value.building && <p className="ds-support">Building: {value.building}</p>}{value.accessCode && <p className="ds-support">Building / access code: {value.accessCode}</p>}</> : <p className="ds-caption">Exact address and access details are shared with the assigned provider.</p>}
  </div>;
}

/** Only the selected legs arrive from the server; original booking numbering is never recomputed. */
export function ReferralLegList({ legs, legacyFallback = 'Legacy referral: selected-leg details were not recorded.' }: { legs: ReferralLeg[] | undefined; legacyFallback?: string }) {
  if (!legs?.length) return <p className="ds-support">{legacyFallback}</p>;
  return <div className="space-y-4">{legs.map(leg => <article key={leg.id} className="border-b border-ds-border pb-4 last:border-0 last:pb-0" data-referral-leg={leg.number}>
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Address label={`Pick Up ${leg.number}`} value={leg.pickup} />
      <Address label={`Drop Off ${leg.number}`} value={leg.dropoff} />
    </div>
    <dl className="mt-3 grid gap-2 sm:grid-cols-2 ds-support">
      <div><dt className="inline font-semibold">Pickup: </dt><dd className="inline">{leg.date} · {shortTime(leg.pickupTime)}</dd></div>
      <div><dt className="inline font-semibold">Appointment: </dt><dd className="inline">{shortTime(leg.appointmentTime)}</dd></div>
      <div><dt className="inline font-semibold">Estimated drop-off: </dt><dd className="inline">{shortTime(leg.estimatedDropoffTime)}</dd></div>
      <div><dt className="inline font-semibold">Leg mileage: </dt><dd className="inline">{leg.estimatedMiles == null ? 'Not recorded' : `${leg.estimatedMiles} miles`}</dd></div>
    </dl>
  </article>)}</div>;
}

const NOT_RECORDED = 'Not recorded', PROTECTED = 'Shared after acceptance';
/** The booking's own leg number with its direction: a return-only referral stays leg 2. */
export function legDirectionLabel(leg: Pick<ReferralLeg, 'key' | 'number' | 'legCount'>): string {
  const direction = leg.key === 'outbound' ? 'Outbound' : leg.key === 'return' ? 'Return' : leg.legCount > 2 ? 'Multi Trip stop' : '';
  return `Leg ${leg.number} of ${leg.legCount}${direction ? ` · ${direction}` : ''}`;
}
/** Each selected original leg once, in booking order. */
export function selectedReferralLegs(legs: ReferralLeg[] | undefined): ReferralLeg[] {
  const seen = new Set<number>();
  return [...(legs ?? [])].sort((a, b) => a.sequence - b.sequence || a.number - b.number).filter(l => !seen.has(l.number) && !!seen.add(l.number));
}
/** Recorded appointment and mileage for the selected legs only; a missing value stays "Not recorded". */
export function referralLegTotals(legs: ReferralLeg[] | undefined, offerMiles: number | null | undefined, clock: ReferralClock = '12') {
  const ls = selectedReferralLegs(legs), times = [...new Set(ls.map(l => l.appointmentTime).filter((t): t is string => !!t))];
  const every = ls.length > 0 && ls.every(l => l.estimatedMiles != null);
  const when = [...new Set(ls.filter(l => l.date || l.pickupTime).map(l => `${referralDate(l.date)} · ${referralTime(l.pickupTime, clock)}`))];
  return {
    dateTime: when.length ? when.join('; ') : NOT_RECORDED,
    appointment: times.length ? times.map(t => referralTime(t, clock)).join(', ') : NOT_RECORDED,
    mileage: every ? `${Math.round(ls.reduce((sum, l) => sum + (l.estimatedMiles ?? 0), 0) * 10) / 10} mi (selected legs)` : offerMiles != null ? `${offerMiles} mi (referral)` : NOT_RECORDED,
  };
}
function AddressCell({ value }: { value: ReferralAddress | undefined }) {
  if (!value || !(value.street || value.city || value.state)) return <span className="ds-caption">{NOT_RECORDED}</span>;
  if (!value.street) return <span><span className="block">{[value.city, value.state].filter(Boolean).join(', ')}</span><span className="ds-caption block">Exact address: {PROTECTED}</span></span>;
  const extra = [value.unit && `Apt / suite ${value.unit}`, value.building && `Building ${value.building}`, value.accessCode && `Access code ${value.accessCode}`].filter(Boolean).join(' · ');
  return <span><span className="block">{legAddressLine(value)}</span>{extra && <span className="ds-caption block">{extra}</span>}</span>;
}
/** Compact leg worksheet for one referral: only the selected original legs, with the shared resizing, column choices and stacked phone rows. */
export function ReferralLegGrid({ legs, tableId, clock = '12', legacyFallback = 'Legacy referral: selected-leg details were not recorded.' }: { legs: ReferralLeg[] | undefined; tableId: string; clock?: ReferralClock; legacyFallback?: string }) {
  const rows = selectedReferralLegs(legs);
  if (!rows.length) return <p className="ds-support">{legacyFallback}</p>;
  const columns: RecordColumn<ReferralLeg>[] = [
    { id: 'leg', label: 'Original leg', width: 110, minWidth: 100, wrap: true, render: l => <span className="font-semibold" data-referral-leg={l.number}>{legDirectionLabel(l)}</span> },
    { id: 'date', label: 'Date', width: 90, minWidth: 85, hideable: true, wrap: true, render: l => referralDate(l.date) },
    { id: 'pickup_time', label: 'Pickup time', width: 92, minWidth: 84, hideable: true, wrap: true, render: l => referralTime(l.pickupTime, clock) },
    { id: 'pickup', label: 'Pickup address', width: 150, minWidth: 130, wrap: true, render: l => <AddressCell value={l.pickup} /> },
    { id: 'appointment', label: 'Appointment', width: 88, minWidth: 80, hideable: true, wrap: true, render: l => referralTime(l.appointmentTime, clock) },
    { id: 'dropoff', label: 'Drop-off address', width: 150, minWidth: 130, wrap: true, render: l => <AddressCell value={l.dropoff} /> },
    { id: 'dropoff_time', label: 'Est. drop-off', width: 88, minWidth: 80, hideable: true, wrap: true, render: l => referralTime(l.estimatedDropoffTime, clock) },
    { id: 'miles', label: 'Mileage', width: 90, minWidth: 84, hideable: true, wrap: true, render: l => l.estimatedMiles == null ? NOT_RECORDED : `${l.estimatedMiles} mi` },
  ];
  return <RecordTable<ReferralLeg> tableId={tableId} rows={rows} rowKey={l => l.id} columns={columns} empty={legacyFallback} />;
}
/** Compact field / value grid matching the Fleet tables: two pairs per row on desktop, one on phones. */
export function ReferralFieldGrid({ fields, label }: { fields: [string, ReactNode][]; label: string }) {
  return <div className="referral-field-grid" role="list" aria-label={label}>{fields.map(([name, value]) => <div key={name} role="listitem" className="referral-field"><span className="referral-field-name">{name}</span><span className="referral-field-value">{value}</span></div>)}</div>;
}
