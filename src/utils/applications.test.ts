import { describe, it, expect } from 'vitest';
import { validateApplication, applicationStage, effectiveStage, advanceDemoStage, hasApplied, createApplication, withdrawApplication, prefillFromResume, setPrivateNote, statusHistory, validateInterviewSlot, setInterviewSlot, interviewIcs } from './applications';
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

describe('application history and private note', () => {
  const app = createApplication(jobRoles[0], ok, new Date('2026-01-01T00:00:00Z'));
  it('logs each demo advance, and reset clears the log', () => {
    const a1 = advanceDemoStage([app], app.ref, false, new Date('2026-01-01T01:00:00Z'));
    const a2 = advanceDemoStage(a1, app.ref, false, new Date('2026-01-01T02:00:00Z'));
    expect(statusHistory(a2[0]).map(h => h.label)).toEqual(['Submitted', 'Under review', 'Interview']);
    expect(statusHistory(a2[0]).map(h => h.demo)).toEqual([false, true, true]);
    const r = advanceDemoStage(a2, app.ref, true);
    expect(statusHistory(r[0])).toHaveLength(1);
  });
  it('sets, caps and clears the private note', () => {
    const n = setPrivateNote([app], app.ref, '  call Monday ');
    expect(n[0].privateNote).toBe('call Monday');
    expect(setPrivateNote(n, app.ref, 'x'.repeat(900))[0].privateNote).toHaveLength(500);
    expect('privateNote' in setPrivateNote(n, app.ref, '   ')[0]).toBe(false);
  });
});

describe('interview slot', () => {
  const now = new Date(2026, 11, 28, 10, 0)
  const slot = { start: '2026-12-30T14:30', minutes: 45, where: 'Zoom, room 2' }
  const app = { ref: 'APP-1', jobId: '1', jobTitle: 'Dev; Lead', name: 'J', email: 'j@x.io', phone: '', note: '', appliedAt: now.toISOString() }

  it('validates date, future time, duration and place length', () => {
    expect(validateInterviewSlot(slot, now)).toBeNull()
    expect(validateInterviewSlot({ ...slot, start: '' }, now)).toMatch(/date and time/)
    expect(validateInterviewSlot({ ...slot, start: '2026-02-31T10:00' }, now)).toMatch(/valid/)
    expect(validateInterviewSlot({ ...slot, start: '2026-12-28T09:00' }, now)).toMatch(/future/)
    expect(validateInterviewSlot({ ...slot, minutes: 7 }, now)).toMatch(/duration/)
    expect(validateInterviewSlot({ ...slot, where: 'x'.repeat(121) }, now)).toMatch(/under/)
  })
  it('sets and clears the slot on one application only', () => {
    const other = { ...app, ref: 'APP-2' }
    const set = setInterviewSlot([app, other], 'APP-1', { ...slot, where: '  Zoom ' })
    expect(set[0].interview?.where).toBe('Zoom')
    expect(set[1].interview).toBeUndefined()
    expect(setInterviewSlot(set, 'APP-1', null)[0].interview).toBeUndefined()
  })
  it('builds an escaped floating-time .ics with CRLF lines', () => {
    expect(interviewIcs(app, now)).toBeNull()
    const ics = interviewIcs({ ...app, interview: slot }, now)!
    expect(ics).toContain('DTSTART:20261230T143000\r\n')
    expect(ics).toContain('DTEND:20261230T151500\r\n')
    expect(ics).toContain('SUMMARY:Interview: Dev\\; Lead\r\n')
    expect(ics).toContain('LOCATION:Zoom\\, room 2\r\n')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.split('\r\n').every(l => l.length <= 75)).toBe(true)
  })
})
