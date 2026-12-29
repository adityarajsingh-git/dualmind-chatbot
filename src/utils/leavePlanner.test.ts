import { describe, expect, it } from 'vitest';
import { suggestBreaks, valueOf } from './leavePlanner';

const H = (date: string, name = 'H') => ({ date, name });
const today = new Date(2027, 0, 4); // Mon 4 Jan 2027

describe('suggestBreaks', () => {
  it('needs no leave when a holiday already makes a long weekend', () => {
    // Mon 11 Jan 2027 holiday: Sat-Mon
    const r = suggestBreaks(3, [], today, [H('2027-01-11')]);
    const b = r.find((x) => x.leaveDays === 0);
    expect(b).toMatchObject({ start: '2027-01-09', end: '2027-01-11', totalDays: 3 });
    expect(valueOf(b!)).toBeNull();
  });

  it('bridges a Thursday holiday with Friday', () => {
    // Thu 14 Jan 2027 holiday
    const r = suggestBreaks(3, [], today, [H('2027-01-14', 'Fest')]);
    const bridge = r.find((x) => x.leaveDays === 1)!;
    expect(bridge).toMatchObject({ start: '2027-01-14', end: '2027-01-17', totalDays: 4, leaveDates: ['2027-01-15'], holidays: ['Fest'] });
    expect(valueOf(bridge)).toBe(4);
  });

  it('respects the leave limit and drops stretches covered by a better one', () => {
    const r = suggestBreaks(1, [], today, [H('2027-01-14')]);
    expect(r.every((x) => x.leaveDays <= 1)).toBe(true);
    expect(r).toHaveLength(1);
  });

  it('ignores past holidays and flags overlap with an open request', () => {
    const req = { id: 'r', type: 'casual', from: '2027-01-15', to: '2027-01-15', half: false, reason: '', status: 'requested', createdAt: '' } as never;
    const r = suggestBreaks(3, [req], today, [H('2026-12-25'), H('2027-01-14')]);
    expect(r.some((x) => x.holidays.includes('H') && x.start < '2027-01-04')).toBe(false);
    expect(r.find((x) => x.leaveDays === 1)!.overlapsRequest).toBe(true);
  });

  it('returns nothing without upcoming holidays', () => {
    expect(suggestBreaks(3, [], today, [H('2020-01-01')])).toEqual([]);
  });
});
