import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsInput } from '@/components/ds/controls';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getMembershipBilling, getNetworkEntitlement, requestYearlyMembership, setNetworkAddon } from '@/lib/membership.functions';
import { expressPayoutLink } from '@/lib/connect-express.functions';
import { getStripeEnvironment } from '@/lib/stripe';
import { BASE_STATUS_LABEL, MEMBERSHIP_PRICING } from '@/lib/membership-pricing';
import { useTrainingCart } from '@/components/training/TrainingCart';
import { SubscriptionCancel } from './SubscriptionCancel';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import './SettingsReview.css';

/** Proposed wording only. Nothing here sets, activates or charges a fee. */
export const PROPOSED_FEES = [
  { tag: 'Trips Sourced Through My Florida NEMT', title: 'Platform Trip Fee', copy: 'Direct bookings through My Florida NEMT would carry a 3% platform fee ($3 on a $100 trip).' },
  { tag: 'Trips Shared Through the Referral Network', title: 'Network Referral Fee', copy: 'Trips sent or received through the Provider Referral Network would carry a 3% referral fee.' },
] as const;
const usd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
/** Illustrative annual cost at $50 per vehicle per month; only positive whole vehicle counts qualify. */
export function annualVehicleComparison(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const vehicles = Number(value);
  return Number.isSafeInteger(vehicles) ? vehicles * 600 : null;
}
function envOrNull() { try { return getStripeEnvironment(); } catch { return null; } }
type Action = 'monthly' | 'yearly' | 'network_on' | 'network_off' | 'express_onboard' | 'express_dashboard';
const COPY: Record<Action, [string, string]> = {
  monthly: ['Pay Membership', 'Review the $25 per month membership in your cart before paying.'],
  yearly: ['Pay Yearly', 'One year of membership costs $299.99, billed annually. Network access is billed separately.'],
  network_on: ['Add Network', 'Add Network access for $10 per month, billed monthly.'],
  network_off: ['Cancel Network', 'Cancel the Network add-on only. Your provider membership stays active.'],
  express_onboard: ['Set Up Stripe Express Account', 'The business owner continues to Stripe to verify business details and connect a payout account.'],
  express_dashboard: ['Open Stripe Express Dashboard', 'The verified business owner opens a secure Stripe session to review payouts and bank details.'],
};

function ReviewCard({ title, badge, children }: { title: string; badge?: string; children: React.ReactNode }) {
  return <section className="settings-review-card"><div className="settings-review-card-head"><h2 className="ds-subheading uppercase">{title}</h2>{badge && <span className="settings-review-pill">{badge}</span>}</div><div className="settings-review-card-body">{children}</div></section>;
}

