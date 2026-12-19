import { describe, expect, it } from 'vitest';
import { calendarRange, navigateCalendar, periodKey, todayInZone } from '../src/lib/driver-portal';
import { monthCells } from '../src/components/driver/DriverPortalView';
describe('Pass 8 driver schedule periods', () => {
  it('Day, Week and Month ranges contain the same selected day; schedule weeks run Sunday–Saturday (Dec 20–26), earnings weeks keep Monday', () => {
    expect(calendarRange('2026-12-31', 'day')).toEqual({ from: '2026-12-31', to: '2026-12-31' });
    expect(calendarRange('2026-12-31', 'week')).toEqual({ from: '2026-12-27', to: '2027-01-02' });
    expect(calendarRange('2026-12-21', 'week')).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(calendarRange('2026-12-20', 'week')).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(calendarRange('2026-12-26', 'week')).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(periodKey('2026-12-20', 'weekly')).toBe('2026-12-14');
    expect(todayInZone(new Date('2026-12-20T03:30:00Z'))).toBe('2026-12-19');
    expect(todayInZone(new Date('2026-12-20T05:00:00Z'))).toBe('2026-12-20');
    expect(calendarRange('2026-12-31', 'month')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('previous and next move by the displayed period across month and year boundaries', () => {
    expect(navigateCalendar('2026-12-31', 'day', 1)).toBe('2027-01-01');
    expect(navigateCalendar('2026-12-31', 'week', 1)).toBe('2027-01-07');
    expect(navigateCalendar('2026-12-31', 'month', 1).slice(0, 7)).toBe('2027-01');
    expect(navigateCalendar('2027-01-15', 'month', -1).slice(0, 7)).toBe('2026-12');
  });
  it('month cells start on Sunday and hold every day of the month exactly once', () => {
    const cells = monthCells('2026-12-01', '2026-12-31');
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(cells.at(-1)).toBe('2026-12-31');
  });
});
