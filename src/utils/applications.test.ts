import { describe, it, expect } from 'vitest';
import { validateApplication, applicationStage, effectiveStage, advanceDemoStage, hasApplied, createApplication, withdrawApplication, prefillFromResume } from './applications';
import { jobRoles } from '../data/mockData';

const ok = { name: 'Asha Rao', email: 'asha@example.com', phone: '', note: '' };

describe('applications', () => {
  it('accepts a minimal valid form', () => {
    expect(validateApplication(ok)).toEqual({});
  });
  it('flags bad name, email, phone and long note', () => {
    const e = validateApplication({ name: 'A', email: 'nope', phone: 'abc', note: 'x'.repeat(501) });
    expect(Object.keys(e).sort()).toEqual(['email', 'name', 'note', 'phone']);
  });
  it('accepts a formatted phone number', () => {
    expect(validateApplication({ ...ok, phone: '+91 98765-43210' })).toEqual({});
  });
  it('creates, de-duplicates (case-insensitive) and withdraws', () => {
    const a = createApplication(jobRoles[0], { ...ok, name: '  Asha Rao ' });
    expect(a.name).toBe('Asha Rao');
    expect(a.ref).toMatch(/^APP-[A-Z0-9]+$/);
    expect(hasApplied([a], jobRoles[0].id, 'ASHA@example.com ')).toBe(true);
    expect(hasApplied([a], jobRoles[1].id, ok.email)).toBe(false);
    expect(withdrawApplication([a], a.ref)).toEqual([]);
  });
  it('prefills name, email and phone from a resume, leaving missing ones empty', () => {
    expect(prefillFromResume({ name: ' Asha Rao ', email: 'a@x.io' })).toEqual({ name: 'Asha Rao', email: 'a@x.io', phone: '' });
  });
});

describe('applicationStage', () => {
  const t0 = '2026-12-01T00:00:00.000Z';
  const at = (h: number) => new Date(new Date(t0).getTime() + h * 3600_000);
  it('moves Submitted -> Under review -> Interview with age', () => {
    expect(applicationStage(t0, at(2))).toBe(0);
    expect(applicationStage(t0, at(30))).toBe(1);
    expect(applicationStage(t0, at(24 * 4))).toBe(2);
  });
  it('treats a bad date as Submitted', () => expect(applicationStage('nope')).toBe(0));
});

describe('demo stage override', () => {
  const now = new Date('2026-01-10T00:00:00Z');
  const app = createApplication(jobRoles[0], ok, now);
  it('advances one stage at a time, caps at the last, and resets to the date-based stage', () => {
    let list = [app];
    expect(effectiveStage(list[0], now)).toBe(0);
    list = advanceDemoStage(list, app.ref, false, now);
    expect(effectiveStage(list[0], now)).toBe(1);
    list = advanceDemoStage(advanceDemoStage(list, app.ref, false, now), app.ref, false, now);
    expect(effectiveStage(list[0], now)).toBe(2);
    list = advanceDemoStage(list, app.ref, true, now);
    expect(list[0].demoStage).toBeUndefined();
    expect(effectiveStage(list[0], now)).toBe(0);
  });
  it('ignores a corrupt stored override', () => {
    expect(effectiveStage({ ...app, demoStage: 9 }, now)).toBe(0);
  });
});
