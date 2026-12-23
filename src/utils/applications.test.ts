import { describe, it, expect } from 'vitest';
import { validateApplication, hasApplied, createApplication, withdrawApplication, prefillFromResume } from './applications';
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
