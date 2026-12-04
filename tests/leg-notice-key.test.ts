import { describe, it, expect } from 'vitest';
import { scheduleNoticeKey } from '../src/lib/schedule-notice-rules';
describe('leg-scoped notice keys', () => {
  it('differs per leg and channel, stable on retry', () => {
    const base = { id: 'e1', driverId: 'd1', date: '2026-12-05', kind: 'assignment_changed' as const };
    const ret = scheduleNoticeKey({ ...base, leg: 'return' }, 'email');
    expect(ret).toBe(scheduleNoticeKey({ ...base, leg: 'return' }, 'email'));
    expect(ret).not.toBe(scheduleNoticeKey({ ...base, leg: 'stop-1' }, 'email'));
    expect(scheduleNoticeKey(base, 'sms')).toContain('-trip-');
  });
});
