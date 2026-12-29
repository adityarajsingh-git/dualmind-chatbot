import { beforeEach, describe, expect, it } from 'vitest';
import { EXIT_KEY, calculateExit, defaultExitForm, exitSummary, loadExitForm, saveExitForm, upcomingExit, validateExitForm } from './exitPlan';
import { defaultPayrollForm } from './payroll';
import { emptyLeaveForm } from './leaveBalance';

const form = (o: Partial<ReturnType<typeof defaultExitForm>> = {}) => ({ ...defaultExitForm(), resign: '2027-02-01', ...o });
const pay = { ...defaultPayrollForm(), gross: '60000' };

// minimal in-memory localStorage for the node environment
beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage;
});

describe('validateExitForm', () => {
  it('needs a real date, whole-day notice and a serve value within the notice', () => {
    expect(validateExitForm(form())).toEqual({});
    expect(validateExitForm(form({ resign: '' })).resign).toBeTruthy();
    expect(validateExitForm(form({ resign: '2027-02-30' })).resign).toBeTruthy();
    expect(validateExitForm(form({ notice: '0' })).notice).toBeTruthy();
    expect(validateExitForm(form({ notice: '1.5' })).notice).toBeTruthy();
    expect(validateExitForm(form({ serve: '31' })).serve).toBeTruthy();
    expect(validateExitForm(form({ serve: '0' }))).toEqual({});
  });
});

describe('calculateExit', () => {
  it('counts the resignation day as day one', () => {
    const r = calculateExit(form({ resign: '2027-02-01', notice: '30' }), null, null);
    expect(r.lastDay).toBe('2027-03-02'); // Tue
    expect(r.lastWorkingDay).toBe('2027-03-02');
    expect(r.moved).toBe(false);
    expect(r.money).toBeNull();
  });

  it('moves back from a weekend or holiday to the previous working day', () => {
    const sat = calculateExit(form({ resign: '2027-02-01', notice: '28' }), null, null); // lands on Sun 28 Feb
    expect(sat.lastDay).toBe('2027-02-28');
    expect(sat.lastWorkingDay).toBe('2027-02-26');
    expect(sat.moved).toBe(true);
    const republic = calculateExit(form({ resign: '2027-01-01', notice: '26' }), null, null); // 26 Jan 2027 holiday
    expect(republic.lastDay).toBe('2027-01-26');
    expect(republic.lastWorkingDay).toBe('2027-01-25');
  });

  it('prices final month, leave encashment and a buyout from the saved inputs', () => {
    const leave = emptyLeaveForm();
    leave.earned = { allotted: '18', taken: '3', planned: '' }; // 15 days left
    const r = calculateExit(form({ resign: '2027-02-01', notice: '30', serve: '15' }), pay, leave);
    expect(r.shortfall).toBe(15);
    expect(r.lastDay).toBe('2027-02-15');
    expect(r.money).toMatchObject({ finalMonthPay: 32142.86, leaveDays: 15, leaveEncashment: 12000, buyout: 30000 });
    expect(r.money!.net).toBe(14142.86);
    expect(exitSummary(r, String)).toContain('Notice buyout: -30000');
  });

  it('gives no money figures when the salary inputs are not valid', () => {
    expect(calculateExit(form(), defaultPayrollForm(), null).money).toBeNull();
  });
});

describe('storage', () => {
  it('round-trips, drops bad data and clears when back at defaults', () => {
    saveExitForm(form({ done: ['assets', 'bogus'] }));
    expect(loadExitForm().resign).toBe('2027-02-01');
    expect(loadExitForm().done).toEqual(['assets']);
    saveExitForm(defaultExitForm());
    expect(localStorage.getItem(EXIT_KEY)).toBeNull();
    localStorage.setItem(EXIT_KEY, '{nope');
    expect(loadExitForm()).toEqual(defaultExitForm());
  });

  it('upcomingExit only reports a future last working day', () => {
    const today = new Date(2027, 1, 10);
    expect(upcomingExit(form(), today)).toEqual({ lastWorkingDay: '2027-03-02', days: 20 });
    expect(upcomingExit(form({ resign: '2026-01-01' }), today)).toBeNull();
    expect(upcomingExit(form({ resign: '' }), today)).toBeNull();
  });
});
