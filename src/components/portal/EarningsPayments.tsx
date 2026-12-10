import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { DriverEarningsPanel } from "@/components/dashboard/DriverEarningsPanel";
import { ProviderBalancePanel } from "@/components/dashboard/ProviderBalancePanel";
import { PayoutsPanel } from "@/components/dashboard/PayoutsPanel";
import { EarningsLedger } from "@/components/portal/EarningsLedger";
import { NetworkPayments } from '@/components/portal/NetworkPayments';
import { NetworkSettlements } from "@/components/portal/NetworkSettlements";
import { PortalTabbedLayout } from "@/components/portal/PortalTabbedLayout";
import { usePortalPreview } from "@/components/portal/preview-data";
import { PreviewFinancialExamples } from './PreviewFinancialExamples';
import { ConnectPreparation } from './ConnectPreparation';

/** One financial page: operational driver earnings are kept separate from Network settlement records. No cash-out or release controls. */
export function EarningsPayments({ userId,workspaceId }: { userId: string;workspaceId?:string }) {
  const [tab, setTab] = useState<"provider" | "drivers" | "payouts">("provider");
  const preview = usePortalPreview();
  return <div className="space-y-5"><PortalTabbedLayout label="Earnings sections" queryKey="view" value={tab} onChange={setTab} options={[
    { value: "provider", label: "Provider Earnings & Payments" }, { value: "drivers", label: "Driver & Contractor Earnings" }, { value: "payouts", label: "Payout History" },
  ]} >
    <div className="portal-toolbar border-b border-ds-border pb-3"><p className="ds-support">Financial execution OFF · These records do not represent a bank balance.</p>{(workspaceId||preview.active)&&<ConnectPreparation workspaceId={workspaceId??'preview-ws'} compact/>}<Link to="/portal/account" search={{section:'membership'}} className="ds-label font-semibold text-ds-primary underline">Stripe Express payouts & billing settings</Link></div>
    {tab === "provider" ? <div className="space-y-5"><NetworkSettlements /><section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">Referral payment actions</h2><div className="portal-business-body"><NetworkPayments /></div></section>
      <section id="transportation-balance" className="portal-business-section"><details><summary className="portal-business-heading ds-subheading uppercase cursor-pointer">Transportation balance</summary><div className="portal-business-body">{preview.active ? <PreviewFinancialExamples section="provider"/> : <ProviderBalancePanel />}</div></details></section></div>
      : preview.active ? <PreviewFinancialExamples section={tab}/>
      : tab === "drivers" ? <div className="space-y-5"><EarningsLedger /><DriverEarningsPanel /></div> : <PayoutsPanel userId={userId} />}</PortalTabbedLayout></div>;
}
