import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { rideRequestSchema } from './request-schemas';
import { tripWaitTerms } from './trip-wait-terms';
/** Reuses immutable series occurrence keys for single provider submission retries. */
export const submitProviderOwnedTrip=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({request:rideRequestSchema,operationId:z.string().uuid(),workspaceId:z.string().uuid(),waitTerms:tripWaitTerms.optional()}).strict().parse(v)).handler(async({data,context})=>{
 const [{submitOwnedTrip},svc,{ensureTripLegMiles}]=await Promise.all([import('./provider-owned-submit.server'),import('./requests/request-service.server'),import('./leg-miles.server')]);
 return submitOwnedTrip({supabase:context.supabase as never,userId:context.userId,svc:svc as never,ensureMiles:ensureTripLegMiles},data);
});
