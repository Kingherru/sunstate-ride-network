import { MEDIA_BUCKET } from './media-library-rules';
import { IMAGE_NOT_ACCEPTED, hoursLabel, projectProfile, readVisibility, additionalFee, PROFILE_SERVICE_KEYS, VEHICLE_KIND_KEYS, HOURS_DAYS, profileLocation, type ConnectionState, type HoursDays, type ProfileInput, type ProfileLocation, type ProfileService, type ProfileSource, type VehicleKind } from './provider-profile';
import { z } from 'zod';

type Ctx = { supabase: any; userId: string };
const SLOTS = ['npi', 'medicaid', 'ein'] as const;
export type DocumentSlot = (typeof SLOTS)[number];

async function requireManager(context: Ctx, workspaceId: string) {
  const { data, error } = await context.supabase.rpc('can_manage_provider_profile', { _ws: workspaceId });
  if (error || data !== true) throw new Error('Business profile settings are available to the active owner or an account administrator of this provider business.');
}
function settingsSource(workspaceId: string, ws: any, np: any, st: any): ProfileSource {
  const counts = (st?.vehicle_counts ?? {}) as Record<string, unknown>;
  const locations = z.array(profileLocation).safeParse(st?.locations ?? []);
  const days = String(st?.hours_days ?? 'mon_fri');
  return {
    workspaceId, businessName: ws?.display_name ?? '', city: np?.location_city ?? '', state: st?.state ?? 'FL', zip: st?.zip ?? np?.location_zip ?? '',
    description: (np?.description ?? '').slice(0, 500), serviceZips: (st ? st.service_zips : np?.zips) ?? [],
    hoursDays: (days in HOURS_DAYS ? days : 'mon_fri') as HoursDays, hoursFrom: st?.hours_from ?? '', hoursTo: st?.hours_to ?? '',
    vehicleCounts: Object.fromEntries(VEHICLE_KIND_KEYS.map(k => [k, Number.isInteger(counts[k]) ? Number(counts[k]) : 0])) as Record<VehicleKind, number>,
    services: ((st?.services ?? []) as string[]).filter((s): s is ProfileService => (PROFILE_SERVICE_KEYS as string[]).includes(s)),
    legalName: ws?.legal_business_name ?? '', dispatcherPhone: ws?.dispatch_phone ?? '', dispatcherEmail: st?.dispatcher_email ?? '',
    locations: locations.success ? locations.data as ProfileLocation[] : [],
  };
}
async function signedImages(workspaceId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: rows } = await supabaseAdmin.from('provider_profile_images').select('kind,storage_path').eq('workspace_id', workspaceId);
  const out: { logoUrl: string | null; bannerUrl: string | null } = { logoUrl: null, bannerUrl: null };
  for (const row of rows ?? []) {
    // Screened images only: the row exists only after screening passed. Links are short-lived.
    const { data } = await supabaseAdmin.storage.from(MEDIA_BUCKET).createSignedUrl(row.storage_path, 3600);
    if (row.kind === 'logo') out.logoUrl = data?.signedUrl ?? null; else out.bannerUrl = data?.signedUrl ?? null;
  }
  return out;
}

export async function readOwnProfile(context: Ctx, workspaceId: string) {
  await requireManager(context, workspaceId);
  const db = context.supabase;
  const [{ data: ws, error: wsError }, { data: np }, { data: st }, { data: owner }] = await Promise.all([
    db.from('workspaces').select('display_name,legal_business_name,business_phone,dispatch_phone,provider_subtype').eq('id', workspaceId).single(),
    db.from('provider_network_profiles').select('description,location_city,location_zip,zips,business_contact_email,business_contact_phone').eq('workspace_id', workspaceId).maybeSingle(),
    db.from('provider_profile_settings').select('*').eq('workspace_id', workspaceId).maybeSingle(),
    db.from('workspace_members').select('user_id').eq('workspace_id', workspaceId).eq('role', 'owner').eq('is_contractor', false).is('removed_at', null).maybeSingle(),
  ]);
  if (wsError || !ws) throw new Error('Business profile unavailable.');
  const { data: numbers } = owner ? await db.from('member_profiles').select('npi,medicaid_number').eq('user_id', owner.user_id).maybeSingle() : { data: null };
  const media = (st?.document_media ?? {}) as Record<string, unknown>;
  const ids = SLOTS.map(s => media[s]).filter((v): v is string => typeof v === 'string');
  const { data: files } = ids.length ? await db.from('provider_media').select('id,file_name').in('id', ids) : { data: [] };
  const fileName = (slot: DocumentSlot) => (files ?? []).find((f: { id: string }) => f.id === media[slot])?.file_name ?? null;
  const source = settingsSource(workspaceId, ws, np, st);
  const fees = z.array(additionalFee).safeParse(st?.additional_fees ?? []);
  return {
    ...source, phone: ws.business_phone ?? np?.business_contact_phone ?? '', email: np?.business_contact_email ?? '',
    visibility: readVisibility(st?.visibility), independentContractor: ws.provider_subtype === 'independent_contractor',
    npi: numbers?.npi ?? '', medicaid: numbers?.medicaid_number ?? '', ein: st?.ein ?? '', canEditNumbers: owner?.user_id === context.userId,
    documents: { npi: fileName('npi'), medicaid: fileName('medicaid'), ein: fileName('ein') },
    additionalFees: fees.success ? fees.data : [], saved: !!st,
    ...(await signedImages(workspaceId)),
  };
}

