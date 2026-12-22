import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { DsButton, DsCheckbox, DsField, DsInput, DsSelect } from '@/components/ds/controls';
import { supabase } from '@/integrations/supabase/client';
import { getPortalPreferences, savePortalPreferences, type InterfaceDensity } from '@/lib/portal-preferences.functions';
import { getSignInPreference, saveSignInPreference } from '@/lib/sign-in-preference.functions';
import { useMarketplace } from './MarketplaceTrips';
import { PersonalSecurity } from './PersonalSecurity';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';

const SIZES: [InterfaceDensity, string][] = [['compact', 'Smaller'], ['standard', 'Normal'], ['comfortable', 'Large'], ['extra_large', 'Extra Large']];
type Form = { size: InterfaceDensity; clock: '12' | '24'; contrast: boolean; page: string; radius: string; email: boolean; sms: boolean };

/** Which saved preference groups differ from the form. Each group is written only when it changed. */
export function changedPreferenceGroups(saved: Form, form: Form): ('portal' | 'page' | 'radius' | 'notices')[] {
  return [
    ...(saved.size !== form.size || saved.clock !== form.clock || saved.contrast !== form.contrast ? ['portal' as const] : []),
    ...(saved.page !== form.page ? ['page' as const] : []),
    ...(saved.radius !== form.radius ? ['radius' as const] : []),
    ...(saved.email !== form.email || saved.sms !== form.sms ? ['notices' as const] : []),
  ];
}
export const validRadius = (value: string) => { const n = Number(value); return /^\d+$/.test(value) && n >= 1 && n <= 200; };

