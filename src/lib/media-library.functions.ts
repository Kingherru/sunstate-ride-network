import {createServerFn} from '@tanstack/react-start';
import {z} from 'zod';
import {requireSupabaseAuth} from '@/integrations/supabase/auth-middleware';
export const listProviderMedia=createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({workspaceId:z.string().uuid()}).strict().parse(v)).handler(async({data,context})=>{const {listMedia}=await import('./media-library.server');return listMedia(context,data.workspaceId);});
export const uploadProviderMedia=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>{if(!(v instanceof FormData))throw new Error('Choose a file.');return v;}).handler(async({data,context})=>{const {uploadMedia}=await import('./media-library.server');return uploadMedia(context,data);});
export const openProviderMedia=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({id:z.string().uuid(),source:z.enum(['library','driver','credential'])}).strict().parse(v)).handler(async({data,context})=>{const {openMedia}=await import('./media-library.server');return openMedia(context,data.id,data.source);});
