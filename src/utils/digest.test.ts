// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { DIGEST_KEY, digestDue, digestText, takeDigest } from './digest';
import type { OverviewItem } from './overview';

const row = (id: string, title: string): OverviewItem => ({ id, icon: '•', title, detail: 'd', action: 'leave', cta: 'Open' });

describe('digestText', () => {
  it('is null with no personal rows', () => {
    expect(digestText([])).toBeNull();
    expect(digestText([row('holiday', 'Next holiday'), row('tickets', '2 tickets')])).toBeNull();
  });
  it('lists rows and caps at four with a count of the rest', () => {
    const t = digestText(['a', 'b', 'c', 'd', 'e', 'f'].map((x) => row(x, `Row ${x}`)))!;
    expect(t.match(/^• /gm)).toHaveLength(4);
    expect(t).toContain('and 2 more');
    expect(t).not.toContain('Row e');
  });
  it('skips the holiday row', () => {
    expect(digestText([row('holiday', 'Holi'), row('claims', 'Claims open')])).not.toContain('Holi');
  });
});

describe('digestDue / takeDigest', () => {
  beforeEach(() => localStorage.clear());
  const day = new Date(2027, 0, 5);
  it('is due unless shown today', () => {
    expect(digestDue(null, day)).toBe(true);
    expect(digestDue('2027-01-05', day)).toBe(false);
    expect(digestDue('2027-01-04', day)).toBe(true);
  });
  it('returns nothing and stores nothing when there is nothing to say', () => {
    expect(takeDigest([], [], day)).toBeNull();
    expect(localStorage.getItem(DIGEST_KEY)).toBeNull();
  });
  it('shows once per day', () => {
    localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [{ id: 'CL-1', category: 'Travel', amount: 500, date: '2027-01-01', note: '', status: 'submitted', createdAt: '' }] }));
    const first = takeDigest([], [], day);
    expect(first).toContain('expense claim');
    expect(takeDigest([], [], day)).toBeNull();
    expect(localStorage.getItem(DIGEST_KEY)).toBe('2027-01-05');
  });
});

import { digestEnabled, digestOnDemand, isTodayQuery, setDigestEnabled } from './digest';
import { LAST_BACKUP_KEY } from './myData';

describe('isTodayQuery', () => {
  it('matches short "what is on today" style asks only', () => {
    for (const q of ["What's on today?", 'whats on today', 'what is on for today', 'show me my agenda', 'Today', 'my day please', 'give me today\'s digest', 'what do i have today']) expect(isTodayQuery(q), q).toBe(true);
    for (const q of ['how many leaves do i get today', 'agenda for the offsite meeting', 'what is the notice period', '']) expect(isTodayQuery(q), q).toBe(false);
  });
});

describe('digest switch and backup line', () => {
  beforeEach(() => localStorage.clear());
  const day = new Date(2027, 0, 5);
  it('can be switched off and on', () => {
    expect(digestEnabled()).toBe(true);
    setDigestEnabled(false);
    expect(digestEnabled()).toBe(false);
    expect(takeDigest([], [], day)).toBeNull();
    setDigestEnabled(true);
    expect(digestEnabled()).toBe(true);
  });
  it('on-demand answers even when nothing is in flight or it was shown today', () => {
    expect(digestOnDemand([], [], day)).toMatch(/Nothing is in flight/);
    localStorage.setItem('dualmind.referees', '[1]');
    expect(digestOnDemand([], [], day)).toMatch(/not downloaded a backup yet/);
    localStorage.setItem(LAST_BACKUP_KEY, new Date(2026, 11, 1).toISOString());
    expect(digestOnDemand([], [], day)).toMatch(/last backup was 35 days ago/);
    localStorage.setItem(LAST_BACKUP_KEY, new Date(2026, 11, 20).toISOString());
    expect(digestOnDemand([], [], day)).toMatch(/Nothing is in flight/);
  });
  it('a due backup alone makes the daily digest worth showing, once a day', () => {
    localStorage.setItem('dualmind.referees', '[1]');
    expect(takeDigest([], [], day)).toMatch(/💾/);
    expect(takeDigest([], [], day)).toBeNull();
  });
});
