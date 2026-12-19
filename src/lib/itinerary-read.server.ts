import { patientBooking, type PatientBooking, type QuoteWait } from './patient-itinerary';
import type { LegRow } from './schedule-legs';
/** Successful empty page ends reads; errors never become partial exports. */
export async function readAllPages<T>(page:(offset:number)=>Promise<T[]>):Promise<T[]>{const out:T[]=[];for(;;){const rows=await page(out.length);if(!rows.length)return out;out.push(...rows);}}
export const ITINERARY_REQUEST_COLUMNS='id,mfn_id,saved_patient_id,workspace_id,patient_workspace_id,trip_kind,transport_type,trip_type,status,pickup_date,pickup_time,pickup_address,pickup_address_details,pickup_unit,pickup_access_code,dropoff_unit,dropoff_access_code,pickup_city,pickup_state,pickup_zip,pickup_timezone,dropoff_address,dropoff_city,dropoff_state,dropoff_zip,dropoff_timezone,appointment_time,round_trip,return_date,return_pickup_time,return_dropoff_time,return_pickup_building,return_pickup_suite,additional_stops,requested_wait_minutes,patient_first_name,patient_last_name,service_level,needs_wheelchair,trip_billing_first_name,trip_billing_last_name,trip_billing_email,trip_billing_phone';
export const ITINERARY_TRIP_COLUMNS='id,ride_request_id,display_id,status,pickup_date,pickup_time,pickup_address,pickup_address_details,pickup_unit,pickup_access_code,dropoff_unit,dropoff_access_code,pickup_city,pickup_state,pickup_zip,pickup_timezone,dropoff_address,dropoff_city,dropoff_state,dropoff_zip,dropoff_timezone,appointment_time,round_trip,return_date,return_pickup_time,return_dropoff_time,return_dropoff_at,estimated_dropoff_at,return_pickup_building,return_pickup_suite,additional_stops,requested_wait_minutes,patient_first_name,patient_last_name,transport_type,service_level,needs_wheelchair,wait_minutes,cost_total,cost_breakdown,leg_miles,customer_driver_withheld';
export async function readItinerary(db:any,requests:Record<string,unknown>[],invoiceDb=db):Promise<PatientBooking[]>{
 const out:PatientBooking[]=[];
 for(const request of requests){
  const {data:trips,error}=await db.from('trips').select(ITINERARY_TRIP_COLUMNS).eq('ride_request_id',request['id']).order('created_at',{ascending:false}).limit(1);if(error)throw new Error('Itinerary unavailable.');
  const trip=trips?.[0];let legs:LegRow[]=[];
  if(trip){legs=await readAllPages(async offset=>{const {data,error}=await db.from('trip_schedule_legs').select('id,trip_id,leg_key,leg_date,start_time,end_time,status,retired_at').eq('trip_id',trip.id).is('retired_at',null).order('id').range(offset,offset+199);if(error)throw new Error('Itinerary unavailable.');return data??[];});}
  const {data:invoices,error:ie}=await invoiceDb.rpc('list_request_invoices',{_request:request['id']});if(ie)throw new Error('Itinerary price unavailable.');
  const invoice=invoices?.[0]??null;
  // Wait terms come only from the immutable quote attached to an invoice this caller was already allowed to read (row-level access rechecked by the read itself).
  let quote:QuoteWait|null=null;
  if(invoice?.id){const {data:doc}=await invoiceDb.from('trip_invoice_documents').select('quote_snapshot').eq('id',invoice.id).maybeSingle();const q=doc?.quote_snapshot as Record<string,any>|null|undefined;const t=q?.['trip'];if(t&&typeof t==='object')quote={waitTerms:t['waitTerms'],waitMinutes:t['waitMinutes'],savedUnit:q?.['pricingSnapshot']?.['rates']?.[String(t['service'])]?.['wait_unit']};}
  // Only preauthorized customer-facing assignment details; never read driver names/pay from private Fleet records.
  const row={...request,...(trip??{}),id:request['id'],trip_identity:trip?.id??request['id']};
  const {data:access}=await invoiceDb.rpc('patient_request_access',{_request:request['id']});
  if(access){const {data:snap,error:se}=await invoiceDb.rpc('patient_request_snapshot',{_request:request['id']});if(se)throw new Error('Itinerary unavailable.');if(snap){row.provider_name=snap.providerName;row.provider_phone=snap.contacts?.dispatchPhone??null;if(!trip?.customer_driver_withheld&&snap.contacts?.driverName)row.patient_assignments=[{key:'outbound',driver:snap.contacts.driverName,vehicle:snap.vehicleName??''}];}}
  out.push(patientBooking(row,legs,invoice,quote));
 }
 return out;
}

export async function providerPatientItinerary(context:{supabase:any;userId:string},patientId:string){
 const {data:patient,error}=await context.supabase.from('saved_patients').select('id,workspace_id,owner_id,kind,active').eq('id',patientId).maybeSingle();if(error||!patient||patient.kind!=='patient'||patient.active===false)throw new Error('Patient itinerary unavailable.');
 // Patient visibility alone never grants workspace trip reads: every booking/leg remains read through caller RLS, exact patient and workspace.
 const requests=await readAllPages<Record<string,unknown>>(async offset=>{let q=context.supabase.from('ride_requests').select(ITINERARY_REQUEST_COLUMNS).eq('saved_patient_id',patient.id);q=patient.workspace_id?q.eq('workspace_id',patient.workspace_id):q.eq('requester_user_id',patient.owner_id);const {data,error}=await q.order('id').range(offset,offset+199);if(error)throw new Error('Patient itinerary unavailable.');return data??[];});
 return readItinerary(context.supabase,requests);
}
export async function ownPatientItinerary(context:{supabase:any;userId:string}){
 const {data:members,error}=await context.supabase.from('workspace_members').select('workspace_id,role,is_contractor,workspaces!inner(account_type,status)').eq('user_id',context.userId).is('removed_at',null);if(error)throw new Error('Your itinerary is unavailable.');
 const ids=(members??[]).filter((m:any)=>m.role==='owner'&&!m.is_contractor&&m.workspaces.account_type==='private_pay'&&m.workspaces.status==='active').map((m:any)=>m.workspace_id);if(!ids.length)return [];
 // Exact patient ownership is re-attested for every request before privileged snapshot enrichment. No new table policy or contact-derived access.
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const requests=await readAllPages<Record<string,unknown>>(async offset=>{const {data,error}=await supabaseAdmin.from('ride_requests').select(ITINERARY_REQUEST_COLUMNS).or(`patient_workspace_id.in.(${ids.join(',')}),and(patient_workspace_id.is.null,workspace_id.in.(${ids.join(',')}),requester_user_id.eq.${context.userId})`).order('id').range(offset,offset+199);if(error)throw new Error('Your itinerary is unavailable.');return data??[];});
 const allowed=[];for(const r of requests){const {data:ok,error}=await context.supabase.rpc('patient_request_access',{_request:r.id});if(error)throw new Error('Your itinerary is unavailable.');if(ok===true)allowed.push(r);}
 return readItinerary(supabaseAdmin,allowed,context.supabase);
}
