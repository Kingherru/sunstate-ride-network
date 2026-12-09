import {describe,it,expect,vi} from 'vitest';
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b:any={middleware:()=>b,inputValidator:()=>b,handler:(h:any)=>h};return b;}}));
vi.mock('../src/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
vi.mock('../src/lib/provider-customer-pricing.server',async()=>{const {customerRatesFromLegacy}=await import('../src/lib/provider-customer-pricing');return {readCustomerPricing:async()=>({rates:customerRatesFromLegacy({base_pickup:25,per_mile:2}),version:3})};});
import {savePayerSpecialRate} from '../src/lib/payer-special-rate.functions';
import {customerRatesFromLegacy} from '../src/lib/provider-customer-pricing';
import {specialOverrides} from '../src/lib/payer-special-rate';
const id='00000000-0000-4000-8000-000000000001';
function context(allowed=true,active=false){const rpc=vi.fn(async(name:string)=>({data:name==='business_record_access'?allowed:null,error:null}));return {rpc,context:{supabase:{rpc,from:(name:string)=>{const q:any={};for(const k of ['select','eq','order','limit'])q[k]=()=>q;q.maybeSingle=async()=>({data:{workspace_id:id}});q.then=(resolve:any)=>resolve({data:active?[{agreement_active:true,rates:customerRatesFromLegacy({base_pickup:50}),version:2}]:[],error:null});return q;}}}};}
const blank=specialOverrides.parse(Object.fromEntries(['ambulatory','wheelchair','stretcher','medical_delivery'].map(s=>[s,{base_cents:null,minimum_cents:null,per_mile_cents:null,wait_cents:null}])));
describe('actual payer rate save boundary',()=>{
 it('writes an enabled special rate to the existing locked version RPC',async()=>{const f=context();const overrides=structuredClone(blank);overrides.ambulatory.base_cents=0;await (savePayerSpecialRate as any)({data:{payerId:id,enabled:true,overrides},context:f.context});expect(f.rpc).toHaveBeenCalledWith('save_payer_rate_version',expect.objectContaining({_payer:id,_workspace:id,_active:true,_expected:3,_rates:expect.objectContaining({ambulatory:expect.objectContaining({base_cents:0,per_mile_cents:200})})}));});
 it('turning off an existing special rate appends inactive version rather than repricing invoices',async()=>{const f=context(true,true);await (savePayerSpecialRate as any)({data:{payerId:id,enabled:false,overrides:blank},context:f.context});expect(f.rpc).toHaveBeenCalledWith('save_payer_rate_version',expect.objectContaining({_active:false}));expect(f.rpc.mock.calls.map(c=>c[0])).not.toContain('update_invoice');});
 it('partner denial never writes a price version',async()=>{const f=context(false);await expect((savePayerSpecialRate as any)({data:{payerId:id,enabled:true,overrides:blank},context:f.context})).rejects.toThrow('authorized');expect(f.rpc.mock.calls.map(c=>c[0])).toEqual(['business_record_access']);});
});
