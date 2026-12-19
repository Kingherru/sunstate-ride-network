import { useState } from 'react';
import { DsButton, DsCheckbox, DsField, DsInput, DsSelect } from '@/components/ds/controls';
import { SecureEmailChange } from '@/components/portal/SecureEmailChange';
import { DAY_NAMES, licenseStatus, maskedLicense, todayInZone, vehicleLine, type DriverFleet, type DriverProfile, type DriverSettings } from '@/lib/driver-portal';
import { driverSettingsInput, openMyDriverLicense, type DriverSettingsInput } from '@/lib/driver-portal.functions';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';

export type DriverFleetState = { state: 'loading' } | { state: 'error' } | { state: 'ok'; rows: DriverFleet[] };
const MMDDYYYY = (d: string) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
/** Read-only Fleet facts for the signed-in driver: licence and assigned vehicles exactly as each provider's Fleet holds them. Nothing here is editable. */
function DriverFleetSummary({ fleet, readOnly }: { fleet?: DriverFleetState; readOnly?: boolean }) {
  const today = todayInZone(), open = useServerFn(openMyDriverLicense), [opening, setOpening] = useState<string | null>(null);
  async function view(driverId: string, documentId: string) {
    if (readOnly) { toast.info('Preview reference — no private file opened.'); return; }
    const w = window.open('', '_blank'); if (w) w.opener = null; setOpening(driverId);
    try {
      const result = await open({ data: { driverId, documentId } }); let url: string;
      if ('url' in result) url = result.url; else { const bytes = Uint8Array.from(atob(result.base64), c => c.charCodeAt(0)); url = URL.createObjectURL(new Blob([bytes], { type: result.contentType })); setTimeout(() => URL.revokeObjectURL(url), 60000); }
      if (w) w.location.href = url; else window.location.href = url;
    } catch (e) { w?.close(); toast.error(e instanceof Error ? e.message : 'License file unavailable.'); } finally { setOpening(null); }
  }
  return <section aria-label="License and assigned vehicle" className="border-b border-ds-border pb-4 space-y-3">
    <h3 className="ds-label uppercase">Driver's license &amp; assigned vehicle</h3>
    <p className="ds-caption">Kept by your provider in Fleet. Ask your provider to correct anything shown here.</p>
    {!fleet || fleet.state === 'loading' ? <p role="status" className="ds-support">Loading license and vehicle…</p>
      : fleet.state === 'error' ? <p role="alert" className="ds-support text-ds-error">License and vehicle details could not be loaded. This does not mean none are assigned — reload to try again.</p>
      : !fleet.rows.length ? <p className="ds-support">No connected provider yet, so there is no license or vehicle to show.</p>
      : fleet.rows.map(f => { const status = licenseStatus(f.license_expiry, today); return <div key={f.driver_id} className="space-y-2" data-driver-fleet={f.driver_id}>
        <h4 className="ds-label">{f.provider_name ?? 'Provider'}</h4>
        <dl className="driver-fleet-grid">
          <div><dt>License number</dt><dd>{maskedLicense(f)}</dd></div>
          <div><dt>Issuing state</dt><dd data-license-state>{f.license_state || 'Not recorded'}</dd></div>
          <div><dt>Expiration</dt><dd>{f.license_expiry ? MMDDYYYY(f.license_expiry) : 'Not recorded'}</dd></div>
          <div><dt>Status</dt><dd data-license-status className={status === 'Expired' ? 'font-semibold text-ds-error' : undefined}>{status}</dd></div>
          <div><dt>License file</dt><dd>{f.license_file_id ? <><span className="block">{f.license_file_name || 'License file'}{f.license_file_at ? ` (${MMDDYYYY(f.license_file_at.slice(0, 10))})` : ''}</span><DsButton type="button" variant="secondary" disabled={opening === f.driver_id} onClick={() => view(f.driver_id, f.license_file_id!)}>View license file</DsButton></> : 'No file on record'}</dd></div>
        </dl>
        {f.vehicles.length ? <ul className="space-y-2" aria-label={`Vehicles assigned by ${f.provider_name ?? 'provider'}`}>{f.vehicles.map(v => <li key={v.id}><dl className="driver-fleet-grid" data-driver-vehicle>
          <div><dt>Vehicle{v.primary ? ' (primary)' : ''}</dt><dd>{vehicleLine(v)}</dd></div>
          <div><dt>Unit</dt><dd>{v.unit || 'Not recorded'}</dd></div>
          <div><dt>Plate</dt><dd>{v.plate || 'Not recorded'}</dd></div>
          <div><dt>Type</dt><dd>{v.type ? v.type.replaceAll('_', ' ') : 'Not recorded'}</dd></div>
        </dl></li>)}</ul> : <p className="ds-support" data-no-vehicle>No vehicle assigned</p>}
      </div>; })}
  </section>;
}

