// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { calculatePayroll, defaultPayrollForm, loadPayrollForm, parseAmount, savePayrollForm, validatePayrollForm } from './payroll';

describe('payroll', () => {
  beforeEach(() => localStorage.clear());

  it('parses amounts: blank is 0, commas ok, junk and over-cap rejected', () => {
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('1,20,000')).toBe(120000);
    for (const bad of ['-5', 'abc', '1.234', '1e3']) expect(parseAmount(bad)).toBeNull();
    expect(parseAmount('101', 100)).toBeNull();
  });

  it('requires gross and flags bad fields by key', () => {
    expect(Object.keys(validatePayrollForm(defaultPayrollForm()))).toEqual(['gross']);
    const f = { ...defaultPayrollForm(), gross: '50000', pfPct: '150', ptax: 'x' };
    expect(Object.keys(validatePayrollForm(f)).sort()).toEqual(['pfPct', 'ptax']);
  });

  it('computes deductions and net pay', () => {
    const r = calculatePayroll({ gross: '100000', basicPct: '40', pfPct: '12', taxPct: '10', ptax: '200', other: '' });
    // PF 12% of 40000 = 4800, tax 10000, ptax 200
    expect(r.deductions.map((d) => d.monthly)).toEqual([4800, 10000, 200]);
    expect(r.totalDeductions).toBe(15000);
    expect(r.netMonthly).toBe(85000);
    expect(r.netYearly).toBe(1020000);
  });

  it('never lets net pay go below zero', () => {
    const r = calculatePayroll({ gross: '1000', basicPct: '40', pfPct: '12', taxPct: '0', ptax: '0', other: '5000' });
    expect(r.netMonthly).toBe(0);
  });

  it('round-trips through storage and drops corrupt data', () => {
    const f = { ...defaultPayrollForm(), gross: '75000' };
    savePayrollForm(f);
    expect(loadPayrollForm()).toEqual(f);
    localStorage.setItem('dualmind.payrollForm', '{"v":1,"data":{"gross":5}}');
    expect(loadPayrollForm()).toEqual(defaultPayrollForm());
  });
});
