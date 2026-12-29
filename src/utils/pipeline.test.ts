import { describe, expect, it } from 'vitest';
import { buildPipeline, draftToText, followUpDraft, idleDays } from './pipeline';
import type { Application } from './applications';

const now = new Date(2026, 11, 30, 10, 0);
const app = (over: Partial<Application>): Application => ({ ref: 'R1', jobId: 'j', jobTitle: 'Frontend Dev', name: 'Asha Rao', email: 'a@b.co', phone: '', note: '', appliedAt: '2026-12-30T08:00:00', ...over });

describe('buildPipeline', () => {
  it('returns three columns, empty for an empty list', () => {
    const cols = buildPipeline([], now);
    expect(cols.map(c => c.label)).toEqual(['Submitted', 'Under review', 'Interview']);
    expect(cols.every(c => c.items.length === 0)).toBe(true);
  });

  it('groups by effective stage and orders by idle days', () => {
    const cols = buildPipeline([
      app({ ref: 'new' }),
      app({ ref: 'old', appliedAt: '2026-12-01T10:00:00' }),
      app({ ref: 'older', appliedAt: '2026-11-01T10:00:00' }),
      app({ ref: 'demo', demoStage: 1 }),
    ], now);
    expect(cols[0].items.map(i => i.app.ref)).toEqual(['new']);
    expect(cols[1].items.map(i => i.app.ref)).toEqual(['demo']);
    expect(cols[2].items.map(i => i.app.ref)).toEqual(['older', 'old']);
  });

  it('flags stale applications but not ones with an upcoming interview', () => {
    const cols = buildPipeline([
      app({ ref: 'stale', appliedAt: '2026-12-01T10:00:00' }),
      app({ ref: 'booked', appliedAt: '2026-12-01T10:00:00', interview: { start: '2027-01-05T10:00', minutes: 30, where: '' } }),
      app({ ref: 'fresh' }),
    ], now);
    const flat = cols.flatMap(c => c.items);
    expect(flat.find(i => i.app.ref === 'stale')?.stale).toBe(true);
    expect(flat.find(i => i.app.ref === 'booked')?.stale).toBe(false);
    expect(flat.find(i => i.app.ref === 'fresh')?.stale).toBe(false);
  });

  it('counts idle days from the latest demo advance', () => {
    const a = app({ appliedAt: '2026-12-01T10:00:00', history: [{ stage: 1, at: '2026-12-28T10:00:00' }] });
    expect(idleDays(a, now)).toBe(2);
  });

  it('treats an unreadable date as zero idle days', () => {
    expect(idleDays(app({ appliedAt: 'nope' }), now)).toBe(0);
  });
});

describe('followUpDraft', () => {
  it('writes a status nudge with role, wait and reference', () => {
    const d = followUpDraft('status', app({ appliedAt: '2026-12-20T10:00:00' }), now);
    expect(d.subject).toContain('Frontend Dev');
    expect(d.body).toContain('about 10 days ago');
    expect(d.body).toContain('Application reference: R1');
    expect(d.body).toContain('Asha Rao');
  });

  it('handles a same-day application and an optional phone', () => {
    expect(followUpDraft('status', app({ appliedAt: '2026-12-30T08:00:00' }), now).body).toContain('recently');
    expect(followUpDraft('thanks', app({ phone: '+91 99999 11111' }), now).body).toContain('+91 99999 11111');
  });

  it('has a thank-you and a withdraw variant, and a copyable text form', () => {
    expect(followUpDraft('thanks', app({}), now).subject).toMatch(/Thank you/);
    expect(followUpDraft('withdraw', app({}), now).body).toMatch(/withdraw/);
    expect(draftToText({ subject: 'S', body: 'B' })).toBe('Subject: S\n\nB');
  });
});
