import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { settingsGroupFor } from '../src/components/portal/ProviderSettings';
import { changedPreferenceGroups, validRadius } from '../src/components/portal/SettingsPreferences';
import { PROPOSED_FEES } from '../src/components/portal/SettingsBilling';
import { PROVIDER_API_ENDPOINTS, websiteSnippet } from '../src/components/portal/SettingsApi';
import { MEMBERSHIP_PRICING } from '../src/lib/membership-pricing';

const read = (p: string) => readFileSync(p, 'utf8');
const form = read('src/components/requests/RequestForm.tsx');

describe('one shared trip form', () => {
  it('every booking entry point renders the shared form, with no second passenger form', () => {
    for (const file of ['src/routes/book.tsx', 'src/routes/_authenticated/portal.requests.new.tsx', 'src/components/admin/OnBehalfRequest.tsx', 'src/components/portal/ProviderTrips.tsx', 'src/components/portal/NewTripWorkspace.tsx'])
      expect([file, /<RequestForm\b/.test(read(file))]).toEqual([file, true]);
    expect(form.match(/data-form-section="Passenger Information"/g)).toHaveLength(1);
    expect(form.match(/Billing information/g)).toHaveLength(1);
  });
  it('layout no longer depends on the audience', () => {
    expect(form).not.toMatch(/commerce\?\.provider \? "(grid|trip-native-timing)/);
    expect(form).toContain('<CompactTimeContext.Provider value={true}>');
    expect(form).not.toContain("Building / Doctor's office / Suite (optional)");
    expect(read('src/components/portal/NewTripWorkspace.tsx')).not.toContain('md:grid-cols-2');
    expect(read('src/components/requests/AppointmentWaitRequest.tsx')).toContain('data-form-section="Wait time"');
  });
  it('private provider tools stay behind the provider workspace', () => {
    for (const tool of ['<PatientDriverSuggestion', 'aria-label="Matching saved patients"', 'commerce.waitSlot', '<ProviderInvitation', 'aria-label="Driver payouts by leg"', 'Submit to Referral Network</DsButton>']) {
      const line = form.split('\n').find(l => l.includes(tool)) ?? '';
      expect([tool, line.includes('commerce?.provider &&')]).toEqual([tool, true]);
    }
    expect(form).toContain('commerce?.provider && commerce.workspaceId ? await ownedSubmit(');
    expect(form).toContain('onBehalf ? submitAdmin(');
  });
});

describe('settings clean-up', () => {
  it('maps bookmarks onto the tabs, with integrations on API', () => {
    expect(settingsGroupFor('integrations')).toBe('api'); expect(settingsGroupFor('api')).toBe('api');
    expect(settingsGroupFor('team')).toBe('profile'); expect(settingsGroupFor('security')).toBe('preferences');
  });
  it('removed panels are not rendered by main Settings and W-2 pay moved to Fleet', () => {
    const settings = read('src/components/portal/ProviderSettings.tsx');
    for (const gone of ['RegionalServiceAreas', 'ContractorListing', 'NearbySettings', 'ProviderCredentialsPanel', 'BusinessPermissions', 'IntegrationsPanel', 'W2PaySettings', 'AdditionalFees'])
      expect([gone, settings.includes(gone)]).toEqual([gone, false]);
    expect(read('src/components/portal/FleetDrivers.tsx')).toContain('<W2PaySettings');
  });
  it('saves only the preference groups that changed', () => {
    const saved = { size: 'standard' as const, clock: '12' as const, contrast: false, page: '', radius: '100', email: false, sms: false };
    expect(changedPreferenceGroups(saved, saved)).toEqual([]);
    expect(changedPreferenceGroups(saved, { ...saved, clock: '24' })).toEqual(['portal']);
    expect(changedPreferenceGroups(saved, { ...saved, page: '/portal/trips', radius: '50', sms: true })).toEqual(['page', 'radius', 'notices']);
    expect([validRadius('1'), validRadius('200'), validRadius('0'), validRadius('201'), validRadius('12.5'), validRadius('')]).toEqual([true, true, false, false, false, false]);
  });
  it('lists only the existing endpoints and never a credential', () => {
    expect(PROVIDER_API_ENDPOINTS.map(e => `${e.method} ${e.path}`)).toEqual(['GET /api/public/provider/v1/schedule', 'GET /api/public/provider/v1/exports/trips']);
    expect(websiteSnippet('https://example.test', 'CODE')).toBe('<iframe src="https://example.test/embed/request-a-ride/CODE" width="100%" height="900" style="border:0;max-width:720px" title="Request a Ride"></iframe>');
  });
});

describe('membership and proposed fee copy', () => {
  it('prices', () => {
    expect([MEMBERSHIP_PRICING.baseCents, MEMBERSHIP_PRICING.yearlyCents, MEMBERSHIP_PRICING.networkCents, MEMBERSHIP_PRICING.networkYearlyCents]).toEqual([2500, 29999, 1000, 12000]);
    expect(MEMBERSHIP_PRICING.combinedYearlyCents).toBe(MEMBERSHIP_PRICING.yearlyCents + MEMBERSHIP_PRICING.networkYearlyCents);
    expect(MEMBERSHIP_PRICING.combinedYearlyCents).toBe(41999);
  });
  it('uses the approved proposed wording', () => {
    expect(PROPOSED_FEES.map(f => f.copy)).toEqual([
      'Direct bookings through My Florida NEMT would carry a 3% platform fee ($3 on a $100 trip).',
      'Trips sent or received through the Provider Referral Network would carry a 3% referral fee.',
    ]);
  });
  it('fee settings and checkout gates are untouched', () => {
    expect(read('src/lib/network-settlement-rules.ts')).toContain('NETWORK_FEE_BPS = 200');
  });
});

describe('website snippet repair', () => {
  it('an unknown or revoked code is refused on submit, never silently dropped', () => {
    const svc = read('src/lib/requests/request-service.server.ts');
    expect(svc).toContain("if (!tok || tok.revoked_at) return { ok: false, code: 'embed_code_inactive' };");
    expect(read('src/lib/embed-tokens.functions.ts')).not.toContain('providerId');
  });
  it('the embed page uses the shared form and hides Medical Delivery, which carries no code', () => {
    expect(read('src/routes/embed.request-a-ride.$token.tsx')).toMatch(/<RequestForm context="public" embed=/);
    expect(form).toContain("SERVICE_CHOICES.filter(c => !embed || c.kind === 'ride')");
  });
  it('public drop-off estimate returns driving time only', () => {
    const maps = read('src/lib/maps.functions.ts');
    const fn = maps.slice(maps.indexOf('export const estimatePublicTripDurations'));
    expect(fn).toContain('totalMiles: null'); expect(fn).not.toContain('requireSupabaseAuth');
  });
  it('fee copy makes no unconfirmed policy claim and the Fleet label reads W2', () => {
    expect(read('src/components/portal/SettingsBilling.tsx')).not.toMatch(/never both/i);
    expect(read('src/components/portal/FleetDrivers.tsx')).toContain('label: "Driver pay"');
  });
});
