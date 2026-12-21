import type { ReferralAddress, ReferralLeg } from '@/lib/trip-network.functions';
import type { NetworkReferralRow } from '@/lib/network-referrals';
import type { LegView } from '@/lib/leg-columns';
import { referralLegView, referralReleased, selectedReferralLegs } from './ReferralLegs';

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
export type ReferralLegRow = { key: string; referral: NetworkReferralRow; leg: ReferralLeg | null };
/** One worksheet row per selected original leg, in booking order and never duplicated; a referral saved before leg detail existed keeps one honest row. */
export function referralLegRows(rows: NetworkReferralRow[]): ReferralLegRow[] {
  return rows.flatMap<ReferralLegRow>(referral => {
    const legs = selectedReferralLegs(referral.offer.referral_legs);
    return legs.length ? legs.map(leg => ({ key: `${referral.key}:leg:${leg.number}`, referral, leg })) : [{ key: `${referral.key}:legacy`, referral, leg: null }];
  });
}
/** The shared leg presentation for one worksheet row. Older referrals show only their recorded general areas, date and time. */
export function referralRowView(row: ReferralLegRow): LegView {
  const { referral: r, leg } = row, released = referralReleased(r.direction === 'sent', r.status === 'completed' ? 'completed' : r.offer.status);
  if (leg) return referralLegView(leg, released);
  return { label: null, pickupDate: r.offer.pickup_date, pickupTime: r.offer.pickup_time, pickup: { city: r.offer.pickup_area }, dropoff: { city: r.offer.destination_area }, withheld: !released };
}
