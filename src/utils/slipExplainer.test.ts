import { describe, expect, it } from 'vitest';
import { explainSlip, splitLine } from './slipExplainer';

const SLIP = `Earnings
Basic: ₹50,000
HRA 20,000
Special Allowance - 30,000
Deductions
PF 6,000
Professional Tax 200
TDS 8,800
Gross 100,000
Net Pay 85,000`;

describe('splitLine', () => {
  it('reads label and amount in common formats', () => {
    expect(splitLine('Basic: ₹50,000')).toEqual({ label: 'Basic', amount: 50000 });
    expect(splitLine('HRA  Rs. 20000.50')).toEqual({ label: 'HRA', amount: 20000.5 });
    expect(splitLine('Conveyance - 1,600/-')).toEqual({ label: 'Conveyance', amount: 1600 });
    expect(splitLine('Earnings')).toBeNull();
    expect(splitLine('5000')).toBeNull();
  });
});

describe('explainSlip', () => {
  it('explains each line, totals both sides and finds no warnings on a consistent slip', () => {
    const r = explainSlip(SLIP);
    expect(r.lines.map(l => l.name)).toEqual(['Basic salary', 'House rent allowance (HRA)', 'Special allowance', 'Provident fund (PF)', 'Professional tax', 'Income tax (TDS)']);
    expect([r.earnings, r.deductions, r.computedNet]).toEqual([100000, 15000, 85000]);
    expect(r.stated).toEqual({ gross: 100000, deductions: null, net: 85000 });
    expect(r.warnings).toEqual([]);
  });

  it('warns when the stated net does not match', () => {
    const r = explainSlip(SLIP.replace('85,000', '80,000'));
    expect(r.warnings[0]).toMatch(/net pay is 80000/);
  });

  it('keeps employer PF out of the sums and uses headings for unknown names', () => {
    const r = explainSlip('Earnings\nBasic 10000\nCity Compensatory 500\nDeductions\nEmployer PF 1200\nMystery Fee 300');
    expect(r.lines.find(l => l.label === 'Employer PF')?.kind).toBe('info');
    expect(r.lines.find(l => l.label === 'City Compensatory')?.kind).toBe('earning');
    expect(r.lines.find(l => l.label === 'Mystery Fee')?.kind).toBe('deduction');
    expect([r.earnings, r.deductions]).toEqual([10500, 300]);
  });

  it('flags lines of unknown side and reports text without amounts', () => {
    const r = explainSlip('Retention 400\nEmployee name: Asha');
    expect(r.lines[0].kind).toBe('unknown');
    expect(r.warnings[0]).toMatch(/not counted/);
    expect(r.skipped).toEqual(['Employee name: Asha']);
  });

  it('returns nothing for empty input', () => {
    expect(explainSlip('  \n ').lines).toEqual([]);
  });
});
