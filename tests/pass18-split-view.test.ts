import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boardPage, csvText, BOARD_PAGE_SIZE } from '../src/components/portal/SplitView';

const read = (p: string) => readFileSync(new URL(`../src/components/portal/${p}`, import.meta.url), 'utf8');
const css = read('SplitView.css'), view = read('SplitView.tsx');

describe('shared split view for Network, Connections, Fleet & Drivers and People', () => {
  it('uses a 38% list beside the detail and stacks them on phones', () => {
    expect(css).toContain('grid-template-columns: minmax(315px, 38%) minmax(0, 1fr)');
    expect(css).toMatch(/@media \(max-width: 760px\) \{\s*\.psv \{ display: flex; flex-direction: column; \}/);
  });
  it('draws related detail groups with the approved 2px dotted line', () => {
    expect(css).toContain('--psv-dot: #c3d6e5');
    for (const rule of ['.psv-group {', '.psv-offers > div {', '.psv-profile {']) expect(css.slice(css.indexOf(rule), css.indexOf('}', css.indexOf(rule)))).toContain('2px dotted var(--psv-dot)');
    expect(css).not.toContain('gradient');
  });
  it('selects the first available record and lets the selection follow the rows it is given', () => {
    expect(view).toContain('rows.find(r => rowKey(r) === picked) ?? rows[0]');
    expect(view).toContain("aria-current={key === currentKey ? 'true' : undefined}");
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) expect(view).toContain(`'${key}'`);
  });
  it('is the one list presentation on all four pages', () => {
    for (const file of ['NetworkBoard.tsx', 'ConnectionsPanel.tsx', 'FleetDrivers.tsx', 'PeopleTable.tsx']) { expect(read(file)).toContain('<SplitBoard<'); expect(read(file)).toContain('csv={{'); expect(read(file)).not.toContain('<RecordTable'); }
    expect(read('FleetDrivers.tsx')).not.toContain('className="fleet-table"');
      });
  it('never marks a referral read just because it is listed first', () => {
    expect(read('NetworkBoard.tsx')).toContain('markRead={touched === x.key}');
    expect(read('TripNetwork.tsx')).toContain('if(!markRead||preview.active');
  });
  it('pages five rows after search and filter, and keeps the page inside what is left', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ name: `Driver ${i + 1}`, type: i % 2 ? 'W9' : 'W2' }));
    const text = (r: { name: string }) => r.name, type = (r: { type: string }) => r.type;
    expect(BOARD_PAGE_SIZE).toBe(5);
    expect(boardPage(rows, { search: '', filter: '', page: 2 }, text, type)).toMatchObject({ page: 2, start: 10, shown: [rows[10], rows[11]] });
    expect(boardPage(rows, { search: '', filter: 'W2', page: 9 }, text, type)).toMatchObject({ page: 1, start: 5 });
    expect(boardPage(rows, { search: '  driver 12 ', filter: '', page: 3 }, text, type).all).toEqual([rows[11]]);
    expect(boardPage(rows, { search: 'nobody', filter: '', page: 0 }, text, type).shown).toEqual([]);
  });
  it('writes Excel-compatible CSV with quoting and formula protection', () => {
    const out = csvText([['Name', 'Notes'], ['Smith, "Sam"', '=HYPERLINK("x")'], ['+1 904', '@cmd'], [null, 12.5]]);
    expect(out.startsWith('\uFEFF')).toBe(true);
    expect(out.slice(1).split('\r\n')).toEqual(['"Name","Notes"', '"Smith, ""Sam""","\'=HYPERLINK(""x"")"', '"\'+1 904","\'@cmd"', '"","12.5"']);
  });
});