export async function saveOwnProfile(context: Ctx, input: ProfileInput) {
  await requireManager(context, input.workspaceId);
  const db = context.supabase, ws = input.workspaceId;
  const [{ data: current, error }, { data: np }, { data: owner }] = await Promise.all([
    db.from('workspaces').select('display_name,legal_business_name,business_phone,dispatch_phone,business_address,mailing_address,operating_hours').eq('id', ws).single(),
    db.from('provider_network_profiles').select('description,location_city,facility_category,business_contact_email,business_contact_phone,contact_email_public,contact_phone_public,accepting_connections').eq('workspace_id', ws).maybeSingle(),
    db.from('workspace_members').select('user_id').eq('workspace_id', ws).eq('role', 'owner').eq('is_contractor', false).is('removed_at', null).maybeSingle(),
  ]);
  if (error || !current) throw new Error('Business profile unavailable.');
  const hours = input.hoursFrom || input.hoursTo ? hoursLabel(input.hoursDays, input.hoursFrom, input.hoursTo, false) : current.operating_hours ?? '';
  const details = { display_name: input.businessName, legal_business_name: input.legalName, business_phone: input.phone, dispatch_phone: input.dispatcherPhone, business_address: current.business_address ?? '', mailing_address: current.mailing_address ?? '', operating_hours: hours.slice(0, 500) };
  if ((['display_name', 'legal_business_name', 'business_phone', 'dispatch_phone', 'operating_hours'] as const).some(k => (current[k] ?? '') !== details[k])) {
    const { error: e } = await db.rpc('save_workspace_business_settings', { _ws: ws, _details: details });
    if (e) throw new Error('Business name and phone could not be saved. Nothing was changed.');
  }
  if ((np?.location_city ?? '') !== input.city || (np?.description ?? '') !== input.description || (np?.business_contact_email ?? '') !== input.email || (np?.business_contact_phone ?? '') !== input.phone) {
    // Existing audited identity save; the existing "show exactly this contact" approvals and accepting-connections choice are passed through unchanged.
    const { error: e } = await db.rpc('save_shared_business_identity', { _ws: ws, _city: input.city, _description: input.description, _category: np?.facility_category ?? '', _email: input.email, _phone: input.phone, _email_public: !!np?.contact_email_public, _phone_public: !!np?.contact_phone_public, _accepting: !!np?.accepting_connections, _confirmed: true });
    if (e) throw new Error('City, description and business email could not be saved. Earlier parts of this save were kept.');
  }
  let numbersSkipped = false;
  if (owner?.user_id === context.userId) {
    const { error: e } = await db.from('member_profiles').upsert({ user_id: context.userId, npi: input.npi || null, medicaid_number: input.medicaid || null }, { onConflict: 'user_id' });
    if (e) throw new Error('NPI and Medicaid numbers could not be saved. Earlier parts of this save were kept.');
  } else numbersSkipped = true;
  const row = { workspace_id: ws, state: input.state, zip: input.zip || null, service_zips: input.serviceZips, hours_days: input.hoursDays, hours_from: input.hoursFrom || null, hours_to: input.hoursTo || null, vehicle_counts: input.vehicleCounts, services: input.services, locations: input.locations, visibility: input.visibility, dispatcher_email: input.dispatcherEmail || null, ein: input.ein || null, updated_by: context.userId, updated_at: new Date().toISOString() };
  const { error: e } = await db.from('provider_profile_settings').upsert(row, { onConflict: 'workspace_id' });
  if (e) throw new Error('Profile details could not be saved. Earlier parts of this save were kept.');
  return { ok: true as const, numbersSkipped };
}

