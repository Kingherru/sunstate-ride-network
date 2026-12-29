import { useNavigate, useRouterState } from "@tanstack/react-router";
import { PayoutsPanel } from "@/components/dashboard/PayoutsPanel";
import { NetworkSettlements } from "@/components/portal/NetworkSettlements";
import { usePortalPreview } from "@/components/portal/preview-data";
import { PreviewFinancialExamples } from './PreviewFinancialExamples';
import { ConnectPreparation } from './ConnectPreparation';
import { TripEarnings } from './TripEarnings';
import { EarningsBreakdown } from './EarningsBreakdown';
import './SplitView.css';

const TABS = [["provider", "Provider earnings & payments"], ["drivers", "Trip earnings"], ["payouts", "Payout history"], ["breakdown", "Earnings breakdown"]] as const;
type Tab = (typeof TABS)[number][0];

/** Settlement rows retain their own hold/payment actions; Trip Earnings keeps driver and referral entitlements separate. The tab lives in `?view=`. */
export function EarningsPayments({ userId, workspaceId }: { userId: string; workspaceId?: string }) {
  const preview = usePortalPreview(), navigate = useNavigate();
  const view = useRouterState({ select: s => String((s.location.search as Record<string, unknown>)["view"] ?? "") });
  const tab: Tab = TABS.find(t => t[0] === view)?.[0] ?? "provider";
  const go = (next: Tab) => void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, view: next }), resetScroll: false } as never);
  const back = () => go("provider");
  return <div className="psv-board psv-earnings" data-split-board={tab}>
    <div className="psv-bar"><div className="psv-grow"><h2 className="psv-title">Earnings &amp; Payments</h2><p>Financial execution OFF · These records do not represent a bank balance.</p></div>
      {(workspaceId || preview.active) && <ConnectPreparation workspaceId={workspaceId ?? 'preview-ws'} compact />}
      <button type="button" className="psv-btn" onClick={() => preview.active ? void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, page: 'account', section: 'membership' }) }) : void navigate({ to: '/portal/account', search: { section: 'membership' } })}>Stripe Express Payment &amp; Billing Settings</button></div>
    <div className="psv-tabs" role="tablist" aria-label="Earnings sections">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={id === tab} data-board-tab={id} onClick={() => go(id)}>{label}</button>)}</div>
    <div className="psv-panel" role="tabpanel" aria-label={TABS.find(t => t[0] === tab)?.[1]}>
      {tab === "provider" ? <NetworkSettlements onBack={back} /> : tab === "drivers" ? <TripEarnings onBack={back} /> : tab === "breakdown" ? <EarningsBreakdown onBack={back} /> : <div>
        <div className="psv-tools"><small>Payout history · each payout keeps its own status and is separate from settlements.</small><span className="psv-grow" /><button type="button" className="psv-btn psv-small" onClick={back}>‹ Back to overview</button></div>
        {preview.active ? <PreviewFinancialExamples section="payouts" /> : <PayoutsPanel userId={userId} />}</div>}
    </div>
  </div>;
}
