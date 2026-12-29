import { describe, expect, it } from 'vitest';
import { buildOverview } from './overview';
import type { OverviewInput } from './overview';
import type { Application } from './applications';

const today = new Date(2026, 11, 30, 10, 0); // 30 Dec 2026, 10:00
const empty: OverviewInput = { applications: [], leaveRequests: [], claims: [], tickets: [], onboardingDone: [] };
const app = (over: Partial<Application>): Application => ({ ref: 'R1', jobId: 'j', jobTitle: 'Frontend Dev', name: 'A', email: 'a@b.co', phone: '', note: '', appliedAt: '2026-12-01', ...over });
const ids = (i: OverviewInput) => buildOverview(i, today).map((x) => x.id);

describe('buildOverview', () => {
  it('shows only the next holiday when the user has stored nothing', () => {
    expect(ids(empty)).toEqual(['holiday']);
  });

  it('picks the soonest future interview and ignores past ones', () => {
    const list = buildOverview({ ...empty, applications: [
      app({ ref: 'A', jobTitle: 'Past', interview: { start: '2026-12-01T10:00', minutes: 30, where: '' } }),
      app({ ref: 'B', jobTitle: 'Later', interview: { start: '2027-01-10T10:00', minutes: 30, where: '' } }),
      app({ ref: 'C', jobTitle: 'Soon', interview: { start: '2027-01-05T15:30', minutes: 45, where: 'Meet' } }),
    ] }, today);
    expect(list[0].title).toBe('Next interview: Soon');
    expect(list[0].detail).toContain('+1 more');
    expect(list[0].detail).toContain('Meet');
  });

  it('falls back to an application count when no slot is saved', () => {
    const list = buildOverview({ ...empty, applications: [app({})] }, today);
    expect(list[0]).toMatchObject({ id: 'applications', title: '1 application submitted' });
  });

  it('skips cancelled and finished leave', () => {
    const base = { id: '1', type: 'casual' as const, half: false, days: 2, reason: '', createdAt: '' };
    expect(ids({ ...empty, leaveRequests: [
      { ...base, from: '2027-01-04', to: '2027-01-05', status: 'cancelled' },
      { ...base, id: '2', from: '2026-12-01', to: '2026-12-02', status: 'requested' },
    ] })).not.toContain('leave');
    const list = buildOverview({ ...empty, leaveRequests: [{ ...base, from: '2027-01-04', to: '2027-01-05', status: 'requested' }] }, today);
    expect(list.find((x) => x.id === 'leave')?.detail).toContain('2 days');
  });

  it('totals only unpaid claims', () => {
    const c = (status: 'submitted' | 'paid' | 'rejected' | 'approved', amount: number) => ({ id: status + amount, category: 'Travel', amount, date: '2026-12-01', note: '', status, createdAt: '' });
    const row = buildOverview({ ...empty, claims: [c('submitted', 500), c('approved', 250), c('paid', 999), c('rejected', 1)] }, today).find((x) => x.id === 'claims');
    expect(row?.title).toBe('2 expense claims not paid yet');
    expect(row?.detail).toContain('750');
  });

  it('shows onboarding only while it is partly done', () => {
    expect(ids({ ...empty, onboardingDone: [] })).not.toContain('onboarding');
    expect(ids({ ...empty, onboardingDone: ['nope'] })).not.toContain('onboarding');
  });

  it('shows open handover tasks with overdue flags and hides a finished plan', () => {
    const task = (over: object) => ({ id: 'a', title: 'Docs', owner: 'Asha', due: '', done: false, ...over });
    const row = buildOverview({ ...empty, handover: [task({ due: '2026-12-20' }), task({ id: 'b', done: true })] }, today).find((x) => x.id === 'handover');
    expect(row).toMatchObject({ title: 'Handover: 1 of 2 tasks done', action: 'handover' });
    expect(row?.detail).toBe('1 overdue');
    expect(ids({ ...empty, handover: [task({ done: true })] })).not.toContain('handover');
  });
});
