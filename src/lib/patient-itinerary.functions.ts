import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const listProviderPatientItinerary=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({patientId:z.string().uuid()}).strict().parse(v)).handler(async({context,data})=>{
 const {providerPatientItinerary}=await import('./itinerary-read.server');return providerPatientItinerary(context,data.patientId);
});
export const listOwnPatientItinerary=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {ownPatientItinerary}=await import('./itinerary-read.server');return ownPatientItinerary(context);
});
