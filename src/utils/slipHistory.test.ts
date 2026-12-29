// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { addSlip, compareSlips, loadSlips, removeSlip, saveSlips, toSavedSlip, MAX_SLIPS } from './slipHistory';
import type { SavedSlip } from './slipHistory';
import { explainSlip } from './slipExplainer';

const slip = (month: string, lines: [string, number, 'earning' | 'deduction'][]): SavedSlip => {
  const net = lines.reduce((t, [, a, k]) => t + (k === 'earning' ? a : -a), 0);
  return { month, net, lines: lines.map(([name, amount, kind]) => ({ name, amount, kind })) };
};

beforeEach(() => localStorage.clear());

describe('slip history', () => {
  it('saves only pay and deduction lines and rejects a bad month or an empty slip', () => {
    const r = explainSlip('Mystery 10\nEarnings\nBasic 50000\nDeductions\nPF 6000\nEmployer PF 6000\nNet Pay 44000');
    const s = toSavedSlip('2026-11', r)!;
    expect(s.lines.map(l => l.name)).toEqual(['Basic salary', 'Provident fund (PF)']);
    expect(s.net).toBe(44000);
    expect(toSavedSlip('Nov 2026', r)).toBeNull();
    expect(toSavedSlip('2026-11', explainSlip('hello'))).toBeNull();
  });

  it('keeps newest first, replaces the same month, caps the list, and round-trips storage', () => {
    let list: SavedSlip[] = [];
    list = addSlip(list, slip('2026-10', [['Basic salary', 100, 'earning']]));
    list = addSlip(list, slip('2026-11', [['Basic salary', 200, 'earning']]));
    list = addSlip(list, slip('2026-10', [['Basic salary', 150, 'earning']]));
    expect(list.map(s => s.month)).toEqual(['2026-11', '2026-10']);
    expect(list[1].lines[0].amount).toBe(150);
    saveSlips(list);
    expect(loadSlips()).toEqual(list);
    expect(removeSlip(list, '2026-11').length).toBe(1);
    saveSlips([]);
    expect(localStorage.getItem('dualmind.slips')).toBeNull();
    let many: SavedSlip[] = [];
    for (let m = 1; m <= 12; m++) many = addSlip(many, slip(`2025-${String(m).padStart(2, '0')}`, [['Basic salary', m, 'earning']]));
    many = addSlip(many, slip('2026-01', [['Basic salary', 1, 'earning']]));
    expect(many.length).toBe(MAX_SLIPS);
    expect(many.some(s => s.month === '2025-01')).toBe(false);
  });

  it('ignores corrupt stored entries', () => {
    localStorage.setItem('dualmind.slips', JSON.stringify({ v: 1, data: [{ month: 'x' }, slip('2026-11', [['Basic salary', 1, 'earning']]), null] }));
    expect(loadSlips().map(s => s.month)).toEqual(['2026-11']);
    localStorage.setItem('dualmind.slips', 'not json');
    expect(loadSlips()).toEqual([]);
  });

  it('compares two months: changed, new and dropped lines, biggest move first, net difference', () => {
    const a = slip('2026-10', [['Basic salary', 50000, 'earning'], ['Income tax (TDS)', 8800, 'deduction'], ['Loan / advance recovery', 2000, 'deduction']]);
    const b = slip('2026-11', [['Basic salary', 50000, 'earning'], ['Income tax (TDS)', 10000, 'deduction'], ['Bonus / variable pay', 5000, 'earning']]);
    const c = compareSlips(a, b);
    expect(c.changes.map(x => x.name)).toEqual(['Bonus / variable pay', 'Loan / advance recovery', 'Income tax (TDS)']);
    expect(c.changes[0].text).toContain('is new this month');
    expect(c.changes[1].text).toContain('is not on the later slip');
    expect(c.changes[2].text).toContain('went up by ₹1,200');
    expect(c.netDelta).toBe(b.net - a.net);
    expect(compareSlips(a, a).changes).toEqual([]);
  });
});
