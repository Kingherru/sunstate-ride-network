import { describe, it, expect } from 'vitest';
import { submitOwnedTrip, type OwnedSubmitDeps } from '@/lib/provider-owned-submit.server';
import { submittedWaitTerms, WAIT_PRICE_REQUIRED, type TripWaitTerms } from '@/lib/trip-wait-terms';

const USER = 'user-1', WS = 'ws-1';
type Row = Record<string, unknown>;
function harness() {
  const rows: Row[] = [];
  const from = (table: string) => { const f: [string, unknown][] = []; const q = { select: () => q, eq: (k: string, v: unknown) => { f.push([k, v]); return q; }, maybeSingle: async () => ({ data: table === 'ride_requests' ? rows.find(r => f.every(([k, v]) => r[k] === v)) ?? null : null, error: null }) }; return q; };
  const deps: OwnedSubmitDeps = { userId: USER, supabase: { rpc: async () => ({ data: true }), from },
    svc: { resolveRequester: async () => ({ userId: USER, workspaceId: WS }), insertPassengerRequest: async (_request, own) => { const row = { id: `rr-${rows.length + 1}`, mfn_id: `MFN-R-${rows.length + 1}`, actor_user_id: own.actorUserId, workspace_id: own.workspaceId, series_id: own.series.id, series_index: own.series.index, copy_fingerprint: own.series.fingerprint, series_evidence: structuredClone(own.series.evidence) }; rows.push(row); return { ok: true, id: row.id, mfnId: row.mfn_id }; } } };
  return { rows, deps };
}
const request = { patientFirstName: 'Alex', patientLastName: 'Morgan', pickupDate: '2026-12-18' } as never;
const terms = (minutes: number, oneHourMinimum = false, rateCents: number | null = 4000): TripWaitTerms => ({ minutes, rateCents, unit: 'hour', oneHourMinimum });
const submit = (h: ReturnType<typeof harness>, op: string, waitTerms?: TripWaitTerms) => submitOwnedTrip(h.deps, { request, operationId: op, workspaceId: WS, ...(waitTerms ? { waitTerms } : {}) });

describe('ordinary provider Submit keeps wait terms without a quote', () => {
  it('saves $40/hour × 30 min = $20 with the request and reads it back exactly', async () => {
    const h = harness(); const r = await submit(h, 'op-1', terms(30));
    expect(h.rows).toHaveLength(1); expect(h.rows[0]?.['series_evidence']).toMatchObject({ intent: 'provider_owned_single', count: 1, providerWaitTerms: terms(30) });
    expect(submittedWaitTerms(h.rows[0]?.['series_evidence'])).toEqual({ ...terms(30), billedMinutes: 30, feeCents: 2000 }); expect(r.id).toBe('rr-1');
  });
  it('bills $40 once with the one-hour minimum', async () => { const h = harness(); await submit(h, 'op-1', terms(30, true)); expect(submittedWaitTerms(h.rows[0]?.['series_evidence'])).toMatchObject({ billedMinutes: 60, feeCents: 4000, oneHourMinimum: true }); });
  it('same submission retried returns the same request and does not duplicate or alter the wait', async () => {
    const h = harness(); const a = await submit(h, 'op-1', terms(30)); const b = await submit(h, 'op-1', terms(30));
    expect(b.id).toBe(a.id); expect(h.rows).toHaveLength(1);
    await expect(submit(h, 'op-1', terms(30, true))).rejects.toThrow('Trip already saved'); await expect(submit(h, 'op-1')).rejects.toThrow('Trip already saved');
    expect(submittedWaitTerms(h.rows[0]?.['series_evidence'])?.feeCents).toBe(2000);
  });
  it('refuses a positive wait without a price and saves nothing', async () => { const h = harness(); await expect(submit(h, 'op-1', terms(30, false, null))).rejects.toThrow(WAIT_PRICE_REQUIRED); expect(h.rows).toHaveLength(0); });
  it('zero wait saves a $0 fee, even with the minimum', async () => { const h = harness(); await submit(h, 'op-1', terms(0, true)); expect(submittedWaitTerms(h.rows[0]?.['series_evidence'])).toMatchObject({ minutes: 0, billedMinutes: 0, feeCents: 0 }); });
  it('submissions without terms keep the original fingerprint, evidence and retry', async () => {
    const h = harness(); await submit(h, 'op-1'); const legacy = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(request))))).map(b => b.toString(16).padStart(2, '0')).join('');
    expect(h.rows[0]?.['copy_fingerprint']).toBe(legacy); expect(h.rows[0]?.['series_evidence']).toEqual({ intent: 'provider_owned_single', count: 1 });
    expect(submittedWaitTerms(h.rows[0]?.['series_evidence'])).toBeNull(); expect((await submit(h, 'op-1')).id).toBe('rr-1'); expect(h.rows).toHaveLength(1);
  });
});
