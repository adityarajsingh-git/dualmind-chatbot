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
