import type { ReferralAddress, ReferralLeg } from '@/lib/trip-network.functions';
import type { NetworkReferralRow } from '@/lib/network-referrals';
import type { RecordColumn } from './RecordTable';
import { shortTime } from './ReferralLegs';

const PROTECTED = 'Shared after acceptance', UNKNOWN = 'Not recorded';
export type AddressPart = 'street' | 'city' | 'state' | 'zip' | 'unit' | 'access';
/** One export-ready address component. Exact parts stay withheld until the server releases the street; old data stays honestly unknown. */
export function referralAddressPart(address: ReferralAddress | undefined, part: AddressPart): string {
  if (!address) return UNKNOWN;
  if (part === 'city' || part === 'state') return address[part] || UNKNOWN;
  if (!address.street) return PROTECTED;
  if (part === 'street') return address.street;
  if (part === 'zip') return address.zip || UNKNOWN;
  if (part === 'unit') return address.unit || '—';
  return [address.building, address.accessCode].filter(Boolean).join(' / ') || '—';
}
const PARTS: [AddressPart, string][] = [['street', 'street'], ['city', 'city'], ['state', 'state'], ['zip', 'ZIP'], ['unit', 'apartment / suite'], ['access', 'building / access code']];
/** Individually selectable, sortable and rearrangeable keys for every offered leg slot; the original leg number is its own column and is never recomputed. */
export function referralLegColumns(slots: number, legsFor: (r: NetworkReferralRow) => ReferralLeg[]): RecordColumn<NetworkReferralRow>[] {
  return Array.from({ length: Math.max(1, slots) }, (_, i) => {
    const leg = (r: NetworkReferralRow) => legsFor(r)[i], name = `Offered leg ${i + 1}`;
    const text = (id: string, label: string, value: (l: ReferralLeg) => string, width = 120): RecordColumn<NetworkReferralRow> => ({ id: `leg${i + 1}_${id}`, label: `${name} · ${label}`, hideable: true, wrap: true, width, minWidth: 90, sortValue: r => { const l = leg(r); return l ? value(l) : null; }, render: r => { const l = leg(r); return l ? value(l) : i === 0 ? UNKNOWN : '—'; } });
    return [
      text('number', 'original leg #', l => `Pick Up ${l.number} / Drop Off ${l.number}`, 130),
      text('date', 'date', l => l.date, 105),
      text('pickup_time', 'pickup time', l => shortTime(l.pickupTime), 100),
      ...PARTS.map(([part, label]) => text(`pickup_${part}`, `pickup ${label}`, l => referralAddressPart(l.pickup, part), part === 'street' ? 170 : 110)),
      text('appointment', 'appointment time', l => shortTime(l.appointmentTime), 105),
      ...PARTS.map(([part, label]) => text(`dropoff_${part}`, `drop-off ${label}`, l => referralAddressPart(l.dropoff, part), part === 'street' ? 170 : 110)),
      text('dropoff_time', 'estimated drop-off', l => shortTime(l.estimatedDropoffTime), 110),
      text('miles', 'mileage', l => l.estimatedMiles == null ? UNKNOWN : `${l.estimatedMiles} mi`, 95),
    ];
  }).flat();
}

