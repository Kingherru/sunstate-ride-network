import { z } from 'zod';

/** Provider Settings → Business Information & Profile: shared rules for the editor, the saved record and the visitor view. */
export const PROFILE_SERVICES = {
  ambulatory: 'Ambulatory Transportation', wheelchair: 'Wheelchair Transportation', stretcher: 'Stretcher / Gurney', child_care: 'Child Care',
  medical_delivery: 'Medical Delivery', sit_with_patients: 'Sit With Patients', medicaid_provider: 'Medicaid Provider', accepts_insurance: 'Accepts Insurance', broker_provider: 'Broker Provider',
} as const;
export type ProfileService = keyof typeof PROFILE_SERVICES;
export const PROFILE_SERVICE_KEYS = Object.keys(PROFILE_SERVICES) as ProfileService[];
export const VEHICLE_KINDS = { ambulatory: 'Ambulatory', wheelchair: 'Wheelchair', stretcher: 'Stretcher', child_care: 'Child Care', medical_delivery: 'Medical Delivery' } as const;
export type VehicleKind = keyof typeof VEHICLE_KINDS;
export const VEHICLE_KIND_KEYS = Object.keys(VEHICLE_KINDS) as VehicleKind[];
export const HOURS_DAYS = { mon_fri: 'Monday – Friday', mon_sun: 'Monday – Sunday', weekends: 'Weekends', mon_sat: 'Monday – Saturday', sat: 'Saturday', sun: 'Sunday' } as const;
export type HoursDays = keyof typeof HOURS_DAYS;

/** Fields a business may show or hide on its profile. Phone and email are not here: they follow the existing per-connection contact sharing. */
export const VISIBILITY_FIELDS = [
  { key: 'logo', label: 'Logo', on: true }, { key: 'name', label: 'Business name', on: true }, { key: 'city', label: 'City', on: true }, { key: 'state', label: 'State', on: true },
  { key: 'zip', label: 'ZIP code', on: false }, { key: 'description', label: 'Description', on: true }, { key: 'service_zips', label: 'Service ZIP codes', on: true },
  { key: 'hours', label: 'Operating hours', on: true }, { key: 'vehicle_counts', label: 'Vehicle counts', on: true }, { key: 'services', label: 'Services', on: true },
  { key: 'legal_name', label: 'Legal name', on: false }, { key: 'dispatcher_phone', label: 'Dispatcher phone', on: false }, { key: 'dispatcher_email', label: 'Dispatcher email', on: false },
  { key: 'locations', label: 'Other locations', on: true },
] as const;
export type VisibilityKey = (typeof VISIBILITY_FIELDS)[number]['key'];
export type Visibility = Record<VisibilityKey, boolean>;
export const DEFAULT_VISIBILITY = Object.fromEntries(VISIBILITY_FIELDS.map(f => [f.key, f.on])) as Visibility;
/** Saved choices win; a field with no saved choice keeps its default. Unknown keys are ignored. */
export function readVisibility(saved: unknown): Visibility {
  const s = saved && typeof saved === 'object' ? saved as Record<string, unknown> : {};
  return Object.fromEntries(VISIBILITY_FIELDS.map(f => [f.key, typeof s[f.key] === 'boolean' ? s[f.key] as boolean : f.on])) as Visibility;
}

const zip = z.string().regex(/^\d{5}$/);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const serviceKey = z.enum(PROFILE_SERVICE_KEYS as [ProfileService, ...ProfileService[]]);
export const profileLocation = z.object({ city: z.string().trim().max(100), state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/), zips: z.array(zip).max(60), services: z.array(serviceKey).max(9) }).strict();
export type ProfileLocation = z.infer<typeof profileLocation>;
export const additionalFee = z.object({ label: z.string().trim().min(1).max(80), cents: z.number().int().nonnegative().max(10_000_000) }).strict();
const count = z.number().int().min(0).max(9999);
export const profileInput = z.object({
  workspaceId: z.string().uuid(),
  businessName: z.string().trim().min(1).max(160), phone: z.string().trim().max(32), email: z.string().trim().email().max(254).or(z.literal('')),
  city: z.string().trim().max(100), state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/), zip: zip.or(z.literal('')),
  description: z.string().trim().max(500), serviceZips: z.array(zip).max(200),
  hoursDays: z.enum(Object.keys(HOURS_DAYS) as [HoursDays, ...HoursDays[]]), hoursFrom: clock.or(z.literal('')), hoursTo: clock.or(z.literal('')),
  vehicleCounts: z.object({ ambulatory: count, wheelchair: count, stretcher: count, child_care: count, medical_delivery: count }).strict(),
  services: z.array(serviceKey).max(9),
  visibility: z.object(Object.fromEntries(VISIBILITY_FIELDS.map(f => [f.key, z.boolean()])) as Record<VisibilityKey, z.ZodBoolean>).strict(),
  legalName: z.string().trim().max(160), dispatcherPhone: z.string().trim().max(32), dispatcherEmail: z.string().trim().email().max(254).or(z.literal('')),
  locations: z.array(profileLocation).max(25),
  npi: z.string().regex(/^(?:\d{10})?$/), medicaid: z.string().trim().max(60), ein: z.string().regex(/^(?:\d{2}-?\d{7})?$/),
}).strict();
export type ProfileInput = z.infer<typeof profileInput>;