export function SettingsBilling({ workspaceId, role, financialTools }: { workspaceId: string; role: string; financialTools?: React.ReactNode }) {
  const preview = usePortalPreview(), qc = useQueryClient(), env = envOrNull(), owner = role === 'owner';
  const get = useServerFn(getMembershipBilling), entitled = useServerFn(getNetworkEntitlement), plan = useServerFn(requestYearlyMembership), addon = useServerFn(setNetworkAddon), link = useServerFn(expressPayoutLink);
  const q = usePortalQuery({ queryKey: ['membership-billing', workspaceId], queryFn: () => get({ data: { environment: env ?? 'sandbox', workspaceId } }) });
  const net = useQuery({ queryKey: ['network-entitlement', workspaceId], queryFn: () => entitled({ data: { workspaceId } }), enabled: !preview.active });
  const cart = useTrainingCart();
  const [action, setAction] = useState<Action | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const [vehicles, setVehicles] = useState('1');
  const s = (q.data as Awaited<ReturnType<typeof getMembershipBilling>> | undefined)?.summary;
  const networkOn = !!net.data?.entitled || (!!s && ['trialing', 'active', 'past_due'].includes(s.addon));
  const blocked = preview.active ? 'Not available in preview.' : !owner ? 'Only the business owner can change membership, billing and payouts.' : null;
  const comparison = annualVehicleComparison(vehicles);

  async function run() {
    if (!action) return; if (preview.active) { setAction(null); return previewBlocked(); }
    setBusy(true);
    try {
      if (action === 'monthly') { if (s?.linked && s.base !== 'canceled') throw new Error('This business already has a membership.'); cart.setMembership({ base: true, network: false, baseActive: false, addonActive: false, trialEligible: !s?.trialEnd }); cart.open(); }
      else if (action === 'yearly') { const r = await plan({ data: { workspaceId } }); setNote(r.error); toast(r.error); }
      else if (action === 'network_on' || action === 'network_off') { if (!env) throw new Error('Payments are not configured for this build.'); const r = await addon({ data: { environment: env, workspaceId, enabled: action === 'network_on' } }); if ('error' in r) throw new Error(r.error); toast.success(action === 'network_on' ? 'Network added.' : 'Network canceled.'); await Promise.all([qc.invalidateQueries({ queryKey: ['membership-billing', workspaceId] }), qc.invalidateQueries({ queryKey: ['network-entitlement', workspaceId] })]); }
      else { const w = window.open('', '_blank'); if (!w) throw new Error('Allow pop-ups to open Stripe securely.'); w.opener = null; try { const r = await link({ data: { workspaceId, environment: getStripeEnvironment(), action: action === 'express_onboard' ? 'onboard' : 'dashboard' } }); if ('error' in r) throw new Error(r.error); w.location.href = r.url; } catch (e) { w.close(); throw e; } }
    } catch (e) { const m = e instanceof Error ? e.message : 'This action is unavailable.'; setNote(m); toast.error(m); }
    finally { setBusy(false); setAction(null); }
  }
  const status = !s ? (q.isLoading ? 'Loading…' : 'Membership settings') : s.cancelAtPeriodEnd && s.base !== 'canceled' ? 'Cancellation scheduled' : BASE_STATUS_LABEL[s.base];
  return <div className="settings-review-stack">
    <div className="settings-review-grid">
      <ReviewCard title="Provider Membership" badge={status}>
        <div><span className="settings-review-metric"><span className="portal-money">{usd(MEMBERSHIP_PRICING.baseCents)}</span> monthly</span><span className="ds-body"><span className="portal-money">{usd(MEMBERSHIP_PRICING.yearlyCents)}</span> yearly</span></div>
        <div className="settings-review-actions">
          <DsButton type="button" disabled={!!blocked || busy} onClick={() => setAction('monthly')}>Pay Membership</DsButton>
          <DsButton type="button" variant="secondary" disabled={!!blocked || busy} onClick={() => setAction('yearly')}>Pay Yearly</DsButton>
          {s?.linked && !s.cancelAtPeriodEnd && s.base !== 'canceled' ? <SubscriptionCancel workspaceId={workspaceId} owner={owner} effectiveDate={s.renewalAt} onChanged={() => { void qc.invalidateQueries({ queryKey: ['membership-billing', workspaceId] }); }} /> : <DsButton type="button" variant="ghost" disabled title="No active membership to cancel">Cancel Membership</DsButton>}
        </div>
        {s?.linked && <p className="ds-caption">Your current membership bills <span className="portal-money">${(s.totalCents / 100).toFixed(2)}</span> per month{s.renewalAt ? ` and renews ${new Date(s.renewalAt).toLocaleDateString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium' })}` : ''}. It is not changed by the prices shown here.</p>}
      </ReviewCard>

      <ReviewCard title="Network Access" badge={networkOn ? 'Active' : 'Separate add-on'}>
        <div><span className="settings-review-metric"><span className="portal-money">{usd(MEMBERSHIP_PRICING.networkCents)}</span> monthly</span><span className="ds-body"><span className="portal-money">{usd(MEMBERSHIP_PRICING.networkYearlyCents)}</span> yearly</span></div>
        <p className="ds-support">{networkOn ? 'Network page unlocked.' : s?.addon === 'canceled' ? 'Canceled · Add Network to restore access.' : 'Unlock the Network page for provider referrals.'}</p>
        <div className="settings-review-actions"><DsButton type="button" variant="secondary" disabled={!!blocked || busy} onClick={() => setAction(networkOn ? 'network_off' : 'network_on')}>{networkOn ? 'Cancel Network' : 'Add Network'}</DsButton></div>
      </ReviewCard>
    </div>
    <p role="status" className="ds-caption">{blocked ?? note}</p>

    <ReviewCard title={`Full Program · ${usd(MEMBERSHIP_PRICING.combinedYearlyCents)} a Year`}>
      <div data-yearly-summary><p className="ds-body">About $420 for membership and Network access, excluding trip and payment processing fees.</p></div>
      <label className="settings-review-field" htmlFor="settings-vehicle-comparison">Compare at $50 per vehicle per month · Number of vehicles</label>
      <DsInput id="settings-vehicle-comparison" type="number" min={1} step={1} inputMode="numeric" value={vehicles} onChange={event => setVehicles(event.target.value)} aria-describedby="settings-vehicle-result" />
      <p id="settings-vehicle-result" role="status" className="ds-label text-ds-primary" data-testid="vehicle-comparison">{comparison === null ? 'Enter a whole number of vehicles.' : `Example annual cost at that rate · $${comparison.toLocaleString('en-US')}`}</p>
      <p className="ds-caption">Illustrative comparison only: $50 per vehicle per month is $600 per vehicle per year.</p>
    </ReviewCard>

    <div className="settings-review-grid">
      {PROPOSED_FEES.map(fee => <ReviewCard key={fee.title} title={`${fee.title} · Proposed`}>
        <p className="ds-caption uppercase">{fee.tag}</p>
        <span className="settings-review-pill">Pending final confirmation</span>
        <p className="ds-support" data-proposed-fee>{fee.copy}</p>
        <p className="ds-caption">Proposed only — not active or charged.</p>
      </ReviewCard>)}
    </div>

    <div className="settings-review-grid">
      <ReviewCard title="Stripe Express · Business">
        <p className="ds-support">Verify your business and identity with Stripe.</p>
        <div className="settings-review-actions"><DsButton type="button" disabled={!!blocked || busy} onClick={() => setAction('express_onboard')}>Set Up Stripe Express Account</DsButton></div>
      </ReviewCard>
      <ReviewCard title="Stripe Express · Payouts">
        <p className="ds-support">Choose and review your payout account in Stripe.</p>
        <div className="settings-review-actions"><DsButton type="button" variant="secondary" disabled={!!blocked || busy} onClick={() => setAction('express_dashboard')}>Open Stripe Express Dashboard</DsButton></div>
      </ReviewCard>
      <ReviewCard title="Stripe Express · Fees">
        <p className="ds-support">Payment processing fees are separate from membership.</p>
        <p className="ds-caption">Example U.S. platform cost: $2 per active payout account each month, plus 0.25% + 25¢ per standard payout. Your fee arrangement is pending. Card processing may cost extra.</p>
        <a className="ds-label text-ds-link underline" href="https://stripe.com/connect/pricing" target="_blank" rel="noopener noreferrer">Stripe Connect pricing</a>
      </ReviewCard>
    </div>

    <div className="settings-review-tools">
      {owner ? financialTools : <p className="ds-support">Financial records and payout controls remain limited to the business owner.</p>}
      {owner && !preview.active && <p><Link to="/portal/earnings" className="ds-label text-ds-link underline">Earnings, settlement &amp; payment history</Link></p>}
    </div>

    <Dialog open={!!action} onOpenChange={open => { if (!open && !busy) setAction(null); }}><DialogContent className="theme-portal">{action && <><DialogTitle>{COPY[action][0]}</DialogTitle><DialogDescription>{COPY[action][1]}</DialogDescription><div className="flex flex-wrap justify-end gap-2"><DsButton type="button" variant="secondary" disabled={busy} onClick={() => setAction(null)}>Close</DsButton><DsButton type="button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Continue'}</DsButton></div></>}</DialogContent></Dialog>
  </div>;
}
