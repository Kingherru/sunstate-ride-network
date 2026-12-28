import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { PayoutsPanel } from "@/components/dashboard/PayoutsPanel";
import { NetworkSettlements } from "@/components/portal/NetworkSettlements";
import { PortalTabbedLayout } from "@/components/portal/PortalTabbedLayout";
import { usePortalPreview } from "@/components/portal/preview-data";
import { PreviewFinancialExamples } from './PreviewFinancialExamples';
import { ConnectPreparation } from './ConnectPreparation';
import { TripEarnings } from './TripEarnings';
import { EarningsBreakdown } from './EarningsBreakdown';
import { DsButton } from '@/components/ds/controls';

/** Settlement rows retain their own hold/payment actions; Trip Earnings keeps driver and referral entitlements separate. */
export function EarningsPayments({ userId, workspaceId }: { userId: string; workspaceId?: string }) {
  const [tab, setTab] = useState<"provider" | "drivers" | "payouts" | "breakdown">("provider");
  const preview = usePortalPreview(), navigate = useNavigate();
  return <div className="space-y-5"><PortalTabbedLayout label="Earnings sections" queryKey="view" value={tab} onChange={setTab} options={[
    { value: "provider", label: "Provider Earnings & Payments" }, { value: "drivers", label: "Trip Earnings" }, { value: "payouts", label: "Payout History" }, { value: "breakdown", label: "Earnings Breakdown" },
  ]}>
    <div className="portal-toolbar border-b border-ds-border pb-3"><p className="ds-support">Financial execution OFF · These records do not represent a bank balance.</p>{(workspaceId || preview.active) && <ConnectPreparation workspaceId={workspaceId ?? 'preview-ws'} compact />}<DsButton size="sm" variant="secondary" onClick={() => preview.active ? void navigate({ to: '.', search: (prev: Record<string, unknown>) => ({ ...prev, page: 'account', section: 'membership' }) }) : void navigate({ to: '/portal/account', search: { section: 'membership' } })}>Stripe Express Payment & Billing Settings</DsButton></div>
    {tab === "provider" ? <NetworkSettlements /> : tab === "drivers" ? <TripEarnings /> : tab === "breakdown" ? <EarningsBreakdown /> : preview.active ? <PreviewFinancialExamples section="payouts" /> : <PayoutsPanel userId={userId} />}
  </PortalTabbedLayout></div>;
}
