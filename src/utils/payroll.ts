import { loadVersioned, saveVersioned, removeStored } from './storage';

/** Editable inputs, kept as strings so a half-typed number is not rewritten under the user. */
export interface PayrollForm {
  gross: string; // monthly gross pay
  basicPct: string; // basic pay as % of gross
  pfPct: string; // provident fund, % of basic
  taxPct: string; // income tax (TDS), % of gross
  ptax: string; // flat monthly professional tax
  other: string; // any other flat monthly deduction
}

export const PAYROLL_KEY = 'dualmind.payrollForm';

export const PAYROLL_FIELDS: { key: keyof PayrollForm; label: string; unit: '₹' | '%' }[] = [
  { key: 'gross', label: 'Monthly gross pay', unit: '₹' },
  { key: 'basicPct', label: 'Basic pay (% of gross)', unit: '%' },
  { key: 'pfPct', label: 'Provident fund (% of basic)', unit: '%' },
  { key: 'taxPct', label: 'Income tax / TDS (% of gross)', unit: '%' },
  { key: 'ptax', label: 'Professional tax (per month)', unit: '₹' },
  { key: 'other', label: 'Other deductions (per month)', unit: '₹' },
];

/** Gross is left blank on purpose; the rest start from common values the user can change. */
export const defaultPayrollForm = (): PayrollForm => ({ gross: '', basicPct: '40', pfPct: '12', taxPct: '5', ptax: '200', other: '' });

export interface PayrollLine { label: string; monthly: number }
export interface PayrollResult {
  gross: number;
  deductions: PayrollLine[];
  totalDeductions: number;
  netMonthly: number;
  netYearly: number;
}

/** Blank = 0; otherwise a non-negative number. Percent fields are capped at 100. */
export function parseAmount(s: string, max = 100_000_000): number | null {
  const t = s.trim().replace(/,/g, '');
  if (t === '') return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= max ? n : null;
}

export function validatePayrollForm(form: PayrollForm): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of PAYROLL_FIELDS) {
    const v = form[f.key];
    if (parseAmount(v, f.unit === '%' ? 100 : undefined) === null) {
      errors[f.key] = f.unit === '%' ? 'Enter a percentage from 0 to 100' : 'Enter an amount, e.g. 50000';
    }
  }
  if (!errors.gross && (parseAmount(form.gross) ?? 0) === 0) errors.gross = 'Enter your monthly gross pay';
  return errors;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Call only with a valid form. Flat deductions are capped so net pay never goes below zero. */
export function calculatePayroll(form: PayrollForm): PayrollResult {
  const n = (s: string) => parseAmount(s) ?? 0;
  const gross = n(form.gross);
  const basic = gross * (n(form.basicPct) / 100);
  const lines: PayrollLine[] = [
    { label: 'Provident fund', monthly: round2(basic * (n(form.pfPct) / 100)) },
    { label: 'Income tax (TDS)', monthly: round2(gross * (n(form.taxPct) / 100)) },
    { label: 'Professional tax', monthly: round2(n(form.ptax)) },
    { label: 'Other deductions', monthly: round2(n(form.other)) },
  ].filter((l) => l.monthly > 0);
  const total = Math.min(gross, round2(lines.reduce((s, l) => s + l.monthly, 0)));
  const netMonthly = round2(gross - total);
  return { gross, deductions: lines, totalDeductions: total, netMonthly, netYearly: round2(netMonthly * 12) };
}

export function formatInr(n: number): string {
  return '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function loadPayrollForm(): PayrollForm {
  const parsed = loadVersioned<PayrollForm>(PAYROLL_KEY, 1, (data) => {
    if (!data || typeof data !== 'object') return null;
    const form = defaultPayrollForm();
    for (const f of PAYROLL_FIELDS) {
      const v = (data as Record<string, unknown>)[f.key];
      if (typeof v !== 'string') return null;
      form[f.key] = v.slice(0, 12);
    }
    return form;
  });
  return parsed.value ?? defaultPayrollForm();
}

export function savePayrollForm(form: PayrollForm): void {
  saveVersioned(PAYROLL_KEY, 1, form);
}

export function clearPayrollForm(): void {
  removeStored(PAYROLL_KEY);
}
