import { describe, expect, it } from 'vitest';
import { connectedWorkspaceIds, matchRecipients, normalizePhone } from '../src/lib/messaging-recipients';
const me = 'me';
const edges = [{ workspace_a: me, workspace_b: 'active', active: true }, { workspace_a: 'inactive', workspace_b: me, active: false }, { workspace_a: 'x', workspace_b: 'y', active: true }];
const c = [{ workspaceId: 'active', businessName: 'Sunrise Rides LLC', personNames: ['Dana Cole'], emails: ['dana@sunrise.test'], phones: ['(407) 555-0101'], mfnId: 'MFN-A-1' }];
describe('New Message recipients', () => {
  it('only active connections of the sender are candidates', () => { expect(connectedWorkspaceIds(edges, me)).toEqual(['active']); });
  it('matches business name, person name, exact email and normalized phone', () => {
    for (const q of ['sunrise', 'dana co', 'DANA@sunrise.test', '+1 407-555-0101']) expect(matchRecipients(c, q)).toHaveLength(1);
  });
  it('no partial email/phone enumeration and clear no-match', () => {
    for (const q of ['@sunrise', '407', 'nobody', 'a']) expect(matchRecipients(c, q)).toHaveLength(0);
    expect(normalizePhone('1-407-555-0101')).toBe('4075550101');
  });
});
