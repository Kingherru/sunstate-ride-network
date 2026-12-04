import { expect, it } from 'vitest';
import { readDriverPages } from '../src/lib/driver-read';
it('earnings reads beyond the default thousand-row page without losing payouts', async () => {
  const recorded = Array.from({ length: 1251 }, (_, id) => ({ id, payout_cents: 3000 }));
  const calls: number[][] = [];
  const rows = await readDriverPages(async (from, to) => { calls.push([from, to]); return recorded.slice(from, to + 1); });
  expect(calls).toEqual([[0,499],[500,999],[1000,1499]]);
  expect(rows).toHaveLength(1251);
  expect(rows.reduce((sum, r) => sum + r.payout_cents, 0)).toBe(3753000);
});
it('empty history ends after one read', async () => {
  let calls = 0;
  expect(await readDriverPages(async () => { calls++; return []; })).toEqual([]);
  expect(calls).toBe(1);
});