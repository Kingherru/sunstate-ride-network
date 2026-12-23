import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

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
    for (const file of ['NetworkLists.tsx', 'MarketplaceTrips.tsx', 'MarketplaceListing.tsx', 'ConnectionsPanel.tsx', 'FleetDrivers.tsx', 'PeopleTable.tsx']) expect(read(file)).toContain('<SplitView<');
    expect(read('FleetDrivers.tsx')).not.toContain('className="fleet-table"');
    expect(read('PeopleTable.tsx')).not.toContain('<RecordTable');
  });
  it('never marks a referral read just because it is listed first', () => {
    expect(read('NetworkLists.tsx')).toContain('markRead={touched === r.key}');
    expect(read('TripNetwork.tsx')).toContain('if(!markRead||preview.active');
  });
});