/** "32202, 32204 ,32202" → unique five-digit ZIPs in the order typed, plus anything that is not a ZIP. */
export function cleanZipList(value: string): { zips: string[]; invalid: string[] } {
  const parts = [...new Set(value.split(',').map(p => p.trim()).filter(Boolean))];
  return { zips: parts.filter(p => /^\d{5}$/.test(p)), invalid: parts.filter(p => !/^\d{5}$/.test(p)) };
}
export function businessInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase() || 'MF';
}
export function clockLabel(time: string, twentyFour: boolean): string {
  if (!time) return ''; if (twentyFour) return time;
  const [h = '0', m = '00'] = time.split(':'); const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
}
export function hoursLabel(days: HoursDays, from: string, to: string, twentyFour: boolean): string {
  const times = [clockLabel(from, twentyFour), clockLabel(to, twentyFour)].filter(Boolean).join(' – ');
  return [HOURS_DAYS[days], times].filter(Boolean).join(' · ');
}

/** Everything saved about a business that could appear on its profile, before visibility is applied. Never contains NPI, Medicaid, EIN, documents or account details. */
export type ProfileSource = {
  workspaceId: string; businessName: string; city: string; state: string; zip: string; description: string; serviceZips: string[];
  hoursDays: HoursDays; hoursFrom: string; hoursTo: string; vehicleCounts: Record<VehicleKind, number>; services: ProfileService[];
  legalName: string; dispatcherPhone: string; dispatcherEmail: string; locations: ProfileLocation[];
};
export type PublicProfile = {
  workspaceId: string; name: string; initials: string | null; logoUrl: string | null; bannerUrl: string | null; place: string; description: string;
  facts: { label: string; value: string }[]; hours: { days: HoursDays; from: string; to: string } | null;
  services: string[]; vehicles: string[]; locations: { place: string; zips: string; services: string[] }[];
};
/**
 * The one place a saved profile becomes what a visitor receives. A hidden field is left out of the result entirely,
 * so it is never in the response. Phone and email arrive only when the caller already established they are shared with this viewer.
 */
export function projectProfile(source: ProfileSource, visibility: Visibility, extra: { logoUrl: string | null; bannerUrl: string | null; sharedPhone: string | null; sharedEmail: string | null }): PublicProfile {
  const v = visibility;
  const name = v.name && source.businessName ? source.businessName : 'Transportation provider';
  const facts: { label: string; value: string }[] = [];
  const fact = (shown: boolean, label: string, value: string | null | undefined) => { if (shown && value && value.trim()) facts.push({ label, value: value.trim() }); };
  fact(v.zip, 'Business ZIP', source.zip);
  fact(v.service_zips, 'Service ZIP codes', source.serviceZips.join(', '));
  fact(true, 'Business phone', extra.sharedPhone);
  fact(true, 'Business email', extra.sharedEmail);
  fact(v.legal_name, 'Legal name', source.legalName);
  fact(v.dispatcher_phone, 'Dispatcher phone', source.dispatcherPhone);
  fact(v.dispatcher_email, 'Dispatcher email', source.dispatcherEmail);
  const showHours = v.hours && (source.hoursFrom || source.hoursTo);
  return {
    workspaceId: source.workspaceId, name,
    initials: v.logo && v.name ? businessInitials(source.businessName) : null,
    logoUrl: v.logo ? extra.logoUrl : null, bannerUrl: extra.bannerUrl,
    place: [v.city ? source.city : '', v.state ? source.state : ''].filter(Boolean).join(', '),
    description: v.description ? source.description : '',
    facts, hours: showHours ? { days: source.hoursDays, from: source.hoursFrom, to: source.hoursTo } : null,
    services: v.services ? source.services.map(s => PROFILE_SERVICES[s]) : [],
    vehicles: v.vehicle_counts ? VEHICLE_KIND_KEYS.filter(k => source.vehicleCounts[k] > 0).map(k => `${VEHICLE_KINDS[k]} · ${source.vehicleCounts[k]}`) : [],
    locations: v.locations ? source.locations.filter(l => l.city || l.zips.length).map(l => ({ place: [l.city, l.state].filter(Boolean).join(', '), zips: l.zips.join(', '), services: v.services ? l.services.map(s => PROFILE_SERVICES[s]) : [] })) : [],
  };
}

export type ConnectionState = { kind: 'self' } | { kind: 'viewer' } | { kind: 'none' } | { kind: 'pending_sent'; invitationId: string } | { kind: 'pending_incoming'; invitationId: string } | { kind: 'connected'; connectionId: string };
export const PROFILE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const PROFILE_IMAGE_LIMIT = 5 * 1024 * 1024;
/** One neutral message for every image that cannot be used, whatever the reason. */
export const IMAGE_NOT_ACCEPTED = 'This image could not be used. Your current image is unchanged. Please choose a different image.';
