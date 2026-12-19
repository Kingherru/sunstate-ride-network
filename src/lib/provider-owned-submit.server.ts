import type { RideRequestInput } from './request-schemas';
import { type TripWaitTerms, waitLineCents, PROVIDER_WAIT_KEY } from './trip-wait-terms';

type Inserted = { ok: true; id: string; mfnId: string | null } | { ok: false };
export type OwnedSubmitDeps = {
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown }>; from: (table: string) => any };
  userId: string;
  svc: { resolveRequester: () => Promise<{ userId: string | null; workspaceId: string | null }>; insertPassengerRequest: (request: RideRequestInput, own: any) => Promise<Inserted> };
  ensureMiles?: (tripId: string) => Promise<unknown>;
};
const sha = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))).map(b => b.toString(16).padStart(2, '0')).join('');

/** Ordinary provider Submit. Wait terms are retained with the request in the same insert and bound into the retry fingerprint; no quote, invoice or amount is created. */
export async function submitOwnedTrip(deps: OwnedSubmitDeps, data: { request: RideRequestInput; operationId: string; workspaceId: string; waitTerms?: TripWaitTerms | undefined }) {
  const { data: can } = await deps.supabase.rpc('can_manage_provider_customer_pricing', { _workspace: data.workspaceId });
  if (!can) throw new Error('Active provider owner or administrator required.');
  const requester = await deps.svc.resolveRequester();
  if (requester.userId !== deps.userId || requester.workspaceId !== data.workspaceId) throw new Error('Creating workspace unavailable.');
  // Throws for a positive wait without a price: an unknown rate is never saved as $0.
  const terms = data.waitTerms; if (terms) waitLineCents(terms);
  const read = () => deps.supabase.from('ride_requests').select('id,mfn_id,copy_fingerprint').eq('actor_user_id', deps.userId).eq('workspace_id', data.workspaceId).eq('series_id', data.operationId).eq('series_index', 0).maybeSingle();
  const { data: prior, error } = await read(); if (error) throw new Error('Could not check submission retry.');
  // Submissions without terms keep the original fingerprint so earlier retries still match.
  const fingerprint = await sha(terms ? JSON.stringify({ request: data.request, [PROVIDER_WAIT_KEY]: terms }) : JSON.stringify(data.request));
  if (prior && prior.copy_fingerprint !== fingerprint) throw new Error('Trip already saved. Start a new trip rather than altering a submission retry.');
  let id: string | undefined = prior?.id, mfnId: string | null | undefined = prior?.mfn_id;
  if (!id) {
    const r = await deps.svc.insertPassengerRequest(data.request, { requesterUserId: deps.userId, actorUserId: deps.userId, workspaceId: data.workspaceId, submittedVia: 'portal', skipNotify: true, series: { id: data.operationId, index: 0, fingerprint, evidence: { intent: 'provider_owned_single', count: 1, ...(terms ? { [PROVIDER_WAIT_KEY]: terms } : {}) } } });
    if (r.ok) { id = r.id; mfnId = r.mfnId; } else { const { data: retry } = await read(); id = retry?.id; mfnId = retry?.mfn_id; }
  }
  if (!id) throw new Error('Trip not saved. Review the request and retry.');
  const { data: trip } = await deps.supabase.from('trips').select('id').eq('ride_request_id', id).maybeSingle();
  if (trip && deps.ensureMiles) await deps.ensureMiles(trip.id);
  return { ok: true as const, id, mfnId, tripId: (trip?.id ?? null) as string | null, ownedOperation: true };
}