export function DriverSettingsView({ settings, profiles, fleet, readOnly, busy, onSave, onLeave }: {
  settings: DriverSettings; profiles: DriverProfile[]; fleet?: DriverFleetState; readOnly?: boolean; busy?: boolean;
  onSave?: (data: DriverSettingsInput) => Promise<void>; onLeave?: (id: string) => void;
}) {
  const baseline: DriverSettingsInput = {
    first: settings.first_name, last: settings.last_name, phone: settings.phone, clock: settings.clock,
    home: { address: settings.home_address, city: settings.home_city, state: settings.home_state, zip: settings.home_zip },
    availability: profiles.map(p => ({ driver_id: p.driver_id, availability: { mode: p.availability?.mode === 'weekly' ? 'weekly' : 'flexible',
      days: Object.fromEntries(DAY_NAMES.map((_, i) => { const d = p.availability?.days?.[String(i)]; return [String(i), { off: d?.off ?? !d, start: d?.start ?? '09:00', end: d?.end ?? '17:00' }]; })) } })),
  };
  const [form, setForm] = useState(baseline);
  const [error, setError] = useState('');
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const field = (label: string, key: 'first' | 'last' | 'phone', type = 'text') => <DsField label={label}>{p => <DsInput {...p} type={type} value={form[key]} maxLength={key === 'phone' ? 32 : 80} onChange={e => setForm({ ...form, [key]: e.target.value })} />}</DsField>;
  return <section className="portal-business-section p-4 sm:p-5 space-y-4" aria-label="Driver settings">
    <h2 className="ds-subheading uppercase border-b border-ds-border pb-3">Settings</h2>
    <DriverFleetSummary fleet={fleet} readOnly={readOnly} />
    <form onSubmit={async e => { e.preventDefault(); if (readOnly || busy || !dirty) return; setError(''); try { await onSave?.(driverSettingsInput.parse(form)); } catch (err) { setError(err instanceof Error ? err.message : 'Settings could not be saved.'); } }} className="space-y-4">
      <fieldset disabled={readOnly || busy} className="space-y-4 min-w-0">
        <div className="grid gap-3 sm:grid-cols-2">{field('First name', 'first')}{field('Last name', 'last')}{field('Phone', 'phone', 'tel')}
          <DsField label="Verified login email">{p => <DsInput {...p} type="email" value={settings.email ?? ''} readOnly />}</DsField>
        </div>
        {settings.pending_email && <p className="ds-caption">Pending email confirmation: {settings.pending_email}</p>}
        <div className="border-t border-ds-border pt-3 space-y-3">
          <h3 className="ds-label uppercase">Private home base</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['address', 'city', 'state', 'zip'] as const).map(k => <DsField key={k} label={{ address: 'Street address', city: 'City', state: 'State', zip: 'ZIP' }[k]}>{p => <DsInput {...p} value={form.home[k]} maxLength={k === 'state' ? 2 : k === 'zip' ? 10 : k === 'city' ? 100 : 300} onChange={e => setForm({ ...form, home: { ...form.home, [k]: k === 'state' ? e.target.value.toUpperCase() : e.target.value } })} />}</DsField>)}
          </div>
        </div>
        <DsField label="Schedule clock">{p => <DsSelect {...p} value={form.clock} onChange={e => setForm({ ...form, clock: e.target.value === '24' ? '24' : '12' })}><option value="12">12 hour</option><option value="24">24 hour</option></DsSelect>}</DsField>
        <div className="border-t border-ds-border pt-3 space-y-3">
          <h3 className="ds-label uppercase">Working days & availability</h3>
          {!profiles.length && <p className="ds-support">No connected providers yet.</p>}
          {profiles.map((p, index) => { const a = form.availability[index]; if (!a) return null;
            const update = (availability: typeof a.availability) => setForm({ ...form, availability: form.availability.map((v, i) => i === index ? { ...v, availability } : v) });
            return <div key={p.driver_id} className="space-y-2 border-b border-ds-border pb-3 last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="ds-label">{p.provider_name ?? 'Provider'}</h4><DsButton type="button" size="sm" variant="ghost" onClick={() => onLeave?.(p.link_id)}>Disconnect</DsButton></div>
              <DsField label={`Availability — ${p.provider_name ?? 'Provider'}`}>{f => <DsSelect {...f} value={a.availability.mode} onChange={e => update({ ...a.availability, mode: e.target.value === 'weekly' ? 'weekly' : 'flexible' })}><option value="flexible">Flexible</option><option value="weekly">Weekly working days</option></DsSelect>}</DsField>
              {a.availability.mode === 'weekly' && <div className="divide-y divide-ds-border">{DAY_NAMES.map((name, i) => { const k = String(i), d = a.availability.days[k]; if (!d) return null;
                const change = (patch: Partial<typeof d>) => update({ ...a.availability, days: { ...a.availability.days, [k]: { ...d, ...patch } } });
                return <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 py-2"><DsCheckbox label={name} checked={!d.off} onChange={e => change({ off: !e.target.checked })} /><DsInput aria-label={`${p.provider_name} ${name} start`} type="time" value={d.start} disabled={d.off} onChange={e => change({ start: e.target.value })} /><DsInput aria-label={`${p.provider_name} ${name} end`} type="time" value={d.end} disabled={d.off} onChange={e => change({ end: e.target.value })} /></div>;
              })}</div>}
              {p.vacation_start && <p className="ds-caption">Vacation: {p.vacation_start} – {p.vacation_end ?? 'open'}</p>}
            </div>;
          })}
        </div>
      </fieldset>
      {error && <p role="alert" className="ds-support text-ds-error">{error}</p>}
      <div className="flex gap-2"><DsButton type="submit" size="sm" disabled={readOnly || busy || !dirty || !driverSettingsInput.safeParse(form).success}>Save Changes</DsButton><DsButton type="button" size="sm" variant="ghost" disabled={readOnly || busy || !dirty} onClick={() => { setForm(baseline); setError(''); }}>Cancel</DsButton></div>
    </form>
    {!readOnly && <SecureEmailChange />}
  </section>;
}