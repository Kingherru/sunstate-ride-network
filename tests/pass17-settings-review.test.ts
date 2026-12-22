import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { annualVehicleComparison, PROPOSED_FEES } from '../src/components/portal/SettingsBilling';
import { PROVIDER_API_ENDPOINTS } from '../src/components/portal/SettingsApi';
import { MEMBERSHIP_PRICING } from '../src/lib/membership-pricing';

const api = readFileSync('src/components/portal/SettingsApi.tsx', 'utf8');
const billing = readFileSync('src/components/portal/SettingsBilling.tsx', 'utf8');
const css = readFileSync('src/components/portal/SettingsReview.css', 'utf8');

describe('approved Portal Review settings tabs', () => {
  it('calculates the $50 per vehicle monthly comparison for positive whole counts only', () => {
    expect(annualVehicleComparison('1')).toBe(600);
    expect(annualVehicleComparison('3')).toBe(1800);
    expect(annualVehicleComparison('12')).toBe(7200);
    for (const value of ['', '0', '-1', '1.5', '1e2', 'abc']) expect(annualVehicleComparison(value)).toBeNull();
  });

  it('keeps approved prices and proposed fee copy without changing fee configuration', () => {
    expect([MEMBERSHIP_PRICING.baseCents, MEMBERSHIP_PRICING.yearlyCents, MEMBERSHIP_PRICING.networkCents, MEMBERSHIP_PRICING.networkYearlyCents, MEMBERSHIP_PRICING.combinedYearlyCents]).toEqual([2500, 29999, 1000, 12000, 41999]);
    expect(PROPOSED_FEES.map(fee => fee.copy)).toEqual([
      'Direct bookings through My Florida NEMT would carry a 3% platform fee ($3 on a $100 trip).',
      'Trips sent or received through the Provider Referral Network would carry a 3% referral fee.',
    ]);
    expect(billing).not.toMatch(/discount|savings|save 10/i);
    expect(readFileSync('src/lib/network-settlement-rules.ts', 'utf8')).toContain('NETWORK_FEE_BPS = 200');
  });

  it('offers both real endpoints with empty-result examples and no credentials', () => {
    expect(PROVIDER_API_ENDPOINTS.map(endpoint => `${endpoint.method} ${endpoint.path}`)).toEqual([
      'GET /api/public/provider/v1/schedule',
      'GET /api/public/provider/v1/exports/trips',
    ]);
    expect(JSON.parse(PROVIDER_API_ENDPOINTS[0]!.example)).toMatchObject({ version: '2026-11-v1', total: 0, items: [] });
    expect(PROVIDER_API_ENDPOINTS[1]!.example).toContain('trip_reference,date,pickup_time');
    expect(api).not.toMatch(/mfn_live_[0-9a-f]|4821|YOUR-CODE/);
    expect(api).toContain('Empty-result example · No request sent');
  });

  it('copies and previews only an existing active provider website code', () => {
    expect(api).toContain('tokens.filter(token => !token.revoked_at)');
    expect(api).toContain("const token = current?.token ?? '';");
    expect(api).toContain('{previewPath && <iframe');
    expect(api).toContain("queryKey: ['embed-tokens']");
    expect(api).toContain('createEmbedToken');
    expect(api).toContain('revokeEmbedToken');
    expect(api).not.toContain('EmbedCodePanel');
  });

  it('scopes the review treatment to these settings cards only', () => {
    expect(css).toContain('.theme-portal .settings-review-card');
    expect(css).not.toContain('\nbody');
    expect(css).not.toContain('\n*');
    expect(api).toContain("import './SettingsReview.css'");
    expect(billing).toContain("import './SettingsReview.css'");
  });
});
