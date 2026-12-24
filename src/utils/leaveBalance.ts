import { loadVersioned, saveVersioned, removeStored } from './storage';

/** Leave types and the year-end carry-forward cap, per the Leave Policy FAQs in mockData. */
export const LEAVE_TYPES = [
  { key: 'earned', label: 'Earned Leave', carryCap: 30 },
  { key: 'casual', label: 'Casual Leave', carryCap: 0 },
  { key: 'sick', label: 'Sick Leave', carryCap: 0 },
] as const;

export type LeaveKey = (typeof LEAVE_TYPES)[number]['key'];
export type LeaveField = 'allotted' | 'taken' | 'planned';
export type LeaveForm = Record<LeaveKey, Record<LeaveField, string>>;

export interface LeaveResult {
  key: LeaveKey;
  label: string;
  remaining: number; // allotted - taken (can be negative if already over)
  afterPlan: number; // remaining - planned, floored at 0
  lwp: number; // planned days beyond the balance: Leave Without Pay
  carryForward: number; // what survives year end after the plan
  lapses: number; // what is lost at year end after the plan
}

export const emptyLeaveForm = (): LeaveForm => ({
  earned: { allotted: '', taken: '', planned: '' },
  casual: { allotted: '', taken: '', planned: '' },
  sick: { allotted: '', taken: '', planned: '' },
});

/** Blank = 0. Returns null for anything that is not a non-negative number in half-day steps (max 365). */
export function parseDays(s: string): number | null {
  const t = s.trim();
  if (t === '') return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n <= 365 && n * 2 === Math.round(n * 2) ? n : null;
}

/** Per-field error messages keyed `${type}.${field}`; empty object means the form is valid. */
export function validateLeaveForm(form: LeaveForm): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const t of LEAVE_TYPES) {
    for (const f of ['allotted', 'taken', 'planned'] as const) {
      if (parseDays(form[t.key][f]) === null) errors[`${t.key}.${f}`] = 'Enter days as a number (half days allowed)';
    }
  }
  return errors;
}

/** Call only with a valid form. Types where every field is blank are skipped. */
export function calculateLeave(form: LeaveForm): LeaveResult[] {
  return LEAVE_TYPES.filter((t) => Object.values(form[t.key]).some((v) => v.trim() !== '')).map((t) => {
    const allotted = parseDays(form[t.key].allotted) ?? 0;
    const taken = parseDays(form[t.key].taken) ?? 0;
    const planned = parseDays(form[t.key].planned) ?? 0;
    const remaining = allotted - taken;
    const left = Math.max(0, remaining - planned);
    const lwp = Math.max(0, planned - Math.max(0, remaining));
    const carryForward = Math.min(left, t.carryCap);
    return { key: t.key, label: t.label, remaining, afterPlan: left, lwp, carryForward, lapses: left - carryForward };
  });
}

export const LEAVE_FORM_KEY = 'dualmind.leaveForm';

/** The last numbers the user typed, so reopening the calculator does not start from blank. Bad data is dropped. */
export function loadLeaveForm(): LeaveForm {
  const parsed = loadVersioned<LeaveForm>(LEAVE_FORM_KEY, 1, (data) => {
    if (!data || typeof data !== 'object') return null;
    const form = emptyLeaveForm();
    for (const t of LEAVE_TYPES) {
      const row = (data as Record<string, unknown>)[t.key];
      if (!row || typeof row !== 'object') return null;
      for (const f of ['allotted', 'taken', 'planned'] as const) {
        const v = (row as Record<string, unknown>)[f];
        if (typeof v !== 'string') return null;
        form[t.key][f] = v.slice(0, 8);
      }
    }
    return form;
  });
  return parsed.value ?? emptyLeaveForm();
}

/** Saves the form, or forgets it when every field is blank (Reset). */
export function saveLeaveForm(form: LeaveForm): void {
  const blank = LEAVE_TYPES.every((t) => Object.values(form[t.key]).every((v) => v.trim() === ''));
  if (blank) removeStored(LEAVE_FORM_KEY);
  else saveVersioned(LEAVE_FORM_KEY, 1, form);
}
