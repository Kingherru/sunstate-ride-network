import { Check, X } from 'lucide-react';
import { DsButton } from '@/components/ds/controls';
import { money, type DriverLeg } from '@/lib/driver-portal';

export function DriverLegResponse({ leg, readOnly, busy, onRespond }: {
  leg: DriverLeg; readOnly?: boolean | undefined; busy?: boolean | undefined;
  onRespond?: ((offerId: string, accept: boolean) => void) | undefined;
}) {
  const available = leg.response_required && leg.response_status === 'pending' && leg.status === 'scheduled';
  const labels = { pending: 'Awaiting your response', accepted: 'Accepted', declined: 'Declined', withdrawn: 'No longer available', fulfilled: 'Fulfilled' };
  return <div className="space-y-2">
    <p className="font-semibold tabular-nums">{leg.payout_cents == null ? 'Payout not set' : money(leg.payout_cents)}</p>
    {leg.response_status && <p className="ds-caption" role="status">{labels[leg.response_status]}</p>}
    {available && <div className="flex flex-wrap gap-1">
      <DsButton size="sm" disabled={readOnly || busy || leg.payout_cents == null || !onRespond} onClick={() => { if (leg.offer_id) onRespond?.(leg.offer_id, true); }}><Check className="size-3.5" />Accept</DsButton>
      <DsButton size="sm" variant="secondary" disabled={readOnly || busy || !onRespond} onClick={() => { if (leg.offer_id) onRespond?.(leg.offer_id, false); }}><X className="size-3.5" />Decline</DsButton>
    </div>}
  </div>;
}