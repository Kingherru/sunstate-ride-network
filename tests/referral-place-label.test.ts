import { describe, expect, it } from 'vitest';
import { placeLabel } from '../src/lib/place-label';
describe('partner driver location label', () => {
  it('shows City, ST and Out of state only when both states are known and differ', () => {
    expect(placeLabel('Valdosta', 'ga', 'FL')).toMatchObject({ place: 'Valdosta, GA', out: true });
    expect(placeLabel('Orlando', 'FL', 'FL')).toMatchObject({ place: 'Orlando, FL', out: false });
  });
  it('never claims Out of state when either state is unknown', () => {
    expect(placeLabel('Valdosta', 'GA', null)).toMatchObject({ out: false, tip: 'Operating state not known' });
    expect(placeLabel(null, null, 'FL')).toMatchObject({ place: 'Location not on file', out: false });
  });
});
