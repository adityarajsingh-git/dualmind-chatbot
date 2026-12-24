// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { addLeaveRequest, balanceAfter, cancelLeaveRequest, countWorkingDays, loadLeaveRequests, saveLeaveRequests, validateLeaveRequest } from './leaveRequests';
import type { LeaveDraft } from './leaveRequests';
import { emptyLeaveForm } from './leaveBalance';

const today = new Date(2026, 11, 24); // Thu 24 Dec 2026
const draft = (o: Partial<LeaveDraft> = {}): LeaveDraft => ({ type: 'casual', from: '2026-12-28', to: '2026-12-30', half: false, reason: '', ...o });

describe('leave requests', () => {
  it('counts Monday to Friday only', () => {
    expect(countWorkingDays('2026-12-23', '2026-12-28')).toBe(3); // Wed, Thu, Mon (Fri 25 is a holiday)
    expect(countWorkingDays('2026-12-26', '2026-12-27')).toBe(0);
    expect(countWorkingDays('2026-12-30', '2026-12-28')).toBe(0);
  });
  it('validates dates, past starts, weekends and half days', () => {
    expect(validateLeaveRequest(draft(), [], today)).toEqual({});
    expect(validateLeaveRequest(draft({ from: '', to: '' }), [], today)).toMatchObject({ from: expect.any(String), to: expect.any(String) });
    expect(validateLeaveRequest(draft({ from: '2026-12-30', to: '2026-12-28' }), [], today).to).toMatch(/before/);
    expect(validateLeaveRequest(draft({ from: '2026-12-20', to: '2026-12-21' }), [], today).from).toMatch(/sick/);
    expect(validateLeaveRequest(draft({ type: 'sick', from: '2026-12-22', to: '2026-12-22' }), [], today)).toEqual({});
    expect(validateLeaveRequest(draft({ from: '2026-12-26', to: '2026-12-27' }), [], today).to).toMatch(/weekend/);
    expect(validateLeaveRequest(draft({ half: true }), [], today).half).toBeDefined();
    expect(validateLeaveRequest(draft({ from: '2026-02-30' }), [], today).from).toBeDefined();
  });
  it('rejects overlaps with open requests but not cancelled ones', () => {
    const list = addLeaveRequest([], draft(), today);
    expect(validateLeaveRequest(draft({ from: '2026-12-30', to: '2027-01-02' }), list, today).overlap).toBeDefined();
    expect(validateLeaveRequest(draft({ from: '2026-12-30', to: '2027-01-02' }), cancelLeaveRequest(list, list[0].id), today)).toEqual({});
  });
  it('stores half days as 0.5 and computes the balance with open requests', () => {
    const list = addLeaveRequest([], draft({ from: '2026-12-28', to: '2026-12-28', half: true }), today);
    expect(list[0].days).toBe(0.5);
    const form = emptyLeaveForm();
    expect(balanceAfter('casual', form, list, 1)).toBeNull();
    form.casual = { allotted: '2', taken: '1', planned: '' };
    expect(balanceAfter('casual', form, list, 1)).toEqual({ remaining: -0.5, lwp: 0.5 });
  });
  it('round-trips through storage and drops junk entries', () => {
    localStorage.clear();
    const list = addLeaveRequest([], draft(), today);
    saveLeaveRequests(list);
    expect(loadLeaveRequests()).toEqual(list);
    localStorage.setItem('dualmind.leaveRequests', JSON.stringify({ v: 1, data: [{ id: 'x' }, ...list] }));
    expect(loadLeaveRequests()).toHaveLength(1);
    localStorage.setItem('dualmind.leaveRequests', '{nope');
    expect(loadLeaveRequests()).toEqual([]);
  });
});