/** Compact Preferences & Security: two side-by-side cards over the existing preference, sign-in page, radius and driver-notice saves. */
export function SettingsPreferences({ workspaceId, canEdit, email }: { workspaceId: string; canEdit: boolean; email?: string | null | undefined }) {
  const preview = usePortalPreview(), qc = useQueryClient();
  const getPrefs = useServerFn(getPortalPreferences), savePrefs = useServerFn(savePortalPreferences), getPage = useServerFn(getSignInPreference), savePage = useServerFn(saveSignInPreference);
  const prefs = usePortalQuery({ queryKey: ['portal-preferences'], queryFn: () => getPrefs() });
  const page = usePortalQuery({ queryKey: ['sign-in-preference'], queryFn: () => getPage() });
  const market = useMarketplace(workspaceId);
  const [notices, setNotices] = useState<{ email: boolean; sms: boolean } | null>(null);
  useEffect(() => {
    if (preview.active) { setNotices({ email: false, sms: false }); return; }
    let live = true;
    supabase.from('workspaces').select('driver_assignment_email_enabled,driver_assignment_sms_enabled').eq('id', workspaceId).maybeSingle()
      .then(({ data }) => { if (live) setNotices({ email: !!data?.driver_assignment_email_enabled, sms: !!data?.driver_assignment_sms_enabled }); });
    return () => { live = false; };
  }, [workspaceId, preview.active]);
  const radius = market.feed?.radiusMiles;
  const saved: Form = { size: prefs.data?.interface_density ?? 'standard', clock: prefs.data?.schedule_clock ?? '12', contrast: prefs.data?.high_contrast ?? false, page: page.data?.value ?? '', radius: radius == null ? '' : String(radius), email: notices?.email ?? false, sms: notices?.sms ?? false };
  const key = JSON.stringify(saved);
  const [form, setForm] = useState<Form>(saved), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  useEffect(() => { setForm(JSON.parse(key) as Form); }, [key]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm(f => ({ ...f, [k]: v })); setMessage(''); };
  const groups = changedPreferenceGroups(saved, form);
  const radiusOk = form.radius === saved.radius || validRadius(form.radius);
  const ready = !!prefs.data && !!page.data && notices !== null;
  async function save() {
    if (preview.active) return previewBlocked();
    if (!groups.length || !radiusOk || busy) return;
    setBusy(true); setMessage('');
    const failed: string[] = [];
    if (groups.includes('portal')) { try { await savePrefs({ data: { interface_density: form.size, high_contrast: form.contrast, schedule_clock: form.clock } }); await qc.invalidateQueries({ queryKey: ['portal-preferences'] }); } catch { failed.push('display settings'); } }
    if (groups.includes('page')) { try { await savePage({ data: { page: form.page || null } }); await qc.invalidateQueries({ queryKey: ['sign-in-preference'] }); } catch { failed.push('sign-in page'); } }
    if (groups.includes('radius') && canEdit) { if (!(await market.setRadius(Number(form.radius)))) failed.push('search radius'); }
    if (groups.includes('notices') && canEdit) {
      const a = await supabase.rpc('set_driver_assignment_email', { _workspace: workspaceId, _enabled: form.email });
      const b = a.error ? a : await supabase.rpc('set_driver_assignment_sms', { _workspace: workspaceId, _enabled: form.sms });
      if (a.error || b.error) failed.push('driver notices'); else setNotices({ email: form.email, sms: form.sms });
    }
    setBusy(false);
    if (failed.length) { const m = `Could not save: ${failed.join(', ')}. Those saved settings are unchanged.`; setMessage(m); toast.error(m); } else { setMessage('Preferences saved.'); toast.success('Preferences saved.'); }
  }
  return <div className="sv2-grid2 sv2-equal">
    <section className="portal-business-section h-full" aria-label="Preferences and accessibility"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Preferences &amp; Accessibility</h2><span className="ds-caption">Web portal settings</span></div>
      <div className="portal-business-body space-y-3">
        <div className="sv2-prefs">
          <DsField label="Text Size">{p => <DsSelect {...p} disabled={!ready || busy} value={form.size} onChange={e => set('size', e.target.value as InterfaceDensity)}>{SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</DsSelect>}</DsField>
          <DsField label="Time Display">{p => <DsSelect {...p} disabled={!ready || busy} value={form.clock} onChange={e => set('clock', e.target.value === '24' ? '24' : '12')}><option value="12">12-hour (AM / PM)</option><option value="24">24-hour</option></DsSelect>}</DsField>
          <DsField label="Page Shown After Sign In">{p => <DsSelect {...p} disabled={!ready || busy} value={form.page} onChange={e => set('page', e.target.value)}><option value="">Overview</option>{page.data?.options.filter(o => o.label !== 'Overview').map(o => <option key={o.to} value={o.to}>{o.label}</option>)}</DsSelect>}</DsField>
          <DsField label="Marketplace Search Radius (miles)" error={radiusOk ? undefined : 'Whole number, 1 to 200.'}>{p => <DsInput {...p} type="number" inputMode="numeric" min={1} max={200} step={1} disabled={!ready || busy || !canEdit || !!market.error} value={form.radius} onChange={e => set('radius', e.target.value)} />}</DsField>
        </div>
        <div className="sv2-sub grid gap-2">
          <DsCheckbox label="High Contrast Mode" disabled={!ready || busy} checked={form.contrast} onChange={e => set('contrast', e.target.checked)} />
          <DsCheckbox label="Email drivers when trip assignments change" disabled={!ready || busy || !canEdit} checked={form.email} onChange={e => set('email', e.target.checked)} />
          <DsCheckbox label="Text drivers when trip assignments change · SMS pending" disabled={!ready || busy || !canEdit} checked={form.sms} onChange={e => set('sms', e.target.checked)} />
          <p className="ds-caption">Driver notices are saved choices only. Email and text delivery are not active yet.</p>
        </div>
        <div className="sv2-row"><p role="status" className="ds-caption min-w-0">{preview.active ? 'Preview mode — nothing is saved.' : prefs.isError || page.isError ? 'Some preferences are unavailable.' : message || (groups.length ? 'Unsaved changes.' : '')}</p>
          <div className="flex flex-wrap gap-2"><DsButton type="button" variant="ghost" size="sm" disabled={busy || !groups.length} onClick={() => { setForm(saved); setMessage(''); }}>Cancel</DsButton><DsButton type="button" size="sm" disabled={preview.active || busy || !ready || !groups.length || !radiusOk} onClick={() => void save()}>{busy ? 'Saving…' : 'Save Preferences'}</DsButton></div></div>
      </div>
    </section>
    <PersonalSecurity email={email} securityOnly compact />
  </div>;
}
