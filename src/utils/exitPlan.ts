import { loadVersioned, saveVersioned, removeStored } from './storage';
import { HOLIDAY_DATES, daysUntil } from './holidays';
import { calculateLeave, validateLeaveForm } from './leaveBalance';
import { parseDate, toIso } from './leaveRequests';
import { parseAmount, validatePayrollForm } from './payroll';
import type { LeaveForm } from './leaveBalance';
import type { PayrollForm } from './payroll';

export const EXIT_KEY = 'dualmind.exitPlan';
export const MAX_NOTICE = 180;

/** Text inputs stay strings so a half-typed number is not rewritten. `serve` blank = serve the full notice. */
export interface ExitForm { resign: string; notice: string; serve: string; done: string[] }

export const defaultExitForm = (): ExitForm => ({ resign: '', notice: '30', serve: '', done: [] });

export interface ExitStep { id: string; text: string; ask: string }
export const EXIT_STEPS: ExitStep[] = [
  { id: 'resign', text: 'Email the resignation to your manager and HR', ask: 'How do I resign and what is the notice period?' },
  { id: 'handover', text: 'Write a handover document and brief your replacement', ask: 'What should a handover document include when I resign?' },
  { id: 'assets', text: 'Return the laptop, access card and other assets', ask: 'How do I return my laptop and company assets when I leave?' },
  { id: 'clearance', text: 'Get clearance from IT, finance and your manager', ask: 'What is the exit clearance process?' },
  { id: 'fnf', text: 'Confirm the full and final settlement and its date', ask: 'When will I get my full and final settlement?' },
  { id: 'pf', text: 'Update your UAN and start the PF transfer', ask: 'How do I transfer my PF when I leave?' },
  { id: 'letters', text: 'Collect the relieving letter and experience letter', ask: 'When do I get my relieving and experience letters?' },
];
const stepIds = new Set(EXIT_STEPS.map((s) => s.id));

const intOrNull = (s: string, min: number, max: number): number | null => {
  const t = s.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
};

/** Per-field messages; an empty object means the plan can be calculated. */
export function validateExitForm(f: ExitForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!parseDate(f.resign)) e.resign = 'Pick the date you resign (or plan to)';
  const notice = intOrNull(f.notice, 1, MAX_NOTICE);
  if (notice === null) e.notice = `Enter whole days, 1 to ${MAX_NOTICE}`;
  if (f.serve.trim() !== '') {
    const serve = intOrNull(f.serve, 0, notice ?? MAX_NOTICE);
    if (serve === null) e.serve = notice === null ? 'Fix the notice period first' : `Enter whole days, 0 to ${notice}`;
  }
  return e;
}

export interface ExitMoney {
  finalMonthPay: number; // salary for the days worked in the last month, before tax
  leaveEncashment: number; // earned leave left x basic pay per day
  leaveDays: number;
  buyout: number; // shortfall days x gross pay per day, deducted
  net: number; // finalMonthPay + leaveEncashment - buyout
}

export interface ExitResult {
  /** Resignation date + days served - 1: the day counts as day one */
  lastDay: string;
  /** Last day moved back to a working day when it falls on a weekend or holiday */
  lastWorkingDay: string;
  moved: boolean;
  noticeDays: number;
  servedDays: number;
  shortfall: number;
  /** null until the salary estimator has valid numbers */
  money: ExitMoney | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const isWorking = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !HOLIDAY_DATES.has(toIso(d));

/** Call only with a valid form. Money is an estimate from the saved salary and leave inputs: 30-day month, before tax. */
export function calculateExit(f: ExitForm, pay: PayrollForm | null, leave: LeaveForm | null): ExitResult {
  const notice = Number(f.notice);
  const served = f.serve.trim() === '' ? notice : Number(f.serve);
  const last = parseDate(f.resign)!;
  last.setDate(last.getDate() + Math.max(served, 1) - 1);
  const work = new Date(last);
  while (!isWorking(work)) work.setDate(work.getDate() - 1);

  let money: ExitMoney | null = null;
  if (pay && Object.keys(validatePayrollForm(pay)).length === 0) {
    const gross = parseAmount(pay.gross) ?? 0;
    const basic = gross * ((parseAmount(pay.basicPct) ?? 0) / 100);
    const dim = new Date(work.getFullYear(), work.getMonth() + 1, 0).getDate();
    const leaveDays = leave && Object.keys(validateLeaveForm(leave)).length === 0
      ? Math.max(0, calculateLeave(leave).find((r) => r.key === 'earned')?.remaining ?? 0) : 0;
    const finalMonthPay = round2(gross * (work.getDate() / dim));
    const leaveEncashment = round2((basic / 30) * leaveDays);
    const buyout = round2((gross / 30) * (notice - served));
    money = { finalMonthPay, leaveEncashment, leaveDays, buyout, net: round2(finalMonthPay + leaveEncashment - buyout) };
  }
  return { lastDay: toIso(last), lastWorkingDay: toIso(work), moved: toIso(last) !== toIso(work), noticeDays: notice, servedDays: served, shortfall: notice - served, money };
}

export const exitProgress = (done: string[]) => ({ done: done.filter((id) => stepIds.has(id)).length, total: EXIT_STEPS.length });

export function loadExitForm(): ExitForm {
  const { value } = loadVersioned<ExitForm>(EXIT_KEY, 1, (d) => {
    if (!d || typeof d !== 'object') return null;
    const o = d as Record<string, unknown>;
    const str = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.slice(0, max) : fallback);
    return {
      resign: str(o.resign, 10, ''), notice: str(o.notice, 4, '30'), serve: str(o.serve, 4, ''),
      done: Array.isArray(o.done) ? o.done.filter((x): x is string => typeof x === 'string' && stepIds.has(x)) : [],
    };
  });
  return value ?? defaultExitForm();
}

export function saveExitForm(f: ExitForm): void {
  const empty = f.resign === '' && f.serve === '' && f.notice === '30' && f.done.length === 0;
  if (empty) removeStored(EXIT_KEY);
  else saveVersioned(EXIT_KEY, 1, f);
}

/** Last working day of the saved plan when it is still ahead (or today), for the overview. Null if no valid plan. */
export function upcomingExit(f: ExitForm, today: Date = new Date()): { lastWorkingDay: string; days: number } | null {
  if (Object.keys(validateExitForm(f)).length > 0) return null;
  const r = calculateExit(f, null, null);
  const days = daysUntil(r.lastWorkingDay, today);
  return days >= 0 ? { lastWorkingDay: r.lastWorkingDay, days } : null;
}

/** Plain-text summary for copying into a mail or note. */
export function exitSummary(r: ExitResult, inr: (n: number) => string): string {
  const lines = [
    `Last working day: ${r.lastWorkingDay}${r.moved ? ` (notice ends ${r.lastDay}, a non-working day)` : ''}`,
    `Notice: ${r.noticeDays} days, serving ${r.servedDays}${r.shortfall > 0 ? ` (${r.shortfall} days bought out)` : ''}`,
  ];
  if (r.money) {
    lines.push(`Final month salary (before tax): ${inr(r.money.finalMonthPay)}`);
    if (r.money.leaveDays > 0) lines.push(`Leave encashment (${r.money.leaveDays} days): ${inr(r.money.leaveEncashment)}`);
    if (r.money.buyout > 0) lines.push(`Notice buyout: -${inr(r.money.buyout)}`);
    lines.push(`Estimated settlement before tax: ${inr(r.money.net)}`);
  }
  return lines.join('\n') + '\n';
}
