import { describe, expect, it } from 'vitest';
import { calendarRange, navigateCalendar } from '../src/lib/driver-portal';
import { monthCells } from '../src/components/driver/DriverPortalView';
describe('Pass 8 driver schedule periods', () => {
  it('Day, Week and Month ranges contain the same selected day; weeks run Monday–Sunday', () => {
    expect(calendarRange('2026-12-31', 'day')).toEqual({ from: '2026-12-31', to: '2026-12-31' });
    expect(calendarRange('2026-12-31', 'week')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(calendarRange('2026-12-31', 'month')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('previous and next move by the displayed period across month and year boundaries', () => {
    expect(navigateCalendar('2026-12-31', 'day', 1)).toBe('2027-01-01');
    expect(navigateCalendar('2026-12-31', 'week', 1)).toBe('2027-01-07');
    expect(navigateCalendar('2026-12-31', 'month', 1).slice(0, 7)).toBe('2027-01');
    expect(navigateCalendar('2027-01-15', 'month', -1).slice(0, 7)).toBe('2026-12');
  });
  it('month cells start on Monday and hold every day of the month exactly once', () => {
    const cells = monthCells('2026-12-01', '2026-12-31');
    expect(cells.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(cells.at(-1)).toBe('2026-12-31');
  });
});
