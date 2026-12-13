import type { ReferralAddress, ReferralLeg } from '@/lib/trip-network.functions';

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
