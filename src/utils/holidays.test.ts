import { describe, expect, it } from 'vitest';
import { daysUntil, monthsWithHolidays, untilLabel, upcomingHolidays } from './holidays';
import { countWorkingDays } from './leaveRequests';

const today = new Date(2026, 11, 24); // Thu 24 Dec 2026

describe('holidays', () => {
  it('counts days until, today and past', () => {
    expect(daysUntil('2026-12-25', today)).toBe(1);
    expect(daysUntil('2026-12-24', today)).toBe(0);
    expect(daysUntil('2026-12-01', today)).toBe(-23);
  });
  it('lists only upcoming holidays in date order and filters by month', () => {
    const all = upcomingHolidays(null, today);
    expect(all[0].date).toBe('2026-12-25');
    expect(all.map((h) => h.date)).toEqual([...all.map((h) => h.date)].sort());
    expect(upcomingHolidays(1, today).map((h) => h.name)).toContain('Republic Day');
    expect(upcomingHolidays(6, today)).toEqual([]);
    expect(upcomingHolidays(null, new Date(2030, 0, 1))).toEqual([]);
  });
  it('offers only months that have holidays', () => {
    expect(monthsWithHolidays(today)).toContain(12);
    expect(monthsWithHolidays(today)).not.toContain(6);
  });
  it('labels the distance', () => {
    expect([untilLabel(0), untilLabel(1), untilLabel(9)]).toEqual(['Today', 'Tomorrow', 'in 9 days']);
  });
  it('leave day counts skip holidays', () => {
    expect(countWorkingDays('2026-12-24', '2026-12-28')).toBe(2); // Thu, (Fri 25 holiday), Mon
    expect(countWorkingDays('2026-12-25', '2026-12-25')).toBe(0);
  });
});
