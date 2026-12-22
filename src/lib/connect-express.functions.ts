import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
const scope = z.object({ workspaceId:z.string().uuid(), environment:z.enum(['sandbox','live']), action:z.enum(['onboard','dashboard']) }).strict();
export const expressPayoutLink = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>scope.parse(v)).handler(async({data,context}):Promise<{url:string}|{error:string}>=>{
  try {
    const {ownerPayoutAccount,currentPayoutGate}=await import('./payout-activation.server');
    const {requireProviderOwner}=await import('./provider-financial-access.server');
    await requireProviderOwner(context,data.workspaceId);
    // Live Express onboarding and dashboard links stay closed until separately approved; sandbox needs its explicit switch.
    const gate=currentPayoutGate(data.action==='dashboard'?'express_dashboard':'express_onboarding',data.environment);
    if(!gate.open || gate.environment!=='sandbox') return {error:'Stripe Express payouts are prepared but not activated. No account or link was created.'};
    const {createStripeClient,getStripeErrorMessage}=await import('./stripe.server');
    const stripe=createStripeClient(gate.environment);
    // The binding comes from server state for this exact owner, business and environment; the browser never supplies or reads the account id.
    let id=await ownerPayoutAccount(context,data.workspaceId,gate.environment);
    if(data.action==='dashboard') {
      if(!id)throw new Error('Complete Stripe Express setup first.');
      const link=await stripe.accounts.createLoginLink(id);
      return {url:link.url};
    }
    if(!id){
      const fees=process.env['STRIPE_CONNECT_FEES_COLLECTOR'], losses=process.env['STRIPE_CONNECT_LOSSES_COLLECTOR'];
      if((fees!=='application'&&fees!=='stripe') || (losses!=='application'&&losses!=='stripe'))throw new Error('Owner-approved payout liability configuration is required before creating an account.');
      const {data:{user}}=await context.supabase.auth.getUser();
      if(!user?.email)throw new Error('An owner email is required.');
      const account=await stripe.v2.core.accounts.create({dashboard:'express',contact_email:user.email,identity:{country:'US'},configuration:{recipient:{capabilities:{stripe_balance:{stripe_transfers:{requested:true}}}}},defaults:{responsibilities:{fees_collector:fees,losses_collector:losses}},metadata:{workspaceId:data.workspaceId,userId:context.userId}}, {idempotencyKey:`express-${gate.environment}-${data.workspaceId}`});
      id=account.id;
      const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
      // Repeating the same attempt returns the existing binding; a conflicting business, environment or account is refused in the database.
      const saved=await supabaseAdmin.rpc('bind_provider_payout_account',{_user:context.userId,_workspace:data.workspaceId,_environment:gate.environment,_account:id});
      if(saved.error)throw new Error('Payout setup could not be saved. Retry to resume the same account.');
    }
    const origin=new URL(getRequest().url).origin;
    try {
      const link=await stripe.v2.core.accountLinks.create({account:id,use_case:{type:'account_onboarding',account_onboarding:{configurations:['recipient'],refresh_url:`${origin}/portal/account?section=membership`,return_url:`${origin}/portal/account?section=membership`}}});
      return {url:link.url};
    } catch(e){return {error:getStripeErrorMessage(e)};}
  } catch(e){const {getStripeErrorMessage}=await import('./stripe.server');return {error:getStripeErrorMessage(e)};}
});
