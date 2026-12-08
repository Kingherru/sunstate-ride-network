import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { approveDriverShift, getW2Pay, saveDriverPayOverride, saveW2PaySettings } from '@/lib/driver-pay.functions';
import { listMyDrivers } from '@/lib/schedule-board.functions';
import { hourlyEntries, weekStart, type PayBasis, type W2Terms } from '@/lib/driver-pay';
import { usePortalPreview, usePortalQuery } from './preview-data';
import { DsButton } from '@/components/ds/controls';

const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const toCents = (v: string) => /^\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : null;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** W-2 default pay, per-driver overrides and provider-approved actual shift hours. W-9 and referral payouts are set per leg in the booking. */
export function W2PaySettings({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const [week, setWeek] = useState(() => weekStart(today()));
  const range = { from: week, to: addDays(week, 6) };
  const get = useServerFn(getW2Pay), saveS = useServerFn(saveW2PaySettings), saveO = useServerFn(saveDriverPayOverride), approve = useServerFn(approveDriverShift), drv = useServerFn(listMyDrivers);
  const q = usePortalQuery({ queryKey: ['w2-pay', workspaceId, range.from], queryFn: () => get({ data: { workspaceId, ...range } }), enabled: !preview.active && canEdit });
  const drivers = (((usePortalQuery({ queryKey: ['my-drivers'], queryFn: () => drv() }).data ?? []) as any[]).filter(d => d.employment_type !== 'independent_contractor'));
  const [form, setForm] = useState({ pay_basis: 'hourly' as PayBasis, rate: '', ot: '40', mult: '1.5' });
  useEffect(() => { const s = q.data?.settings; if (s) setForm({ pay_basis: s.pay_basis, rate: (s.rate_cents / 100).toFixed(2), ot: String(s.overtime_weekly_hours), mult: String(s.overtime_multiplier) }); }, [q.data?.settings]);
  const [entry, setEntry] = useState({ driver: '', date: today(), start: '08:00', end: '16:00' });
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); await qc.invalidateQueries({ queryKey: ['w2-pay'] }); } catch (e) { toast.error(e instanceof Error ? e.message : 'Not saved.'); } finally { setBusy(false); } };
  if (!canEdit) return null;
  if (preview.active) return <section className="portal-business-section"><h2 className="portal-business-heading ds-subheading uppercase">W-2 driver pay</h2><div className="portal-business-body"><p className="ds-support">Preview only. W-2 pay settings and approved hours are available in the live portal.</p></div></section>;
  const s = q.data?.settings, overrides = q.data?.overrides ?? [], shifts = q.data?.shifts ?? [];
  const termsFor = (id: string): W2Terms => { const o = overrides.find(x => x.driver_id === id); return { driver_id: id, pay_basis: o?.pay_basis ?? s?.pay_basis ?? 'hourly', rate_cents: o?.rate_cents ?? s?.rate_cents ?? 0, overtime_weekly_hours: s?.overtime_weekly_hours ?? 40, overtime_multiplier: s?.overtime_multiplier ?? 1.5 }; };
  const name = (d: any) => `${d.first_name ?? ''} ${d.last_name ?? ''}`.trim() || 'Driver';
  return <section className="portal-business-section" aria-label="W-2 driver pay">
    <h2 className="portal-business-heading ds-subheading uppercase">W-2 driver pay</h2>
    <div className="portal-business-body space-y-5">
      <p className="ds-support">Default pay for your W-2 drivers. Hourly pay uses the shift hours you approve below (gaps between legs count; overlapping legs are not paid twice). W-9 and referral payouts are set per leg in each booking.</p>
      <fieldset className="grid gap-3 sm:grid-cols-4" disabled={busy}>
        <label className="grid gap-1 ds-label">Pay basis<select className="portal-control" value={form.pay_basis} onChange={e => setForm({ ...form, pay_basis: e.target.value as PayBasis })}><option value="hourly">Hourly</option><option value="per_leg">Flat per leg</option></select></label>
        <label className="grid gap-1 ds-label">{form.pay_basis === 'hourly' ? 'Hourly rate ($)' : 'Flat payout per leg ($)'}<input inputMode="decimal" className="portal-control" value={form.rate} onChange={e => setForm({ ...form, rate: e.target.value.replace(/[^0-9.]/g, '') })} /></label>
        <label className="grid gap-1 ds-label">Overtime after (hours/week)<input inputMode="decimal" className="portal-control" value={form.ot} onChange={e => setForm({ ...form, ot: e.target.value.replace(/[^0-9.]/g, '') })} /></label>
        <label className="grid gap-1 ds-label">Overtime multiplier<input inputMode="decimal" className="portal-control" value={form.mult} onChange={e => setForm({ ...form, mult: e.target.value.replace(/[^0-9.]/g, '') })} /></label>
      </fieldset>
      <DsButton size="sm" variant="secondary" disabled={busy || toCents(form.rate) == null || !(Number(form.ot) > 0) || !(Number(form.mult) >= 1)} onClick={() => run(() => saveS({ data: { workspaceId, pay_basis: form.pay_basis, rate_cents: toCents(form.rate)!, overtime_weekly_hours: Number(form.ot), overtime_multiplier: Number(form.mult) } }), 'W-2 pay settings saved.')}>Save W-2 pay settings</DsButton>
      <div className="overflow-x-auto"><table className="w-full ds-body [&_td]:p-2 [&_th]:p-2 [&_th]:text-left"><thead className="border-b border-ds-border"><tr><th>Driver</th><th>Override</th><th>Effective</th><th className="text-right">Approved this week</th><th className="text-right">Week pay</th></tr></thead>
        <tbody className="divide-y divide-ds-border">{drivers.map(d => { const t = termsFor(d.id), o = overrides.find(x => x.driver_id === d.id), e = hourlyEntries(shifts, t), m = e.reduce((n, x) => n + (x.minutes ?? 0), 0), ot = e.reduce((n, x) => n + (x.overtimeMinutes ?? 0), 0);
          return <tr key={d.id}><td>{name(d)}</td><td><OverrideCell o={o} busy={busy} onSave={(basis, cents) => run(() => saveO({ data: { workspaceId, driverId: d.id, pay_basis: basis, rate_cents: cents } }), 'Driver override saved.')} /></td>
            <td className="tabular-nums">{t.pay_basis === 'hourly' ? `${money(t.rate_cents)}/hr · OT ${money(Math.round(t.rate_cents * t.overtime_multiplier))}/hr` : `${money(t.rate_cents)} per leg`}</td>
            <td className="text-right tabular-nums">{t.pay_basis === 'hourly' ? `${(m / 60).toFixed(2)} h${ot ? ` (${(ot / 60).toFixed(2)} OT)` : ''}` : '—'}</td><td className="text-right tabular-nums font-semibold">{t.pay_basis === 'hourly' ? money(e.reduce((n, x) => n + x.cents, 0)) : '—'}</td></tr>; })}
          {!drivers.length && <tr><td colSpan={5} className="ds-support">No W-2 drivers yet.</td></tr>}</tbody></table></div>
      <div className="space-y-2 border-t border-ds-border pt-4">
        <div className="flex flex-wrap items-center gap-2"><h3 className="ds-label flex-1">Approved shift hours · week of {week}</h3><DsButton size="sm" variant="ghost" onClick={() => setWeek(addDays(week, -7))}>Previous week</DsButton><DsButton size="sm" variant="ghost" onClick={() => setWeek(addDays(week, 7))}>Next week</DsButton></div>
        <fieldset className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] items-end" disabled={busy}>
          <label className="grid gap-1 ds-caption">Driver<select className="portal-control" value={entry.driver} onChange={e => setEntry({ ...entry, driver: e.target.value })}><option value="">Choose driver</option>{drivers.map(d => <option key={d.id} value={d.id}>{name(d)}</option>)}</select></label>
          <label className="grid gap-1 ds-caption">Date<input type="date" className="portal-control" value={entry.date} onChange={e => setEntry({ ...entry, date: e.target.value })} /></label>
          <label className="grid gap-1 ds-caption">Start<input type="time" className="portal-control" value={entry.start} onChange={e => setEntry({ ...entry, start: e.target.value })} /></label>
          <label className="grid gap-1 ds-caption">End<input type="time" className="portal-control" value={entry.end} onChange={e => setEntry({ ...entry, end: e.target.value })} /></label>
          <DsButton size="sm" disabled={!entry.driver || entry.end <= entry.start} onClick={() => run(() => approve({ data: { workspaceId, driverId: entry.driver, date: entry.date, start: entry.start, end: entry.end } }), 'Hours approved.')}>Approve hours</DsButton>
        </fieldset>
        <ul className="divide-y divide-ds-border">{shifts.map(x => { const d = drivers.find(v => v.id === x.driver_id); return <li key={`${x.driver_id}${x.work_date}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2 ds-support"><span className="min-w-0 truncate">{d ? name(d) : 'Driver'} · {x.work_date} · {x.start_time}–{x.end_time}</span><DsButton size="sm" variant="ghost" disabled={busy} onClick={() => run(() => approve({ data: { workspaceId, driverId: x.driver_id, date: x.work_date, start: null, end: null } }), 'Approved hours cleared.')}>Clear</DsButton></li>; })}
          {!shifts.length && <li className="ds-caption py-2">No approved hours this week.</li>}</ul>
      </div>
    </div>
  </section>;
}

function OverrideCell({ o, busy, onSave }: { o: { pay_basis: PayBasis | null; rate_cents: number | null } | undefined; busy: boolean; onSave: (b: PayBasis | null, c: number | null) => void }) {
  const [basis, setBasis] = useState<string>(o?.pay_basis ?? ''), [rate, setRate] = useState(o?.rate_cents != null ? (o.rate_cents / 100).toFixed(2) : '');
  return <div className="flex flex-wrap items-center gap-1"><select aria-label="Override pay basis" className="portal-control w-auto" value={basis} onChange={e => setBasis(e.target.value)}><option value="">Default basis</option><option value="hourly">Hourly</option><option value="per_leg">Flat per leg</option></select>
    <input aria-label="Override rate in dollars" inputMode="decimal" placeholder="Default rate" className="portal-control w-24" value={rate} onChange={e => setRate(e.target.value.replace(/[^0-9.]/g, ''))} />
    <DsButton size="sm" variant="ghost" disabled={busy || (!!rate && toCents(rate) == null)} onClick={() => onSave((basis || null) as PayBasis | null, rate ? toCents(rate) : null)}>Save</DsButton></div>;
}
