import { describe, expect, it } from 'vitest';
import { connectionCategory } from '../src/lib/connections-view';

describe('connection categories', () => {
  it('uses perspective-neutral categories without changing account permissions', () => {
    expect(connectionCategory('provider')).toBe('Provider');
    expect(connectionCategory('general_facility')).toBe('Facility');
    expect(connectionCategory('hospital')).toBe('Hospital');
    expect(connectionCategory('private_pay')).toBe('Patient');
    expect(connectionCategory('broker')).toBe('Broker');
    expect(connectionCategory(null)).toBe('Business');
  });
});
