import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
import {specialOverrides,mergeSpecialRates} from './payer-special-rate';
import {customerRateBook} from './provider-customer-pricing';
const scope=z.object({payerId:z.string().uuid()});
async function read(context:any,payerId:string){
 const {data:payer}=await context.supabase.from('payers').select('workspace_id').eq('id',payerId).eq('active',true).maybeSingle();
 if(!payer?.workspace_id)throw new Error('Payer unavailable.');
 const {data:allowed}=await context.supabase.rpc('business_record_access',{_ws:payer.workspace_id,_kind:'payers',_id:payerId,_level:'manage'});
 // The existing locked save RPC is the final write authority; the read is also workspace scoped.
 if(allowed!==true)throw new Error('Payer rates are limited to authorized provider managers.');
 const {readCustomerPricing}=await import('./provider-customer-pricing.server');
 const defaults=await readCustomerPricing(context.supabase,payer.workspace_id);
 const {data:rows,error}=await context.supabase.from('provider_customer_pricing_versions').select('*').eq('workspace_id',payer.workspace_id).eq('payer_id',payerId).order('version',{ascending:false}).limit(1);
 if(error)throw new Error('Payer rate unavailable.');
 return {workspaceId:payer.workspace_id,defaults:defaults.rates,expected:defaults.version,latest:rows?.[0]??null};
}
export const readPayerSpecialRate=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>scope.parse(v)).handler(async({data,context})=>{const r=await read(context,data.payerId);return {enabled:r.latest?.agreement_active===true,rates:r.latest?customerRateBook.parse(r.latest.rates):r.defaults};});
export const savePayerSpecialRate=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>scope.extend({enabled:z.boolean(),overrides:specialOverrides}).strict().parse(v)).handler(async({data,context})=>{
 const r=await read(context,data.payerId);
 if(!data.enabled && !r.latest?.agreement_active)return {ok:true};
 const rates=mergeSpecialRates(r.defaults,data.overrides,r.latest?customerRateBook.parse(r.latest.rates):r.defaults);
 if(r.latest?.agreement_active===data.enabled&&JSON.stringify(rates)===JSON.stringify(r.latest.rates))return {ok:true};
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const part=(key:string)=>parts.find(p=>p.type===key)?.value??'';const start=`${part('year')}-${part('month')}-${part('day')}`;
 const {error}=await context.supabase.rpc('save_payer_rate_version',{_workspace:r.workspaceId,_payer:data.payerId,_rates:rates,_start:start,_end:'9999-12-31',_active:data.enabled,_label:'Special payer rate',_notes:'Saved from payer editor; future quotes only',_expected:r.expected});
 if(error)throw new Error('Payer saved, but its rate was not saved. Reload the rate and retry; existing invoice prices remain unchanged.');
 return {ok:true};
});
// Capability only: never reads or returns rates, so unauthorized roles can safely ask.
export const payerRateAccess=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({payerId:z.string().uuid().optional()}).strict().parse(v)).handler(async({data,context}:any)=>{
 let workspaces:string[]=[];
 if(data.payerId){const {data:p}=await context.supabase.from('payers').select('workspace_id').eq('id',data.payerId).maybeSingle();if(p?.workspace_id)workspaces=[p.workspace_id];}
 else{const {data:m}=await context.supabase.from('workspace_members').select('workspace_id').eq('user_id',context.userId).is('removed_at',null);workspaces=(m??[]).map((r:any)=>r.workspace_id);}
 for(const ws of workspaces){const {data:ok,error}=await context.supabase.rpc('can_manage_provider_customer_pricing',{_workspace:ws});if(!error&&ok===true)return {allowed:true};}
 return {allowed:false};
});
