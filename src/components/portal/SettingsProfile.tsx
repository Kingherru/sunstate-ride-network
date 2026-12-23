import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { DsButton, DsCheckbox, DsField, DsInput, DsSelect, DsTextarea } from '@/components/ds/controls';
import { getOwnProviderProfile, saveOwnProviderProfile, uploadProviderProfileImage, resetProviderProfileImage, uploadProviderIdentifierDocument } from '@/lib/provider-profile.functions';
import { PROFILE_IMAGE_LIMIT, DEFAULT_VISIBILITY, HOURS_DAYS, PROFILE_SERVICES, PROFILE_SERVICE_KEYS, VEHICLE_KINDS, VEHICLE_KIND_KEYS, VISIBILITY_FIELDS, businessInitials, cleanZipList, profileInput, type HoursDays, type ProfileService, type VehicleKind, type Visibility } from '@/lib/provider-profile';
import { usePortalPreview, usePortalQuery, previewBlocked } from './preview-data';
import { useConnectionSharing, ShareSwitch } from './ContactSharing';
import { getAccountConnections } from '@/lib/account-connections.functions';
import { ProviderClassification } from './ProviderClassification';

type Location = { city: string; state: string; zips: string; services: ProfileService[] };
type Form = {
  businessName: string; phone: string; email: string; city: string; state: string; zip: string; description: string; serviceZips: string;
  hoursDays: HoursDays; hoursFrom: string; hoursTo: string; vehicleCounts: Record<VehicleKind, string>; services: ProfileService[]; visibility: Visibility;
  legalName: string; dispatcherPhone: string; dispatcherEmail: string; locations: Location[]; npi: string; medicaid: string; ein: string;
};
const EMPTY: Form = { businessName: '', phone: '', email: '', city: '', state: 'FL', zip: '', description: '', serviceZips: '', hoursDays: 'mon_fri', hoursFrom: '', hoursTo: '', vehicleCounts: { ambulatory: '0', wheelchair: '0', stretcher: '0', child_care: '0', medical_delivery: '0' }, services: [], visibility: DEFAULT_VISIBILITY, legalName: '', dispatcherPhone: '', dispatcherEmail: '', locations: [], npi: '', medicaid: '', ein: '' };
const SLOTS = [['npi', 'NPI Number (optional)', 'Enter NPI number'], ['medicaid', 'Medicaid Number (optional)', 'Enter Medicaid number'], ['ein', 'EIN (optional)', 'Enter EIN']] as const;

function Chips({ value, onChange, disabled, label }: { value: ProfileService[]; onChange: (next: ProfileService[]) => void; disabled?: boolean; label: string }) {
  return <div className="sv2-chips" role="group" aria-label={label}>{PROFILE_SERVICE_KEYS.map(key => { const on = value.includes(key); return <button key={key} type="button" className="sv2-chip" aria-pressed={on} disabled={disabled} onClick={() => onChange(on ? value.filter(v => v !== key) : [...value, key])}>{PROFILE_SERVICES[key]}<strong aria-hidden>{on ? '×' : '+'}</strong></button>; })}</div>;
}

