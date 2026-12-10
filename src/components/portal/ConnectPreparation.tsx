import {useState} from 'react';
import {toast} from 'sonner';
import {expressPayoutLink} from '@/lib/connect-express.functions';
import {getStripeEnvironment} from '@/lib/stripe';
import {usePortalPreview} from './preview-data';
import { useServerFn } from '@tanstack/react-start';
import { DsButton } from '@/components/ds/controls';
import { getWorkspaceConnectPreparation } from '@/lib/financial-preparation.functions';
import { usePortalQuery } from './preview-data';
export function ConnectPreparation({workspaceId,compact=false}:{workspaceId:string;compact?:boolean}) {
  const get=useServerFn(getWorkspaceConnectPreparation),link=useServerFn(expressPayoutLink),preview=usePortalPreview();
  const [busy,setBusy]=useState(false);
  async function open(action:"onboard"|"dashboard"){if(preview.active)return;const w=window.open("","_blank");if(!w){toast.error("Allow pop-ups to open Stripe securely.");return;}w.opener=null;setBusy(true);try{const r=await link({data:{workspaceId,environment:getStripeEnvironment(),action}});if("error"in r)throw new Error(r.error);w.location.href=r.url;}catch(e){w.close();toast.error(e instanceof Error?e.message:"Payout setup unavailable.");}finally{setBusy(false);}}
  const q=usePortalQuery({queryKey:['connect-preparation',workspaceId],queryFn:()=>get({data:{workspaceId,environment:'sandbox'}})});
  const d=q.data;
  if(compact)return <DsButton size="sm" variant="secondary" disabled={preview.active||busy} onClick={()=>open("dashboard")}>Open Stripe Express dashboard</DsButton>;
  return <section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">Stripe Express payouts</h2><div className="portal-business-body space-y-3">
    <p className="ds-body">{q.isError?'Readiness unavailable':d?.state??'Not started'}</p>
    <ul className="ds-support space-y-1"><li>Customer payments: {d?.customerReady?'Stripe readiness recorded':'Not ready'}</li><li>Network payouts: {d?.networkReady?'Stripe readiness recorded':'Not ready'}</li><li>Connect event verification: {d?.signingConfigured?'Configured':'Secure configuration required'}</li></ul>
    <div className="flex flex-wrap gap-2"><DsButton size="sm" disabled={preview.active||busy} onClick={()=>open("onboard")}>Set up / resume Stripe Express payouts</DsButton><DsButton size="sm" variant="secondary" disabled={preview.active||busy} onClick={()=>open("dashboard")}>Open Stripe Express dashboard</DsButton></div><p className="ds-support">Owner-only test setup. Account creation stays off until payout liability and test activation are approved; no live transactions are enabled.</p>
  </div></section>;
}