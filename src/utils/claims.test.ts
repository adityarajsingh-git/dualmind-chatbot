// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { claimsToCsv, addClaim, loadClaims, monthlyTotals, parseAmount, removeClaim, saveClaims, setClaimStatus, validateClaim } from './claims';

const today = new Date(2026, 11, 24);
const draft = { category: 'Travel', amount: '1,250.50', date: '2026-12-10', note: ' cab ' };

beforeEach(() => localStorage.clear());

describe('claims', () => {
  it('parses amounts', () => {
    expect(parseAmount('1,250.50')).toBe(1250.5);
    for (const bad of ['', '0', '-5', 'abc', '1.234', '99999999']) expect(parseAmount(bad)).toBeNull();
  });

  it('validates fields and rejects future dates', () => {
    expect(validateClaim(draft, today)).toEqual({});
    expect(Object.keys(validateClaim({ category: 'x', amount: '', date: '', note: 'a'.repeat(201) }, today)).sort())
      .toEqual(['amount', 'category', 'date', 'note']);
    expect(validateClaim({ ...draft, date: '2026-12-25' }, today).date).toMatch(/future/);
  });

  it('adds, changes status and removes', () => {
    let list = addClaim([], draft, today);
    expect(list[0]).toMatchObject({ amount: 1250.5, note: 'cab', status: 'submitted' });
    list = setClaimStatus(list, list[0].id, 'paid');
    expect(list[0].status).toBe('paid');
    expect(removeClaim(list, list[0].id)).toEqual([]);
  });

  it('totals per month, newest first, skipping rejected and splitting pending', () => {
    const mk = (date: string, amount: string, status?: 'paid' | 'rejected') => {
      const l = addClaim([], { ...draft, date, amount }, new Date(Math.random() * 1e12));
      return status ? setClaimStatus(l, l[0].id, status)[0] : l[0];
    };
    const rows = monthlyTotals([mk('2026-11-02', '100'), mk('2026-12-01', '0.10'), mk('2026-12-02', '0.20', 'paid'), mk('2026-12-03', '500', 'rejected')]);
    expect(rows).toEqual([
      { month: '2026-12', total: 0.3, pending: 0.1, count: 2 },
      { month: '2026-11', total: 100, pending: 100, count: 1 },
    ]);
  });

  it('round-trips storage and drops bad entries', () => {
    saveClaims(addClaim([], draft, today));
    expect(loadClaims()).toHaveLength(1);
    localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [{ id: 'x', amount: -1, date: '2026-01-01', status: 'paid' }, null] }));
    expect(loadClaims()).toEqual([]);
    localStorage.setItem('dualmind.claims', '{bad');
    expect(loadClaims()).toEqual([]);
  });
});

describe('claimsToCsv', () => {
  it('lists claims with plain amounts and escapes notes', () => {
    const csv = claimsToCsv([{ id: 'CL-1', category: 'Travel', amount: 1250.5, date: '2026-12-01', note: '=1+1, "cab"', status: 'paid', createdAt: '' }])
    expect(csv).toBe('ID,Expense date,Category,Amount (INR),Status,Note\r\nCL-1,2026-12-01,Travel,1250.50,Paid,"\'=1+1, ""cab"""\r\n')
  })
})