/** Business Information & Profile: one editor over the existing business, identity and sharing records. Uploads go to the private Media Library. */
export function SettingsProfile({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const preview = usePortalPreview();
  const get = useServerFn(getOwnProviderProfile), save = useServerFn(saveOwnProviderProfile), uploadImage = useServerFn(uploadProviderProfileImage), resetImage = useServerFn(resetProviderProfileImage), uploadDoc = useServerFn(uploadProviderIdentifierDocument);
  const q = usePortalQuery({ queryKey: ['provider-profile-own', workspaceId], queryFn: () => get({ data: { workspaceId } }), enabled: !preview.active });
  const sharing = useConnectionSharing(workspaceId, canManage);
  const connectionGet = useServerFn(getAccountConnections);
  const connections = usePortalQuery({ queryKey: ['account-connections', 'account', workspaceId], queryFn: () => connectionGet({ data: { workspaceId } }), enabled: !!workspaceId });
  const [form, setForm] = useState<Form>(EMPTY), [busy, setBusy] = useState<string | null>(null), [message, setMessage] = useState(''), [classify, setClassify] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null), bannerInput = useRef<HTMLInputElement>(null);
  const d = preview.active ? undefined : q.data;
  useEffect(() => {
    if (!d) return;
    setForm({ businessName: d.businessName, phone: d.phone, email: d.email, city: d.city, state: d.state, zip: d.zip, description: d.description, serviceZips: d.serviceZips.join(', '), hoursDays: d.hoursDays, hoursFrom: d.hoursFrom, hoursTo: d.hoursTo, vehicleCounts: Object.fromEntries(VEHICLE_KIND_KEYS.map(k => [k, String(d.vehicleCounts[k])])) as Record<VehicleKind, string>, services: d.services, visibility: d.visibility, legalName: d.legalName, dispatcherPhone: d.dispatcherPhone, dispatcherEmail: d.dispatcherEmail, locations: d.locations.map(l => ({ city: l.city, state: l.state, zips: l.zips.join(', '), services: l.services })), npi: d.npi, medicaid: d.medicaid, ein: d.ein });
  }, [d]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => { setMessage(''); setForm(f => ({ ...f, [key]: value })); };
  const locked = !canManage || !!busy || (!preview.active && !d);
  const setLocation = (i: number, patch: Partial<Location>) => set('locations', form.locations.map((l, n) => n === i ? { ...l, ...patch } : l));

  async function submit() {
    if (preview.active) return previewBlocked();
    const main = cleanZipList(form.serviceZips), places = form.locations.map(l => cleanZipList(l.zips));
    if (main.invalid.length || places.some(p => p.invalid.length)) { setMessage('Enter five-digit ZIP codes separated by commas.'); return; }
    const parsed = profileInput.safeParse({ workspaceId, ...form, state: form.state.trim().toUpperCase(), serviceZips: main.zips, vehicleCounts: Object.fromEntries(VEHICLE_KIND_KEYS.map(k => [k, Number(form.vehicleCounts[k] || 0)])), locations: form.locations.map((l, i) => ({ city: l.city, state: l.state.trim().toUpperCase() || 'FL', zips: places[i]?.zips ?? [], services: l.services })) });
    if (!parsed.success) { const issue = parsed.error.issues[0]; setMessage(`Check ${String(issue?.path[0] ?? 'the form')}: use a valid name, email, two-letter state, five-digit ZIP, whole vehicle counts, a 10-digit NPI and a 9-digit EIN where entered.`); return; }
    setBusy('save');
    try { const r = await save({ data: parsed.data }); await q.refetch(); setMessage(r.numbersSkipped && (form.npi !== (d?.npi ?? '') || form.medicaid !== (d?.medicaid ?? '')) ? 'Profile saved. NPI and Medicaid numbers can be changed only by the business owner.' : 'Business profile saved.'); toast.success('Business profile saved.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Business profile could not be saved.'); toast.error('Business profile could not be saved.'); }
    finally { setBusy(null); }
  }
  async function image(kind: 'logo' | 'banner', file: File | undefined) {
    if (!file) return; if (preview.active) return previewBlocked();
    setBusy(kind);
    try { const body = new FormData(); body.set('file', file); body.set('record', JSON.stringify({ workspaceId, kind })); const r = await uploadImage({ data: body }); if (!r.ok) { setMessage(r.message); toast.error(r.message); } else { await q.refetch(); setMessage(kind === 'logo' ? 'Logo updated and added to your Media Library.' : 'Banner updated and added to your Media Library.'); } }
    catch (e) { setMessage(e instanceof Error ? e.message : 'The image could not be saved. Your current image is unchanged.'); }
    finally { setBusy(null); if (logoInput.current) logoInput.current.value = ''; if (bannerInput.current) bannerInput.current.value = ''; }
  }
  async function reset(kind: 'logo' | 'banner') {
    if (preview.active) return previewBlocked();
    setBusy(kind); try { await resetImage({ data: { workspaceId, kind } }); await q.refetch(); setMessage(kind === 'logo' ? 'Using your business initials.' : 'Banner reset.'); } catch { setMessage('The image could not be reset.'); } finally { setBusy(null); }
  }
  async function document(slot: 'npi' | 'medicaid' | 'ein', file: File | undefined) {
    if (!file) return; if (preview.active) return previewBlocked();
    setBusy(slot);
    try { const body = new FormData(); body.set('file', file); body.set('record', JSON.stringify({ workspaceId, slot })); await uploadDoc({ data: body }); await q.refetch(); setMessage('Document saved privately and added to your Media Library.'); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'The document was not saved.'); }
    finally { setBusy(null); }
  }

  if (!preview.active && q.isLoading) return <p role="status" className="ds-support">Loading business profile…</p>;
  if (!preview.active && q.isError) return <p role="alert" className="ds-support text-ds-error">{q.error instanceof Error ? q.error.message : 'Business profile unavailable.'}</p>;
  return <div className="space-y-5">
    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Business Information</h2><span className="sv2-pill">Editable anytime</span></div><div className="portal-business-body space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="sv2-logo" aria-label="Business logo">{d?.logoUrl ? <img src={d.logoUrl} alt="Business logo" /> : businessInitials(form.businessName)}</div>
        <div className="min-w-0 space-y-2"><p className="ds-label text-ds-primary">Business Logo</p><p className="ds-support">Upload a logo or use your business initials.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex"><input ref={logoInput} type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={locked} onChange={e => void image('logo', e.target.files?.[0])} /><span className="ds-label text-ds-primary">{busy === 'logo' ? 'Checking image…' : 'Upload Logo'}</span></label>
            <DsButton type="button" size="sm" variant="ghost" disabled={locked || !d?.logoUrl} onClick={() => void reset('logo')}>Use Initials</DsButton>
            {preview.active ? <DsButton type="button" size="sm" disabled>View Profile ↗</DsButton> : <Link to="/portal/provider/$providerId" params={{ providerId: workspaceId }} target="_blank" rel="noopener" className="portal-btn-primary" title="Opens a new tab">View Profile ↗</Link>}
          </div>
        </div>
      </div>
      <div className="space-y-2"><p className="ds-label text-ds-primary">Profile Banner</p><div className="sv2-banner" style={d?.bannerUrl ? { backgroundImage: `url(${d.bannerUrl})` } : undefined} role="img" aria-label={d?.bannerUrl ? 'Custom profile banner' : 'Standard profile banner'} />
        <div className="flex flex-wrap items-center gap-2"><label className="inline-flex"><input ref={bannerInput} type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={locked} onChange={e => void image('banner', e.target.files?.[0])} /><span className="ds-label text-ds-primary">{busy === 'banner' ? 'Checking image…' : 'Upload Banner'}</span></label><DsButton type="button" size="sm" variant="ghost" disabled={locked || !d?.bannerUrl} onClick={() => void reset('banner')}>Reset Banner</DsButton><span className="ds-caption" data-banner-guidance>Recommended 1600 × 400 px (4:1, wide). PNG, JPEG or WebP, {PROFILE_IMAGE_LIMIT / 1024 / 1024} MB maximum file size. Images are reviewed before they appear.</span></div>
      </div>
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <div className="sv2-grid3">
          <DsField label="Business Name">{p => <DsInput {...p} value={form.businessName} maxLength={160} onChange={e => set('businessName', e.target.value)} />}</DsField>
          <DsField label="Business Phone">{p => <DsInput {...p} type="tel" value={form.phone} maxLength={32} onChange={e => set('phone', e.target.value)} />}</DsField>
          <DsField label="Business Email">{p => <DsInput {...p} type="email" value={form.email} maxLength={254} onChange={e => set('email', e.target.value)} />}</DsField>
          <DsField label="City">{p => <DsInput {...p} value={form.city} maxLength={100} onChange={e => set('city', e.target.value)} />}</DsField>
          <DsField label="State">{p => <DsInput {...p} value={form.state} maxLength={2} onChange={e => set('state', e.target.value.toUpperCase())} />}</DsField>
          <DsField label="ZIP Code">{p => <DsInput {...p} inputMode="numeric" value={form.zip} maxLength={5} onChange={e => set('zip', e.target.value.replace(/\D/g, ''))} />}</DsField>
        </div>
        <div className="flex flex-wrap items-center gap-2"><DsCheckbox label="Independent Contractor" checked={classify ? !d?.independentContractor : !!d?.independentContractor} onChange={() => setClassify(v => !v)} /><span className="sv2-pill">Private</span></div>
        {classify && <div className="space-y-2"><p className="ds-caption">Changing this classification is confirmed and recorded below; it is never shown on your profile.</p>{preview.active ? <p className="ds-support">Preview only. Classification cannot be changed.</p> : <ProviderClassification workspaceId={workspaceId} />}</div>}
        <div className="sv2-grid3">{SLOTS.map(([slot, label, placeholder]) => <div key={slot} className="min-w-0">
          <DsField label={label}>{p => <DsInput {...p} placeholder={placeholder} value={form[slot]} disabled={slot !== 'ein' && d ? !d.canEditNumbers : undefined} onChange={e => set(slot, e.target.value.trim())} />}</DsField>
          <label className="sv2-file"><span className="ds-caption min-w-0 truncate">{d?.documents[slot] ?? 'No document selected'}</span><span className="ds-label text-ds-primary">{busy === slot ? 'Uploading…' : '+ Upload'}</span><input type="file" className="sr-only" accept="application/pdf,image/png,image/jpeg,image/webp" aria-label={`Upload ${label} document`} onChange={e => { void document(slot, e.target.files?.[0]); e.target.value = ''; }} /></label>
        </div>)}</div>
        <p className="ds-caption">Uploaded images and documents are added to your private <Link to="/portal/media" search={{driver:null}} className="text-ds-link underline">Media Library</Link> automatically. Verification documents and these numbers stay private.</p>
      </fieldset>
    </div></section>

    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Public Profile</h2><span className="sv2-pill">Visible to Connections, Facilities &amp; Patients</span></div><div className="portal-business-body space-y-4"><fieldset disabled={locked} className="min-w-0 space-y-4">
      <div className="sv2-grid2">
        <DsField label={`Business Description · ${form.description.length} / 500`}>{p => <DsTextarea {...p} rows={6} maxLength={500} value={form.description} onChange={e => set('description', e.target.value)} />}</DsField>
        <div className="min-w-0"><h3 className="ds-label text-ds-primary">Visible in Connections</h3><p className="ds-support">Choose what to share with Connections, Facilities and Patients.</p>
          <div className="sv2-grid2 mt-2">{VISIBILITY_FIELDS.map(f => <DsCheckbox key={f.key} label={f.label} checked={form.visibility[f.key]} onChange={e => set('visibility', { ...form.visibility, [f.key]: e.target.checked })} />)}
            <DsCheckbox label="Phone" checked={sharing.data.defaultPhone} disabled={sharing.busy || sharing.loading} onChange={e => void sharing.setDefaults(sharing.data.defaultEmail, e.target.checked)} />
            <DsCheckbox label="Email" checked={sharing.data.defaultEmail} disabled={sharing.busy || sharing.loading} onChange={e => void sharing.setDefaults(e.target.checked, sharing.data.defaultPhone)} /></div>
          <p className="ds-caption mt-2">Phone and Email save as soon as you change them and are shown only to accepted connections. They set the starting choice for new connections; each existing connection keeps its own choice, editable below.</p></div>
      </div>
      <details className="sv2-sub"><summary className="ds-label">Sharing with existing connections</summary><div className="space-y-3 mt-3">{(connections.data?.connections ?? []).filter(c => c.active).map(c => {const other = c.workspace_a === workspaceId ? c.workspace_b : c.workspace_a, name = connections.data?.names.find(n => n.id === other)?.display_name ?? 'Connected business', choice = sharing.forConnection(c.id); return <section key={c.id} className="border-2 border-dotted border-ds-border rounded-ds p-3"><h3 className="ds-label">{name}</h3><ShareSwitch label={`Share my email with ${name}`} checked={choice.shareEmail} disabled={locked || sharing.busy || preview.active} onChange={v => void sharing.setConnection(c.id,v,choice.sharePhone)} /><ShareSwitch label={`Share my phone with ${name}`} checked={choice.sharePhone} disabled={locked || sharing.busy || preview.active} onChange={v => void sharing.setConnection(c.id,choice.shareEmail,v)} /></section>;})}{!connections.data?.connections?.some(c => c.active) && <p className="ds-support">No active connections.</p>}</div></details>
      <div className="sv2-sub space-y-2"><h3 className="ds-label text-ds-primary">Services Offered <span className="ds-caption font-normal">(click + or ×)</span></h3><Chips label="Services offered" value={form.services} disabled={locked} onChange={v => set('services', v)} /></div>
      <div className="sv2-grid2">
        <DsField label="Service ZIP Codes (comma separated)">{p => <DsInput {...p} value={form.serviceZips} onChange={e => set('serviceZips', e.target.value)} onBlur={() => { const c = cleanZipList(form.serviceZips); if (!c.invalid.length) set('serviceZips', c.zips.join(', ')); }} />}</DsField>
        <div className="sv2-grid3">
          <DsField label="Typical Days">{p => <DsSelect {...p} value={form.hoursDays} onChange={e => set('hoursDays', e.target.value as HoursDays)}>{Object.entries(HOURS_DAYS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</DsSelect>}</DsField>
          <DsField label="From">{p => <DsInput {...p} type="time" value={form.hoursFrom} onChange={e => set('hoursFrom', e.target.value)} />}</DsField>
          <DsField label="To">{p => <DsInput {...p} type="time" value={form.hoursTo} onChange={e => set('hoursTo', e.target.value)} />}</DsField>
        </div>
      </div>
      <div className="sv2-sub space-y-2"><h3 className="ds-label text-ds-primary">Vehicles by Service Type</h3><div className="sv2-vehicles">{VEHICLE_KIND_KEYS.map(k => <DsField key={k} label={VEHICLE_KINDS[k]}>{p => <DsInput {...p} type="number" min={0} step={1} value={form.vehicleCounts[k]} onChange={e => set('vehicleCounts', { ...form.vehicleCounts, [k]: e.target.value.replace(/\D/g, '') })} />}</DsField>)}</div></div>
    </fieldset></div></section>

    <section className="portal-business-section"><div className="portal-business-heading sv2-head"><h2 className="ds-subheading uppercase">Additional Business Information</h2><span className="ds-caption">Optional</span></div><div className="portal-business-body space-y-4"><fieldset disabled={locked} className="min-w-0 space-y-4">
      <div className="sv2-grid3">
        <DsField label="Legal Business Name">{p => <DsInput {...p} placeholder="Registered business name" value={form.legalName} maxLength={160} onChange={e => set('legalName', e.target.value)} />}</DsField>
        <DsField label="Dispatcher Phone">{p => <DsInput {...p} type="tel" placeholder="Phone number" value={form.dispatcherPhone} maxLength={32} onChange={e => set('dispatcherPhone', e.target.value)} />}</DsField>
        <DsField label="Dispatcher Email">{p => <DsInput {...p} type="email" placeholder="dispatch@example.com" value={form.dispatcherEmail} maxLength={254} onChange={e => set('dispatcherEmail', e.target.value)} />}</DsField>
      </div>
      <div className="sv2-sub space-y-3"><div className="sv2-row"><h3 className="ds-label text-ds-primary">Additional Service Locations</h3><DsButton type="button" size="sm" variant="secondary" disabled={form.locations.length >= 25} onClick={() => set('locations', [...form.locations, { city: '', state: 'FL', zips: '', services: [] }])}>+ Add Location</DsButton></div>
        <p className="ds-support">Additional cities, states, ZIP codes and the services offered there.</p>
        {form.locations.map((l, i) => <div key={i} className="sv2-sub space-y-2" role="group" aria-label={`Additional location ${i + 1}`}>
          <div className="sv2-grid3"><DsField label="City">{p => <DsInput {...p} value={l.city} maxLength={100} onChange={e => setLocation(i, { city: e.target.value })} />}</DsField><DsField label="State">{p => <DsInput {...p} value={l.state} maxLength={2} onChange={e => setLocation(i, { state: e.target.value.toUpperCase() })} />}</DsField><DsField label="ZIP codes">{p => <DsInput {...p} value={l.zips} onChange={e => setLocation(i, { zips: e.target.value })} />}</DsField></div>
          <p className="ds-support">Services at this location</p><Chips label={`Services at location ${i + 1}`} value={l.services} disabled={locked} onChange={v => setLocation(i, { services: v })} />
          <DsButton type="button" size="sm" variant="ghost" onClick={() => set('locations', form.locations.filter((_, n) => n !== i))}>Remove location</DsButton>
        </div>)}
      </div>
    </fieldset>
      <div className="flex flex-wrap items-center gap-3"><DsButton type="button" disabled={locked} onClick={() => void submit()}>{busy === 'save' ? 'Saving…' : 'Save Business Profile'}</DsButton><p role="status" className="ds-caption min-w-0">{preview.active ? 'Preview only — nothing is saved.' : !canManage ? 'Only the business owner or an account administrator can change these.' : message}</p></div>
    </div></section>
  </div>;
}
