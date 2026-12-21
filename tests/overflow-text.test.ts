import { test, expect } from 'bun:test';
import { CELL_SELECTOR, COMPACT_TEXT_SELECTOR, cellTooltipPosition, isTextClipped, isMultilineText } from '../src/components/portal/overflow-text-rules';
test('only actually clipped visible text receives overflow disclosure', () => {
  expect(isTextClipped(201,100)).toBe(true);
  expect(isTextClipped(100,100)).toBe(false);
  expect(isTextClipped(100,0)).toBe(false);
});
test('ordinary content and labels are not global compact targets', () => {
  const targets = COMPACT_TEXT_SELECTOR.split(',');
  // Headings and labels outside data cells stay untouched; table cells are single-line targets through the cell selector only.
  for (const target of ['h1','h2','h3','h4','dd','dt','.ds-label','.ds-subheading','summary']) expect(targets.includes(target)).toBe(false);
  expect(COMPACT_TEXT_SELECTOR.startsWith(CELL_SELECTOR + ',')).toBe(true);
  expect(CELL_SELECTOR).toContain(':not(:has(table,');
  expect(targets.includes('[data-overflow-text]')).toBe(true);
});
test('address, instructions, notes and explanations stay multiline', () => {
  for (const label of ['Pickup address','Special instructions','Medical Delivery handling','Smart Notes','Verification explanation','Safety warning']) expect(isMultilineText(label)).toBe(true);
  for (const label of ['MFN ID','Assigned driver','Service type','Pickup time']) expect(isMultilineText(label)).toBe(false);
});test('a clipped cell tooltip opens above when there is room, otherwise below, and stays on screen', () => {
  expect(cellTooltipPosition(400, 430, 800)).toEqual({ above: true, y: 394, maxHeight: 386 });
  expect(cellTooltipPosition(20, 50, 800)).toEqual({ above: false, y: 56, maxHeight: 736 });
});
