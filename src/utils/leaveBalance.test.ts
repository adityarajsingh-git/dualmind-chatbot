import { describe, it, expect, vi } from 'vitest';
import { calculateLeave, emptyLeaveForm, parseDays, validateLeaveForm } from './leaveBalance';

describe('leaveBalance', () => {
  it('parses days: blank is 0, half days ok, junk rejected', () => {
    expect(parseDays('')).toBe(0);
    expect(parseDays(' 2.5 ')).toBe(2.5);
    for (const bad of ['-1', 'abc', '1.3', '400', '1e2']) expect(parseDays(bad)).toBeNull();
  });

  it('flags invalid fields by key', () => {
    const f = emptyLeaveForm();
    f.sick.taken = 'x';
    expect(Object.keys(validateLeaveForm(f))).toEqual(['sick.taken']);
    expect(validateLeaveForm(emptyLeaveForm())).toEqual({});
  });

  it('computes remaining, LWP and year-end carry-forward', () => {
    const f = emptyLeaveForm();
    f.earned = { allotted: '40', taken: '2', planned: '1' };
    f.casual = { allotted: '6', taken: '4', planned: '5' };
    const [earned, casual] = calculateLeave(f);
    expect(earned).toMatchObject({ remaining: 38, afterPlan: 37, lwp: 0, carryForward: 30, lapses: 7 });
    expect(casual).toMatchObject({ remaining: 2, afterPlan: 0, lwp: 3, carryForward: 0, lapses: 0 });
  });

  it('treats an overdrawn balance as all-planned-days LWP and skips blank types', () => {
    const f = emptyLeaveForm();
    f.sick = { allotted: '5', taken: '7', planned: '1' };
    const r = calculateLeave(f);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ remaining: -2, lwp: 1, afterPlan: 0 });
  });
});

import { loadLeaveForm, saveLeaveForm, LEAVE_FORM_KEY } from './leaveBalance';
describe('leave form memory', () => {
  it('round-trips, forgets a blank form and ignores corrupt data', () => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } });
    const f = emptyLeaveForm(); f.earned.allotted = '12';
    saveLeaveForm(f);
    expect(loadLeaveForm().earned.allotted).toBe('12');
    saveLeaveForm(emptyLeaveForm());
    expect(store[LEAVE_FORM_KEY]).toBeUndefined();
    store[LEAVE_FORM_KEY] = '{"v":1,"data":{"earned":5}}';
    expect(loadLeaveForm()).toEqual(emptyLeaveForm());
    expect(store[LEAVE_FORM_KEY]).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
