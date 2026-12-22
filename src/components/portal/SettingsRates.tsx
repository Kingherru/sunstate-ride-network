import { useEffect, useMemo, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { DsButton, DsCheckbox, DsField, DsInput, DsSelect } from '@/components/ds/controls';
import { getCustomerPricing, saveServiceRates } from '@/lib/provider-customer-pricing.functions';
import { RATE_COLUMNS, RATE_COLUMN_HINT, RATE_COLUMN_KEYS, RATE_FIELDS, RATE_SERVICES, RATE_SERVICE_KEYS, centsFromInput, dollars, mileageCents, parseHolidayList, serviceRatesFromLegacy, serviceRatesV2, type RateColumn, type RateColumnKey, type RateService, type ServiceRatesV2 } from '@/lib/rate-book-v2';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';

type DraftTier = { above: string; price: string; whole: boolean };
type DraftColumn = { amounts: Record<string, string>; unit: RateColumn['wait_unit']; minimum: boolean; tiers: DraftTier[] };
type Draft = { columns: Record<RateColumnKey, DraftColumn>; start: string; end: string; holidays: string };

function toDraft(rates: ServiceRatesV2): Draft {
  const column = (c: RateColumn): DraftColumn => ({ amounts: Object.fromEntries(RATE_FIELDS.map(f => [f.key, f.kind === 'miles' ? String(c[f.key]) : dollars(c[f.key])])), unit: c.wait_unit, minimum: c.wait_minimum_hour, tiers: c.tiers.map(t => ({ above: String(t.above_miles), price: dollars(t.per_mile_cents), whole: t.whole_trip })) });
  return { columns: { provider: column(rates.provider), connections: column(rates.connections), contractor: column(rates.contractor) }, start: rates.after_hours_start, end: rates.after_hours_end, holidays: rates.holidays.join(', ') };
}
/** Draft → validated rates, or the first problem in plain words. Blank or malformed amounts are refused, never saved as $0. */
export function fromDraft(draft: Draft): { rates: ServiceRatesV2 } | { error: string } {
  const columns = {} as Record<RateColumnKey, RateColumn>;
  for (const key of RATE_COLUMN_KEYS) {
    const d = draft.columns[key]; const out: Record<string, unknown> = { wait_unit: d.unit, wait_minimum_hour: d.minimum };
    for (const f of RATE_FIELDS) {
      const raw = d.amounts[f.key] ?? '';
      if (f.kind === 'miles') { const n = Number(raw); if (raw.trim() === '' || !Number.isFinite(n) || n < 0) return { error: `${RATE_COLUMNS[key]}: enter ${f.label} as a number of miles.` }; out[f.key] = n; }
      else { const c = centsFromInput(raw); if (c == null) return { error: `${RATE_COLUMNS[key]}: enter ${f.label} in dollars with up to two decimals.` }; out[f.key] = c; }
    }
    const tiers = [];
    for (const t of d.tiers) { const above = Number(t.above), price = centsFromInput(t.price); if (t.above.trim() === '' || !Number.isFinite(above) || above < 0 || price == null) return { error: `${RATE_COLUMNS[key]}: each mileage tier needs a miles threshold and a rate per mile.` }; tiers.push({ above_miles: above, per_mile_cents: price, whole_trip: t.whole }); }
    if (new Set(tiers.map(t => t.above_miles)).size !== tiers.length) return { error: `${RATE_COLUMNS[key]}: two mileage tiers use the same threshold.` };
    out['tiers'] = tiers.sort((a, b) => a.above_miles - b.above_miles);
    columns[key] = out as RateColumn;
  }
  const holidays = parseHolidayList(draft.holidays);
  if (!holidays) return { error: 'Enter holiday dates as YYYY-MM-DD separated by commas.' };
  const parsed = serviceRatesV2.safeParse({ ...columns, after_hours_start: draft.start, after_hours_end: draft.end, holidays });
  return parsed.success ? { rates: parsed.data } : { error: 'Check the after-hours times and amounts, then save again.' };
}

/** Rates & Payments: each of the five services saves on its own across Provider, Connections / out-of-area and Contractor columns. */
export function SettingsRates({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const preview = usePortalPreview(); const get = useServerFn(getCustomerPricing), save = useServerFn(saveServiceRates);
  const q = usePortalQuery({ queryKey: ['provider-customer-pricing', workspaceId], queryFn: () => get({ data: { workspaceId } }), enabled: !preview.active });
  const [service, setService] = useState<RateService>('ambulatory'), [drafts, setDrafts] = useState<Partial<Record<RateService, Draft>>>({}), [edited, setEdited] = useState<Partial<Record<RateService, boolean>>>({});
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [miles, setMiles] = useState('35');
  const book = preview.active ? undefined : q.data?.rates;
  const savedFor = (s: RateService): ServiceRatesV2 => book?.v2?.[s] ?? serviceRatesFromLegacy(s === 'child_care' || !book ? undefined : book[s]);
  // The saved rates are the baseline; a service being edited keeps its draft until it is saved.
  useEffect(() => { if (book) setDrafts(d => Object.fromEntries(RATE_SERVICE_KEYS.map(s => [s, edited[s] && d[s] ? d[s] : toDraft(savedFor(s))])) as Record<RateService, Draft>); }, [book]); // eslint-disable-line react-hooks/exhaustive-deps
  const draft = drafts[service] ?? toDraft(savedFor(service));
  const change = (next: Draft) => { setMessage(''); setDrafts(d => ({ ...d, [service]: next })); setEdited(e => ({ ...e, [service]: true })); };
  const column = (key: RateColumnKey, patch: Partial<DraftColumn>) => change({ ...draft, columns: { ...draft.columns, [key]: { ...draft.columns[key], ...patch } } });
  const locked = !canEdit || preview.active || busy || (!preview.active && !q.data);
  const name = RATE_SERVICES[service];
  const test = useMemo(() => { const r = fromDraft(draft); const m = Math.max(0, Number(miles) || 0); return 'rates' in r ? RATE_COLUMN_KEYS.map(k => `${k === 'provider' ? 'Provider' : k === 'connections' ? 'Connections' : 'Contractor'} $${dollars(mileageCents(m, r.rates[k]))}`).join('   ·   ') : 'Complete the rates to test mileage.'; }, [draft, miles]);

  async function submit() {
    if (preview.active) return previewBlocked();
    const r = fromDraft(draft); if ('error' in r) { setMessage(r.error); return; }
    setBusy(true);
    try { await save({ data: { workspaceId, service, rates: r.rates } }); setEdited(e => ({ ...e, [service]: false })); await q.refetch(); setMessage(`${name} rates saved for new quotes and trips. Existing invoices keep their amounts.`); toast.success(`${name} rates saved.`); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Rates could not be saved. Previously saved rates are unchanged.'); toast.error('Rates could not be saved.'); }
    finally { setBusy(false); }
  }
  if (!preview.active && q.isLoading) return <p role="status" className="ds-support">Loading rates…</p>;
  if (!preview.active && q.isError) return <p role="alert" className="ds-support text-ds-error">{q.error instanceof Error ? q.error.message : 'Rates unavailable.'}</p>;
  const saveButton = <DsButton type="button" disabled={locked} onClick={() => void submit()}>{busy ? 'Saving…' : `Save ${name} Rates`}</DsButton>;
  return <section className="portal-business-section">
    <div className="portal-business-heading sv2-head"><div><h2 className="ds-subheading uppercase">Rates &amp; Payments</h2><p className="ds-caption">Save each service separately. Rates in USD.</p></div><span className="sv2-pill">Independent service rates</span></div>
    <div className="portal-business-body space-y-4">
      <div className="sv2-services" role="group" aria-label="Service">{RATE_SERVICE_KEYS.map(s => <button key={s} type="button" className="sv2-chip" aria-pressed={s === service} onClick={() => { setService(s); setMessage(''); }}>{RATE_SERVICES[s]}{edited[s] && <span className="ds-caption"> · Edited</span>}</button>)}</div>
      <div className="sv2-row"><div><h3 className="ds-label text-ds-primary">{name} Rates{edited[service] ? ' · Edited' : book?.v2?.[service] ? ' · Saved' : ''}</h3><p className="ds-caption">Provider, out-of-area Connections, and Contractor pricing side by side.</p></div>{saveButton}</div>
      {!preview.active && !book?.v2?.[service] && <p className="ds-caption">These columns start from your existing {service === 'child_care' ? 'blank Child Care' : 'saved provider'} rate. Nothing applies to Connections or Contractor pricing until you save this service.</p>}
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <div className="sv2-rates-scroll"><div className="sv2-rates" role="table" aria-label={`${name} rates`}>
          <div className="sv2-rate-head" role="columnheader"><span className="ds-label block">Service Fee</span><span className="ds-caption">Dollar amount or unit</span></div>
          {RATE_COLUMN_KEYS.map(k => <div key={k} className="sv2-rate-head" role="columnheader"><span className="ds-label block">{RATE_COLUMNS[k]}</span><span className="ds-caption">{RATE_COLUMN_HINT[k]}</span></div>)}
          {RATE_FIELDS.map(f => <FieldRow key={f.key} label={f.label}>{RATE_COLUMN_KEYS.map(k => <div key={k}><DsInput aria-label={`${RATE_COLUMNS[k]} ${f.label}`} inputMode="decimal" className={f.kind === 'money' ? 'portal-money-input' : undefined} value={draft.columns[k].amounts[f.key] ?? ''} onChange={e => column(k, { amounts: { ...draft.columns[k].amounts, [f.key]: e.target.value.replace(/[^0-9.]/g, '') } })} /></div>)}
            {f.key === 'wait_cents' && <><div className="sv2-rate-key">Wait Time Unit</div>{RATE_COLUMN_KEYS.map(k => <div key={k}><DsSelect aria-label={`${RATE_COLUMNS[k]} Wait Time Unit`} value={draft.columns[k].unit} onChange={e => column(k, { unit: e.target.value as RateColumn['wait_unit'] })}><option value="minute">Minute</option><option value="half_hour">Half Hour</option><option value="hour">Hour</option></DsSelect></div>)}
              <div className="sv2-rate-key">One-Hour Minimum</div>{RATE_COLUMN_KEYS.map(k => <div key={k}><DsCheckbox label="Bill at least one hour" aria-label={`${RATE_COLUMNS[k]} one-hour wait minimum`} checked={draft.columns[k].minimum} onChange={e => column(k, { minimum: e.target.checked })} /></div>)}</>}
          </FieldRow>)}
        </div></div>
        <p className="ds-caption">Wait time is prorated by the minute at the unit you choose. With the one-hour minimum, any wait bills as at least 60 minutes; no wait is always $0.</p>
        <div className="space-y-2"><h3 className="ds-label text-ds-primary">Mileage Tiers <span className="ds-caption font-normal">(set a threshold, then add another rate)</span></h3>
          <div className="sv2-tiers">{RATE_COLUMN_KEYS.map(k => { const tiers = draft.columns[k].tiers; const setTier = (i: number, patch: Partial<DraftTier>) => column(k, { tiers: tiers.map((t, n) => n === i ? { ...t, ...patch } : t) });
            return <div key={k} className="sv2-tier space-y-2" role="group" aria-label={`${RATE_COLUMNS[k]} mileage tiers`}><div className="sv2-row"><h4 className="ds-label">{RATE_COLUMNS[k]}</h4><DsButton type="button" size="sm" variant="secondary" disabled={tiers.length >= 12} onClick={() => column(k, { tiers: [...tiers, { above: String(Math.max(0, ...tiers.map(t => Number(t.above) || 0)) + 30), price: draft.columns[k].amounts['per_mile_cents'] ?? '0.00', whole: false }] })}>+ Add Mileage Tier</DsButton></div>
              {!tiers.length && <p className="ds-caption">Regular mileage applies until you add a tier.</p>}
              {tiers.map((t, i) => <div key={i} className="sv2-sub space-y-2"><div className="sv2-grid2"><DsField label="Miles above">{p => <DsInput {...p} inputMode="decimal" value={t.above} onChange={e => setTier(i, { above: e.target.value.replace(/[^0-9.]/g, '') })} />}</DsField><DsField label="Rate per mile ($)">{p => <DsInput {...p} inputMode="decimal" value={t.price} onChange={e => setTier(i, { price: e.target.value.replace(/[^0-9.]/g, '') })} />}</DsField></div>
                <DsCheckbox label="Charge Entire Trip at This Rate" checked={t.whole} onChange={e => setTier(i, { whole: e.target.checked })} /><DsButton type="button" size="sm" variant="ghost" onClick={() => column(k, { tiers: tiers.filter((_, n) => n !== i) })}>Remove tier</DsButton></div>)}
            </div>; })}</div>
          <div className="sv2-stat space-y-1"><div className="sv2-row"><label className="ds-label flex items-center gap-2">Test trip miles <DsInput aria-label="Test trip miles" type="number" min={0} className="w-24" value={miles} onChange={e => setMiles(e.target.value)} /></label><strong className="ds-label portal-money" data-testid="rates-mileage-test">{test}</strong></div><p className="ds-caption">Mileage only. Free miles are deducted first. A whole-trip tier reprices all billable miles when the trip exceeds its threshold; otherwise only the miles beyond the threshold use the tier rate.</p></div>
        </div>
        <div className="sv2-grid3">
          <DsField label="After-Hours Start">{p => <DsInput {...p} type="time" value={draft.start} onChange={e => change({ ...draft, start: e.target.value })} />}</DsField>
          <DsField label="After-Hours End">{p => <DsInput {...p} type="time" value={draft.end} onChange={e => change({ ...draft, end: e.target.value })} />}</DsField>
          <DsField label="Holiday Dates (comma separated)">{p => <DsInput {...p} placeholder="2027-01-01, 2027-07-04" value={draft.holidays} onChange={e => change({ ...draft, holidays: e.target.value })} />}</DsField>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">{saveButton}<p role="status" className="ds-caption min-w-0">{preview.active ? 'Preview only — nothing is saved.' : !canEdit ? 'Only the business owner or an account administrator can change rates.' : message}</p></div>
    </div>
  </section>;
}
function FieldRow({ label, children }: { label: string; children: React.ReactNode }) { return <><div className="sv2-rate-key">{label}</div>{children}</>; }
