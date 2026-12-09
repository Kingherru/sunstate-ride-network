import {afterEach,describe,it,expect,vi} from 'vitest';
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{const b:any={middleware:()=>b,inputValidator:()=>b,handler:(h:any)=>h};return b;}}));
vi.mock('@tanstack/react-start/server',()=>({getRequest:()=>new Request('http://localhost:8080/')}));
vi.mock('../src/integrations/supabase/auth-middleware',()=>({requireSupabaseAuth:{}}));
const mocks=vi.hoisted(()=>({account:vi.fn(),link:vi.fn(),login:vi.fn(),upsert:vi.fn()}));
vi.mock('../src/lib/stripe.server',()=>({createStripeClient:()=>({v2:{core:{accounts:{create:mocks.account},accountLinks:{create:mocks.link}}},accounts:{createLoginLink:mocks.login}}),getStripeErrorMessage:(e:any)=>e.message}));
vi.mock('../src/integrations/supabase/client.server',()=>({supabaseAdmin:{from:()=>({upsert:mocks.upsert})}}));
import {expressPayoutLink} from '../src/lib/connect-express.functions';
const ws='00000000-0000-4000-8000-000000000001';
function context(role='owner',existing:any=null){return {userId:'synthetic-owner',supabase:{rpc:async()=>({data:role}),auth:{getUser:async()=>({data:{user:{email:'synthetic@example.invalid'}}})},from:(table:string)=>{const q:any={};for(const k of ['select','eq'])q[k]=()=>q;q.maybeSingle=async()=>({data:table==='workspaces'?{id:ws,account_type:'provider',status:'active'}:existing});return q;}}};}
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks();});
const call=(ctx:any,action='onboard',environment='sandbox')=>(expressPayoutLink as any)({context:ctx,data:{workspaceId:ws,action,environment}});
describe('owner Express payout links',()=>{
 it('partner denial happens before Stripe account or dashboard calls',async()=>{expect((await call(context('admin'))).error).toContain('owner');expect(mocks.account).not.toHaveBeenCalled();expect(mocks.login).not.toHaveBeenCalled();});
 it('missing activation and live environment never create real accounts',async()=>{expect((await call(context())).error).toContain('not activated');vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED','true');expect((await call(context(),'onboard','live')).error).toContain('not activated');expect(mocks.account).not.toHaveBeenCalled();});
 it('new sandbox account uses Accounts v2 Express and a business idempotency key',async()=>{vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED','true');vi.stubEnv('STRIPE_CONNECT_FEES_COLLECTOR','stripe');vi.stubEnv('STRIPE_CONNECT_LOSSES_COLLECTOR','stripe');mocks.account.mockResolvedValue({id:'acct-synthetic'});mocks.upsert.mockResolvedValue({error:null});mocks.link.mockResolvedValue({url:'https://example.invalid/onboard'});expect((await call(context())).url).toBe('https://example.invalid/onboard');expect(mocks.account).toHaveBeenCalledWith(expect.objectContaining({dashboard:'express'}),{idempotencyKey:`express-sandbox-${ws}`});});
 it('resume reuses stored account and dashboard links are freshly requested',async()=>{vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED','true');const c=context('owner',{stripe_account_id:'acct-synthetic',workspace_id:ws,environment:'sandbox'});mocks.link.mockResolvedValue({url:'https://example.invalid/resume'});mocks.login.mockResolvedValue({url:'https://example.invalid/dashboard'});await call(c);await call(c,'dashboard');await call(c,'dashboard');expect(mocks.account).not.toHaveBeenCalled();expect(mocks.login).toHaveBeenCalledTimes(2);});
 it('stored account from another workspace is refused',async()=>{vi.stubEnv('STRIPE_CONNECT_SANDBOX_ENABLED','true');expect((await call(context('owner',{workspace_id:'foreign',environment:'sandbox'}))).error).toContain('does not match');expect(mocks.link).not.toHaveBeenCalled();});
});
