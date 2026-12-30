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
