import { describe, expect, it } from 'vitest';
import type { Application } from './applications';
import { MIN_NOTES, readiness, upcomingInterviews } from './readiness';
import { countQuestions, prepQuestions } from './interviewPrep';
import { jobRoles } from '../data/mockData';
import type { Referee } from './referees';

const job = jobRoles[0];
const app = (extra: Partial<Application> = {}): Application => ({ ref: 'APP-1', jobId: job.id, jobTitle: job.title, name: 'A', email: 'a@b.co', phone: '', note: '', appliedAt: '2026-12-01T00:00:00Z', ...extra });
const ref = (extra: Partial<Referee> = {}): Referee => ({ id: 'r', name: 'M', relationship: '', contact: '', status: 'agreed', applicationRef: '', note: '', ...extra });
const none = { prepared: {}, notes: {}, referees: [] };

describe('readiness', () => {
  it('starts at 0 and points at practice questions first', () => {
    const r = readiness(app(), job, none);
    expect(r.percent).toBe(0);
    expect(r.nextStep?.id).toBe('prep');
  });
  it('is 100 when every check passes, with no next step', () => {
    const qs = prepQuestions(job).flatMap((s) => s.questions.map((q) => q.id));
    const notes = Object.fromEntries(qs.slice(0, MIN_NOTES).map((q) => [q, 'my answer']));
    const r = readiness(app(), job, { prepared: { [job.id]: qs.slice(0, Math.ceil(countQuestions(prepQuestions(job)) / 2)) }, notes: { [job.id]: notes }, referees: [ref()] });
    expect(r.percent).toBe(100);
    expect(r.nextStep).toBeNull();
  });
  it('counts only an agreed referee that fits this application', () => {
    expect(readiness(app(), job, { ...none, referees: [ref({ status: 'asked' })] }).checks[2].done).toBe(false);
    expect(readiness(app(), job, { ...none, referees: [ref({ applicationRef: 'APP-9' })] }).checks[2].done).toBe(false);
    expect(readiness(app(), job, { ...none, referees: [ref({ applicationRef: 'APP-1' })] }).checks[2].done).toBe(true);
  });
  it('does not crash when the role left the catalog', () => {
    expect(readiness(app(), undefined, none).checks[0].done).toBe(false);
  });
});

describe('upcomingInterviews', () => {
  const now = new Date(2027, 0, 5, 10);
  it('keeps future slots only, soonest first', () => {
    const slot = (start: string) => ({ start, minutes: 30, where: '' });
    const list = upcomingInterviews([
      app({ ref: 'a', interview: slot('2027-01-09T10:00') }),
      app({ ref: 'b', interview: slot('2027-01-01T10:00') }),
      app({ ref: 'c', interview: slot('2027-01-06T10:00') }),
      app({ ref: 'd' }),
      app({ ref: 'e', interview: slot('garbage') }),
    ], now);
    expect(list.map((x) => x.app.ref)).toEqual(['c', 'a']);
  });
});
