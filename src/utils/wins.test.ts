// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Win } from './wins';
import { MAX_WINS, WINS_KEY, addWin, buildSummary, filterByQuarter, loadWins, quarterOf, quartersIn, removeWin, saveWins, validateWin } from './wins';

const today = new Date(2026, 11, 30);
const d = (date: string, text = 'Shipped X', impact = '') => ({ date, text, impact });

beforeEach(() => localStorage.clear());

describe('validateWin', () => {
  it('needs a real past date and text', () => {
    expect(validateWin(d('', ''), today)).toMatchObject({ date: expect.any(String), text: expect.any(String) });
    expect(validateWin(d('2027-01-01'), today).date).toMatch(/future/);
    expect(validateWin(d('2026-12-30'), today)).toEqual({});
    expect(validateWin(d('2026-12-01', 'x'.repeat(201)), today).text).toBeTruthy();
  });
});

describe('list handling', () => {
  it('sorts newest first, trims, caps and removes', () => {
    let l = addWin([], d('2026-10-01', ' Old '), 1);
    l = addWin(l, d('2026-12-01', 'New'), 2);
    expect(l.map((w) => w.text)).toEqual(['New', 'Old']);
    expect(removeWin(l, l[0].id)).toHaveLength(1);
    let big = l;
    for (let i = 0; i < MAX_WINS + 5; i++) big = addWin(big, d('2026-11-01'), 10 + i);
    expect(big).toHaveLength(MAX_WINS);
  });

  it('groups by calendar quarter', () => {
    expect(quarterOf('2026-03-31')).toBe('2026-Q1');
    expect(quarterOf('2026-04-01')).toBe('2026-Q2');
    const l = [d('2026-12-01'), d('2026-10-05'), d('2026-07-01')].reduce<Win[]>((a, x, i) => addWin(a, x, i), []);
    expect(quartersIn(l)).toEqual(['2026-Q4', '2026-Q3']);
    expect(filterByQuarter(l, '2026-Q4')).toHaveLength(2);
    expect(filterByQuarter(l, '')).toHaveLength(3);
  });
});

describe('buildSummary', () => {
  it('lists oldest first by month with impact, empty for no wins', () => {
    const l = [d('2026-12-01', 'Led launch', 'cut errors 30%'), d('2026-10-05', 'Fixed login')].reduce<Win[]>((a, x, i) => addWin(a, x, i), []);
    const s = buildSummary(l, '2026-Q4');
    expect(s.split('\n')[0]).toBe('Self-review notes: 2026 Q4');
    expect(s.indexOf('Fixed login')).toBeLessThan(s.indexOf('Led launch'));
    expect(s).toContain('(impact: cut errors 30%)');
    expect(buildSummary([], '')).toBe('');
  });
});

describe('storage', () => {
  it('round-trips and drops bad entries', () => {
    saveWins([{ id: 'a', date: '2026-12-01', text: 'ok', impact: '' }]);
    expect(loadWins()).toHaveLength(1);
    localStorage.setItem(WINS_KEY, JSON.stringify({ v: 1, data: [{ id: 'b', date: 'nope', text: 'x' }, { id: 'c', date: '2026-12-02', text: 'y' }] }));
    expect(loadWins().map((w) => w.id)).toEqual(['c']);
    saveWins([]);
    expect(localStorage.getItem(WINS_KEY)).toBeNull();
  });
});
