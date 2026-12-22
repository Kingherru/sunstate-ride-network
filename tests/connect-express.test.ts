import {afterEach,describe,it,expect,vi} from 'vitest';
// MOCKED Stripe and database: checks the server function's own boundary logic with synthetic ids only.
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b:any={middleware:()=>b,inputValidator:()=>b,handler:(h:any)=>h};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({getRequest:()=>new Request('http://localhost:8080/')}));
vi.mock('../src/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
const mocks=vi.hoisted(()=>({account:vi.fn(),link:vi.fn(),login:vi.fn(),bind:vi.fn(),stored:[] as any[]}));
vi.mock('../src/lib/stripe.server',()=>({createStripeClient:()=>({v2:{core:{accounts:{create:mocks.account},accountLinks:{create:mocks.link}}},accounts:{createLoginLink:mocks.login}}),getStripeErrorMessage:(e:any)=>e.message}));
// The admin read returns what the real filter would: the caller's own row plus any row bound to the requested business and environment.
vi.mock('../src/integrations/supabase/client.server',()=>({supabaseAdmin:{rpc:mocks.bind,from:()=>{const q:any={select:()=>q,or:(f:string)=>{const m=/user_id\.eq\.([^,]+),and\(workspace_id\.eq\.([^,]+),environment\.eq\.([^)]+)\)/.exec(f)!;return Promise.resolve({data:mocks.stored.filter(r=>r.user_id===m[1]||(r.workspace_id===m[2]&&r.environment===m[3])),error:null});}};return q;}}}));
import {expressPayoutLink} from '../src/lib/connect-express.functions';
const ws='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002';
function context(role:string|null='owner',userId='synthetic-owner-a',workspace:any={id:ws,account_type:'provider',status:'active'}){return {userId,supabase:{rpc:async()=>({data:role}),auth:{getUser:async()=>({data:{user:{email:'synthetic@example.invalid'}}})},from:()=>{const q:any={};for(const k of ['select','eq'])q[k]=()=>q;q.maybeSingle=async()=>({data:workspace});return q;}}};}
const mine=(extra:any={})=>({user_id:'synthetic-owner-a',stripe_account_id:'acct-synthetic',workspace_id:ws,environment:'sandbox',...extra});
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();mocks.stored=[];});
const call=(ctx:any,action='onboard',environment='sandbox',workspaceId=ws)=>(expressPayoutLink as any)({context:ctx,data:{workspaceId,action,environment}});
const on=()=>{vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED','true');vi.stubEnv('STRIPE_CONNECT_FEES_COLLECTOR','stripe');vi.stubEnv('STRIPE_CONNECT_LOSSES_COLLECTOR','stripe');};
const untouched=()=>{expect(mocks.account).not.toHaveBeenCalled();expect(mocks.link).not.toHaveBeenCalled();expect(mocks.login).not.toHaveBeenCalled();expect(mocks.bind).not.toHaveBeenCalled();};
describe('owner Express payout links',()=>{
 it('onboarding returns to the same Provider Settings payout section',async()=>{on();mocks.stored=[mine()];mocks.link.mockResolvedValue({url:'https://example.invalid/resume'});await call(context());expect(mocks.link).toHaveBeenCalledWith({account:'acct-synthetic',use_case:{type:'account_onboarding',account_onboarding:{configurations:['recipient'],refresh_url:'http://localhost:8080/portal/account?section=membership',return_url:'http://localhost:8080/portal/account?section=membership'}}});});
 it('staff, a removed owner and a non-provider or inactive business are denied before any Stripe or database call',async()=>{on();
  expect((await call(context('admin'))).error).toContain('owner');expect((await call(context('member'))).error).toContain('owner');expect((await call(context(null))).error).toContain('owner');
  expect((await call(context('owner','synthetic-owner-a',{id:ws,account_type:'facility',status:'active'}))).error).toContain('active provider');
  expect((await call(context('owner','synthetic-owner-a',{id:ws,account_type:'provider',status:'suspended'}))).error).toContain('active provider');untouched();});
 it('missing activation never creates accounts, and live stays closed for onboarding and dashboard even with the sandbox switch on',async()=>{
  expect((await call(context())).error).toContain('not activated');on();mocks.stored=[mine({environment:'live'})];
  expect((await call(context(),'onboard','live')).error).toContain('not activated');expect((await call(context(),'dashboard','live')).error).toContain('not activated');untouched();});
 it('new sandbox account uses Accounts v2 Express, a business idempotency key and the server-side binding',async()=>{on();mocks.account.mockResolvedValue({id:'acct-synthetic'});mocks.bind.mockResolvedValue({data:'created',error:null});mocks.link.mockResolvedValue({url:'https://example.invalid/onboard'});
  expect((await call(context())).url).toBe('https://example.invalid/onboard');expect((await call(context())).url).toBe('https://example.invalid/onboard'); // duplicate attempt before the first binding is visible
  expect(mocks.account).toHaveBeenCalledWith(expect.objectContaining({dashboard:'express'}),{idempotencyKey:`express-sandbox-${ws}`});expect(mocks.account).toHaveBeenCalledTimes(2);
  for(const c of mocks.bind.mock.calls)expect(c).toEqual(['bind_provider_payout_account',{_user:'synthetic-owner-a',_workspace:ws,_environment:'sandbox',_account:'acct-synthetic'}]);});
 it('a refused binding returns an error and no onboarding link',async()=>{on();mocks.account.mockResolvedValue({id:'acct-synthetic'});mocks.bind.mockResolvedValue({data:null,error:{message:'This business or account already has a payout binding'}});
  expect((await call(context())).error).toContain('could not be saved');expect(mocks.link).not.toHaveBeenCalled();});
 it('resume reuses the stored account and dashboard links are freshly requested',async()=>{on();mocks.stored=[mine()];mocks.link.mockResolvedValue({url:'https://example.invalid/resume'});mocks.login.mockResolvedValue({url:'https://example.invalid/dashboard'});const c=context();await call(c);await call(c,'dashboard');await call(c,'dashboard');expect(mocks.account).not.toHaveBeenCalled();expect(mocks.bind).not.toHaveBeenCalled();expect(mocks.login).toHaveBeenCalledTimes(2);expect(mocks.login).toHaveBeenCalledWith('acct-synthetic');});
 it('a stored account for another business or environment is refused',async()=>{on();mocks.stored=[mine({workspace_id:other})];expect((await call(context())).error).toContain('does not match');mocks.stored=[mine({environment:'live'})];expect((await call(context(),'dashboard')).error).toContain('does not match');untouched();});
 it('owner B cannot open or replace the account already bound to this business by owner A',async()=>{on();mocks.stored=[mine()];const b=context('owner','synthetic-owner-b');expect((await call(b,'dashboard')).error).toContain('does not match');expect((await call(b,'onboard')).error).toContain('does not match');untouched();});
 it('a dashboard link needs a completed binding',async()=>{on();expect((await call(context(),'dashboard')).error).toContain('Complete Stripe Express setup first');expect(mocks.login).not.toHaveBeenCalled();});
});
