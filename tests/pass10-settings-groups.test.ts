import { expect, it } from 'vitest';
import { settingsGroupFor } from '../src/components/portal/ProviderSettings';
it('every earlier bookmarked section lands on one of the four approved tabs', () => {
  const expected: Record<string, string> = { profile: 'profile', contact: 'profile', business: 'profile', documents: 'profile', verification: 'profile', credentials: 'profile', team: 'profile', integrations: 'profile', services: 'rates', areas: 'rates', pricing: 'rates', rates: 'rates', membership: 'billing', billing: 'billing', payouts: 'billing', accessibility: 'preferences', notifications: 'preferences', requests: 'preferences', security: 'preferences', account: 'preferences', preferences: 'preferences' };
  for (const [section, group] of Object.entries(expected)) expect([section, settingsGroupFor(section)]).toEqual([section, group]);
  expect(settingsGroupFor(undefined)).toBe('profile'); expect(settingsGroupFor('unknown')).toBe('profile');
});
