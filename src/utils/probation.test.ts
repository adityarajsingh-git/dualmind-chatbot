import { describe, expect, it } from 'vitest';
import { activeProbation, calculateProbation, validateProbationForm } from './probation';

const today = new Date(2026, 11, 30, 10, 0);
const f = (join: string, months = '6') => ({ join, months, done: [] });

describe('probation', () => {
  it('validates the joining date and months', () => {
    expect(validateProbationForm(f(''))).toHaveProperty('join');
    expect(validateProbationForm(f('2026-13-01'))).toHaveProperty('join');
    expect(validateProbationForm(f('2026-10-01', '0'))).toHaveProperty('months');
    expect(validateProbationForm(f('2026-10-01', '13'))).toHaveProperty('months');
    expect(validateProbationForm(f('2026-10-01', '2.5'))).toHaveProperty('months');
    expect(validateProbationForm(f('2026-10-01'))).toEqual({});
  });

  it('adds months and clamps to the month end', () => {
    expect(calculateProbation(f('2026-10-01'), today).confirmation).toBe('2027-04-01');
    expect(calculateProbation(f('2026-08-31'), today).confirmation).toBe('2027-02-28');
    expect(calculateProbation(f('2026-08-31', '12'), today).confirmation).toBe('2027-08-31');
  });

  it('reports phase, progress and days left', () => {
    const r = calculateProbation(f('2026-10-01'), today);
    expect(r.phase).toBe('running');
    expect(r.percent).toBe(Math.round((90 / r.totalDays) * 100));
    expect(r.daysLeft).toBe(92);
    expect(calculateProbation(f('2027-02-01'), today)).toMatchObject({ phase: 'upcoming', percent: 0 });
    expect(calculateProbation(f('2026-01-01', '3'), today)).toMatchObject({ phase: 'ended', percent: 100 });
  });

  it('lists milestones in order and drops ones that collide on a short probation', () => {
    const six = calculateProbation(f('2026-10-01'), today).milestones;
    expect(six.map((m) => m.id)).toEqual(['checkin', 'review', 'feedback', 'confirmation']);
    expect([...six.map((m) => m.date)].sort()).toEqual(six.map((m) => m.date));
    const one = calculateProbation(f('2026-10-01', '1'), today).milestones;
    expect(one.at(-1)?.id).toBe('confirmation');
    expect(new Set(one.map((m) => m.date)).size).toBe(one.length);
    expect(one.every((m) => m.date <= '2026-11-01')).toBe(true);
  });

  it('is active only while the probation has not ended', () => {
    expect(activeProbation(f('2026-10-01'), today)).not.toBeNull();
    expect(activeProbation(f('2026-01-01', '3'), today)).toBeNull();
    expect(activeProbation(f(''), today)).toBeNull();
  });
});