export async function saveFees(context: Ctx, workspaceId: string, fees: z.infer<typeof additionalFee>[]) {
  await requireManager(context, workspaceId);
  const { error } = await context.supabase.from('provider_profile_settings').upsert({ workspace_id: workspaceId, additional_fees: fees, updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: 'workspace_id' });
  if (error) throw new Error('Additional fees could not be saved.');
  return { ok: true as const };
}

/** Logo or banner. The file never reaches storage until its real format is confirmed and screening passes; a refused file is simply dropped and the current image stays. */
export async function uploadProfileImage(context: Ctx, form: FormData): Promise<{ ok: true } | { ok: false; reason: 'format' | 'not_accepted' | 'screening_unavailable'; message: string }> {
  const record = z.object({ workspaceId: z.string().uuid(), kind: z.enum(['logo', 'banner']) }).strict().parse(JSON.parse(String(form.get('record'))));
  await requireManager(context, record.workspaceId);
  const file = form.get('file'); if (!(file instanceof File)) throw new Error('Choose an image.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { validProfileImage, screenPublicImage } = await import('./image-screening.server');
  const type = validProfileImage(bytes, file.type);
  if (!type) return { ok: false, reason: 'format', message: 'Use a PNG, JPEG or WebP image up to 5 MB. Your current image is unchanged.' };
  const verdict = await screenPublicImage(bytes, type);
  if (verdict === 'unavailable') return { ok: false, reason: 'screening_unavailable', message: 'Image review is not available right now, so new logos and banners cannot be added yet. Your current image is unchanged.' };
  if (verdict !== 'allowed') return { ok: false, reason: 'not_accepted', message: IMAGE_NOT_ACCEPTED };
  const id = crypto.randomUUID(), path = `media/${record.workspaceId}/${id}`;
  const { error: uploadError } = await context.supabase.storage.from(MEDIA_BUCKET).upload(path, new Blob([bytes], { type }), { contentType: type, upsert: false });
  if (uploadError) throw new Error('The image could not be stored. Your current image is unchanged.');
  // Same private Media Library record every other provider file gets, so the image appears there automatically.
  const { error: mediaError } = await context.supabase.from('provider_media').insert({ id, workspace_id: record.workspaceId, driver_id: null, file_name: (file.name || `${record.kind}`).slice(0, 200), content_type: type, category: 'Business', expires_on: null, storage_path: path });
  if (mediaError) { await context.supabase.storage.from(MEDIA_BUCKET).remove([path]); throw new Error('The image could not be saved. Your current image is unchanged.'); }
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.from('provider_profile_images').upsert({ workspace_id: record.workspaceId, kind: record.kind, media_id: id, storage_path: path, content_type: type, screened_at: new Date().toISOString(), screened_by: context.userId }, { onConflict: 'workspace_id,kind' });
  if (error) throw new Error('The image was added to your Media Library but could not be set on the profile. Your current image is unchanged.');
  return { ok: true };
}
export async function resetProfileImage(context: Ctx, workspaceId: string, kind: 'logo' | 'banner') {
  await requireManager(context, workspaceId);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.from('provider_profile_images').delete().eq('workspace_id', workspaceId).eq('kind', kind);
  if (error) throw new Error('The image could not be reset.');
  return { ok: true as const };
}

/** Private NPI / Medicaid / EIN document: stored through the existing private Media Library upload and linked to its field. Never screened or sent anywhere. */
export async function uploadIdentifierDocument(context: Ctx, form: FormData) {
  const record = z.object({ workspaceId: z.string().uuid(), slot: z.enum(SLOTS) }).strict().parse(JSON.parse(String(form.get('record'))));
  await requireManager(context, record.workspaceId);
  const file = form.get('file'); if (!(file instanceof File)) throw new Error('Choose a file.');
  const { uploadMedia } = await import('./media-library.server');
  const next = new FormData(); next.set('file', file); next.set('record', JSON.stringify({ workspaceId: record.workspaceId, driverId: null, category: 'Business', expiresOn: null }));
  const { id } = await uploadMedia(context, next);
  const { data: st } = await context.supabase.from('provider_profile_settings').select('document_media').eq('workspace_id', record.workspaceId).maybeSingle();
  const { error } = await context.supabase.from('provider_profile_settings').upsert({ workspace_id: record.workspaceId, document_media: { ...((st?.document_media ?? {}) as Record<string, unknown>), [record.slot]: id }, updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: 'workspace_id' });
  if (error) throw new Error('The document is in your Media Library but could not be linked to this field.');
  return { ok: true as const, name: file.name.slice(0, 200) };
}

/**
 * What another signed-in account may see of a provider. Allowed only for the business itself, an accepted connection,
 * or a provider that chose to appear in signed-in search. Hidden fields, private numbers, documents and account details are never read into the result.
 */
export async function readProviderProfile(context: Ctx, providerId: string, viewerWorkspaceId: string | null) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: memberships } = await context.supabase.from('workspace_members').select('workspace_id,role,is_contractor').eq('user_id', context.userId).is('removed_at', null);
  const mine = (memberships ?? []) as { workspace_id: string; role: string; is_contractor: boolean }[];
  const myIds = mine.map(m => m.workspace_id);
  const self = myIds.includes(providerId);
  const [{ data: ws }, { data: consent }, { data: links }] = await Promise.all([
    supabaseAdmin.from('workspaces').select('display_name,legal_business_name,business_phone,dispatch_phone,account_type,status').eq('id', providerId).maybeSingle(),
    supabaseAdmin.from('business_search_consents').select('signed_in_enabled').eq('workspace_id', providerId).maybeSingle(),
    myIds.length ? supabaseAdmin.from('account_business_connections').select('id,workspace_a,workspace_b').eq('active', true).or(`workspace_a.eq.${providerId},workspace_b.eq.${providerId}`) : Promise.resolve({ data: [] as { id: string; workspace_a: string; workspace_b: string }[] }),
  ]);
  const connections = (links ?? []).filter(c => myIds.includes(c.workspace_a === providerId ? c.workspace_b : c.workspace_a));
  if (!ws || ws.account_type !== 'provider' || ws.status !== 'active' || !(self || connections.length || consent?.signed_in_enabled === true)) throw new Error('This provider profile is not available.');
  const [{ data: np }, { data: st }, images] = await Promise.all([
    supabaseAdmin.from('provider_network_profiles').select('description,location_city,location_zip,zips,business_contact_email,business_contact_phone').eq('workspace_id', providerId).maybeSingle(),
    supabaseAdmin.from('provider_profile_settings').select('state,zip,service_zips,hours_days,hours_from,hours_to,vehicle_counts,services,locations,visibility,dispatcher_email').eq('workspace_id', providerId).maybeSingle(),
    signedImages(providerId),
  ]);
  const acting = viewerWorkspaceId ? mine.find(m => m.workspace_id === viewerWorkspaceId && ['owner', 'admin'].includes(m.role) && !m.is_contractor) : undefined;
  let connection: ConnectionState = self ? { kind: 'self' } : { kind: 'viewer' };
  let sharedPhone: string | null = null, sharedEmail: string | null = null;
  if (acting && !self) {
    const link = connections.find(c => [c.workspace_a, c.workspace_b].includes(acting.workspace_id));
    if (link) {
      connection = { kind: 'connected', connectionId: link.id };
      // The existing per-connection choices decide contact details; nothing is shown unless the provider shares it with this connection.
      try { const { readConnectionSharing } = await import('./connection-sharing.server'); const mineShare = (await readConnectionSharing(context, acting.workspace_id)).connections.find(c => c.connectionId === link.id); sharedPhone = mineShare?.theirPhone ?? null; sharedEmail = mineShare?.theirEmail ?? null; } catch { /* stays hidden */ }
    } else {
      const now = new Date().toISOString();
      const [{ data: sent }, { data: incoming }] = await Promise.all([
        supabaseAdmin.from('account_connection_invitations').select('id').eq('inviter_workspace_id', acting.workspace_id).eq('recipient_workspace_id', providerId).eq('status', 'pending').gt('expires_at', now).order('created_at', { ascending: false }).limit(1),
        supabaseAdmin.from('account_connection_invitations').select('id').eq('inviter_workspace_id', providerId).eq('recipient_workspace_id', acting.workspace_id).eq('status', 'pending').gt('expires_at', now).order('created_at', { ascending: false }).limit(1),
      ]);
      connection = incoming?.[0] ? { kind: 'pending_incoming', invitationId: incoming[0].id } : sent?.[0] ? { kind: 'pending_sent', invitationId: sent[0].id } : { kind: 'none' };
    }
  }
  const profile = projectProfile(settingsSource(providerId, ws, np, st), readVisibility(st?.visibility), { ...images, sharedPhone, sharedEmail });
  return { profile, connection, requestable: consent?.signed_in_enabled === true };
}
