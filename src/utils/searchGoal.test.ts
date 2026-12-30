// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Application } from './applications';
import { GOAL_KEY, goalProgress, loadGoal, parseGoal, saveGoal, weekStart } from './searchGoal';
import { toIso } from './leaveRequests';

const app = (appliedAt: string, ref = appliedAt): Application => ({ ref, jobId: 'j', jobTitle: 'T', name: 'A', email: 'a@b.co', phone: '', note: '', appliedAt });
// Wed 6 Jan 2027: this week starts Mon 4 Jan
const now = new Date(2027, 0, 6, 12);

describe('weekStart', () => {
  it('is the Monday of the week, also for a Sunday', () => {
    expect(toIso(weekStart(now))).toBe('2027-01-04');
    expect(toIso(weekStart(new Date(2027, 0, 10)))).toBe('2027-01-04');
    expect(toIso(weekStart(new Date(2027, 0, 4)))).toBe('2027-01-04');
  });
});

describe('parseGoal', () => {
  it('accepts whole numbers 1..50 only', () => {
    expect(parseGoal(' 5 ')).toBe(5);
    for (const bad of ['', '0', '51', '2.5', 'abc', '-1']) expect(parseGoal(bad)).toBeNull();
  });
});

describe('goalProgress', () => {
  it('counts this week and what remains', () => {
    const p = goalProgress([app('2027-01-04T09:00:00Z', 'a'), app('2027-01-05T09:00:00Z', 'b'), app('2026-12-30T09:00:00Z', 'c')], 3, now);
    expect(p).toMatchObject({ goal: 3, thisWeek: 2, remaining: 1, streak: 0 });
  });
  it('builds a streak from finished weeks, and this week joins once met', () => {
    const lastWeek = ['2026-12-28', '2026-12-29'].map((d) => app(`${d}T10:00:00`));
    const before = ['2026-12-21', '2026-12-22'].map((d) => app(`${d}T10:00:00`));
    expect(goalProgress([...lastWeek, ...before], 2, now).streak).toBe(2);
    const thisWeek = ['2027-01-04', '2027-01-05'].map((d) => app(`${d}T10:00:00`));
    expect(goalProgress([...lastWeek, ...before, ...thisWeek], 2, now).streak).toBe(3);
  });
  it('a missed finished week breaks the streak; bad dates are ignored', () => {
    const lastWeek = [app('2026-12-28T10:00:00', 'x')];
    expect(goalProgress([...lastWeek, app('nonsense', 'y')], 2, now)).toMatchObject({ thisWeek: 0, streak: 0 });
  });
});

describe('goal storage', () => {
  beforeEach(() => localStorage.clear());
  it('round-trips and ignores junk', () => {
    expect(loadGoal()).toBeNull();
    saveGoal(4);
    expect(loadGoal()).toBe(4);
    localStorage.setItem(GOAL_KEY, 'junk');
    expect(loadGoal()).toBeNull();
    saveGoal(null);
    expect(localStorage.getItem(GOAL_KEY)).toBeNull();
  });
});
