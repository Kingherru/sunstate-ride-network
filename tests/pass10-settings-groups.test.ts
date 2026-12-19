import { expect, it } from 'vitest';
import { SETTINGS_GROUP, settingsGroupFor } from '../src/components/portal/ProviderSettings';
it('six existing sections sit behind four choices', () => {
  expect(SETTINGS_GROUP).toEqual({ business: 'business', pricing: 'business', credentials: 'documents', team: 'team', accessibility: 'preferences', account: 'preferences' });
});
it('every earlier bookmarked section still lands on its group', () => {
  const expected: Record<string, string> = { profile: 'business', contact: 'business', business: 'business', services: 'business', areas: 'business', pricing: 'business', documents: 'documents', verification: 'documents', credentials: 'documents', membership: 'team', billing: 'team', payouts: 'team', integrations: 'team', team: 'team', accessibility: 'preferences', notifications: 'preferences', requests: 'preferences', security: 'preferences', account: 'preferences', preferences: 'preferences' };
  for (const [section, group] of Object.entries(expected)) expect([section, settingsGroupFor(section)]).toEqual([section, group]);
  expect(settingsGroupFor(undefined)).toBe('business'); expect(settingsGroupFor('unknown')).toBe('business');
});
