import {describe,it,expect,vi} from 'vitest';
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b:any={middleware:()=>b,inputValidator:()=>b,handler:(h:any)=>h};return b;}}));
vi.mock('../src/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
import {submitPayer} from '../src/lib/payer-save-flow';
import {payerRateAccess} from '../src/lib/payer-special-rate.functions';
const id='00000000-0000-4000-8000-000000000001';
function run(rate:any,savedId:string|undefined=id){const update=vi.fn(async()=>({ok:true})),create=vi.fn(async()=>({id})),saveRate=vi.fn(async()=>({ok:true})),overrides=vi.fn(()=>({}));return {p:submitPayer({savedId,payload:{name:'Acme',phone:'1',notes:'n'},rate,overrides,update,create,saveRate,remember:()=>{}}),update,create,saveRate,overrides};}
describe('payer contact save decoupled from special rate',()=>{
 it('staff with payer manage saves contact details without any rate call',async()=>{const f=run({allowed:false,read:'pending',enabled:false,loadedEnabled:false});await f.p;expect(f.update).toHaveBeenCalledWith({data:expect.objectContaining({id,name:'Acme',phone:'1',notes:'n'})});expect(f.saveRate).not.toHaveBeenCalled();expect(f.overrides).not.toHaveBeenCalled();});
 it('owner with failed rate read saves contact and leaves existing rate untouched',async()=>{const f=run({allowed:true,read:'error',enabled:false,loadedEnabled:false});expect((await f.p).rateSkipped).toBe(true);expect(f.update).toHaveBeenCalled();expect(f.saveRate).not.toHaveBeenCalled();});
 it('owner with pending read does not write rate',async()=>{const f=run({allowed:true,read:'pending',enabled:true,loadedEnabled:true});await f.p;expect(f.saveRate).not.toHaveBeenCalled();});
 it('owner with loaded rate still edits special rate',async()=>{const f=run({allowed:true,read:'ready',enabled:true,loadedEnabled:false});await f.p;expect(f.saveRate).toHaveBeenCalledWith({data:expect.objectContaining({payerId:id,enabled:true})});});
 it('owner unchanged disabled rate makes no rate write',async()=>{const f=run({allowed:true,read:'ready',enabled:false,loadedEnabled:false});await f.p;expect(f.saveRate).not.toHaveBeenCalled();});
 it('failed payer update (view-only) throws before any rate call',async()=>{const saveRate=vi.fn();await expect(submitPayer({savedId:id,payload:{},rate:{allowed:true,read:'ready',enabled:true,loadedEnabled:true},overrides:()=>({}),update:async()=>({error:'Not allowed'}),create:async()=>({}),saveRate,remember:()=>{}})).rejects.toThrow('Not allowed');expect(saveRate).not.toHaveBeenCalled();});
 it('capability check never reads rate tables',async()=>{const tables:string[]=[];const rpc=vi.fn(async()=>({data:false,error:null}));const ctx={userId:'u',supabase:{rpc,from:(t:string)=>{tables.push(t);const q:any={select:()=>q,eq:()=>q,is:async()=>({data:[{workspace_id:id}]}),maybeSingle:async()=>({data:{workspace_id:id}})};return q;}}};expect(await (payerRateAccess as any)({data:{payerId:id},context:ctx})).toEqual({allowed:false});expect(tables).toEqual(['payers']);expect(rpc).toHaveBeenCalledWith('can_manage_provider_customer_pricing',{_workspace:id});});
});
