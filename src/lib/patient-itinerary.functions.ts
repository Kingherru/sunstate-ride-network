import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const listProviderPatientItinerary=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({patientId:z.string().uuid()}).strict().parse(v)).handler(async({context,data})=>{
 const {readAllPages,readItinerary,ITINERARY_REQUEST_COLUMNS}=await import('./itinerary-read.server');
 const {data:patient,error}=await context.supabase.from('saved_patients').select('id,workspace_id,owner_id,kind,active').eq('id',data.patientId).maybeSingle();if(error||!patient||patient.kind!=='patient'||patient.active===false)throw new Error('Patient itinerary unavailable.');
 // Patient visibility alone never grants workspace trip reads: every booking/leg remains read through caller RLS, exact patient and workspace.
 const requests=await readAllPages(async offset=>{let q=context.supabase.from('ride_requests').select(ITINERARY_REQUEST_COLUMNS).eq('saved_patient_id',patient.id);q=patient.workspace_id?q.eq('workspace_id',patient.workspace_id):q.eq('requester_user_id',patient.owner_id);const {data,error}=await q.order('id').range(offset,offset+199);if(error)throw new Error('Patient itinerary unavailable.');return data??[];});
 return readItinerary(context.supabase,requests);
});
export const listOwnPatientItinerary=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data:members,error}=await context.supabase.from('workspace_members').select('workspace_id,role,is_contractor,workspaces!inner(account_type,status)').eq('user_id',context.userId).is('removed_at',null);if(error)throw new Error('Your itinerary is unavailable.');
 const ids=(members??[]).filter(m=>m.role==='owner'&&!m.is_contractor&&m.workspaces.account_type==='private_pay'&&m.workspaces.status==='active').map(m=>m.workspace_id);if(!ids.length)return [];
 const {readAllPages,readItinerary,ITINERARY_REQUEST_COLUMNS}=await import('./itinerary-read.server');
 // Exact patient ownership is re-attested for every request before privileged snapshot enrichment. No new table policy or contact-derived access.
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const requests=await readAllPages(async offset=>{const {data,error}=await supabaseAdmin.from('ride_requests').select(ITINERARY_REQUEST_COLUMNS).or(`patient_workspace_id.in.(${ids.join(',')}),and(patient_workspace_id.is.null,workspace_id.in.(${ids.join(',')}),requester_user_id.eq.${context.userId})`).order('id').range(offset,offset+199);if(error)throw new Error('Your itinerary is unavailable.');return data??[];});
 const allowed=[];for(const r of requests){const {data:ok,error}=await context.supabase.rpc('patient_request_access',{_request:r.id});if(error)throw new Error('Your itinerary is unavailable.');if(ok===true)allowed.push(r);}
 return readItinerary(supabaseAdmin,allowed,context.supabase);
});
