import { loadVersioned, saveVersioned, removeStored } from './storage';
import { daysUntil } from './holidays';
import { parseDate, toIso } from './leaveRequests';

export const PROBATION_KEY = 'dualmind.probation';
export const MAX_PROBATION_MONTHS = 12;

/** `months` stays a string so a half-typed number is not rewritten. */
export interface ProbationForm { join: string; months: string; done: string[] }
export const defaultProbationForm = (): ProbationForm => ({ join: '', months: '6', done: [] });

export interface ProbationStep { id: string; text: string; ask: string }
export const PROBATION_STEPS: ProbationStep[] = [
  { id: 'goals', text: 'Agree your probation goals with your manager', ask: 'How do I set goals with my manager during probation?' },
  { id: 'checkin', text: 'Have the first 30-day check-in', ask: 'What happens in the first month of probation?' },
  { id: 'review', text: 'Complete the mid-probation review', ask: 'What is a mid-probation review and how do I prepare?' },
  { id: 'feedback', text: 'Ask for written feedback before the decision', ask: 'How do I ask for feedback before my confirmation?' },
  { id: 'letter', text: 'Receive the confirmation letter', ask: 'When do I get my confirmation letter after probation?' },
];
const stepIds = new Set(PROBATION_STEPS.map((s) => s.id));

export function validateProbationForm(f: ProbationForm): Record<string, string> {
  const e: Record<string, string> = {};
  if (!parseDate(f.join)) e.join = 'Pick your joining date';
  const m = f.months.trim();
  if (!/^\d+$/.test(m) || Number(m) < 1 || Number(m) > MAX_PROBATION_MONTHS) e.months = `Enter whole months, 1 to ${MAX_PROBATION_MONTHS}`;
  return e;
}

/** Same day-of-month `n` months on, clamped to the month end (31 Aug + 6 months = 28 Feb). */
function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
  return r;
}
const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };

export interface ProbationMilestone { id: string; label: string; date: string }
export interface ProbationResult {
  confirmation: string;
  totalDays: number;
  /** 0-100, clamped: before joining 0, after confirmation 100 */
  percent: number;
  /** Days to confirmation; negative once it has passed */
  daysLeft: number;
  phase: 'upcoming' | 'running' | 'ended';
  milestones: ProbationMilestone[];
}

/** Call only with a valid form. Confirmation is the day the probation period completes: joining date + N months. */
export function calculateProbation(f: ProbationForm, today: Date = new Date()): ProbationResult {
  const join = parseDate(f.join)!;
  const end = addMonths(join, Number(f.months));
  const totalDays = Math.round((end.getTime() - join.getTime()) / 86_400_000);
  const elapsed = -daysUntil(f.join, today);
  const daysLeft = daysUntil(toIso(end), today);
  const milestones: ProbationMilestone[] = [
    { id: 'checkin', label: '30-day check-in', date: toIso(addDays(join, 30)) },
    { id: 'review', label: 'Mid-probation review', date: toIso(addDays(join, Math.floor(totalDays / 2))) },
    { id: 'feedback', label: 'Ask for feedback', date: toIso(addDays(end, -14)) },
    { id: 'confirmation', label: 'Confirmation date', date: toIso(end) },
  ];
  // Short probations make the early milestones collide or pass the end; keep only those strictly before confirmation, once each.
  const seen = new Set<string>();
  const kept = milestones.filter((m) => {
    if (m.id !== 'confirmation' && (m.date >= toIso(end) || m.date <= f.join)) return false;
    if (seen.has(m.date)) return false;
    seen.add(m.date);
    return true;
  });
  return {
    confirmation: toIso(end), totalDays,
    percent: Math.max(0, Math.min(100, Math.round((elapsed / totalDays) * 100))),
    daysLeft, phase: elapsed < 0 ? 'upcoming' : daysLeft > 0 ? 'running' : 'ended', milestones: kept,
  };
}

export const probationProgress = (done: string[]) => ({ done: done.filter((id) => stepIds.has(id)).length, total: PROBATION_STEPS.length });

export function loadProbationForm(): ProbationForm {
  const { value } = loadVersioned<ProbationForm>(PROBATION_KEY, 1, (d) => {
    if (!d || typeof d !== 'object') return null;
    const o = d as Record<string, unknown>;
    const str = (v: unknown, max: number, fallback: string) => (typeof v === 'string' ? v.slice(0, max) : fallback);
    return {
      join: str(o.join, 10, ''), months: str(o.months, 3, '6'),
      done: Array.isArray(o.done) ? o.done.filter((x): x is string => typeof x === 'string' && stepIds.has(x)) : [],
    };
  });
  return value ?? defaultProbationForm();
}

export function saveProbationForm(f: ProbationForm): void {
  if (f.join === '' && f.months === '6' && f.done.length === 0) removeStored(PROBATION_KEY);
  else saveVersioned(PROBATION_KEY, 1, f);
}

/** Saved plan, valid and not yet confirmed, for the overview and calendar. Null otherwise. */
export function activeProbation(f: ProbationForm, today: Date = new Date()): ProbationResult | null {
  if (Object.keys(validateProbationForm(f)).length > 0) return null;
  const r = calculateProbation(f, today);
  return r.phase === 'ended' ? null : r;
}

export function probationSummary(r: ProbationResult): string {
  return [`Confirmation date: ${r.confirmation}`, ...r.milestones.filter((m) => m.id !== 'confirmation').map((m) => `${m.label}: ${m.date}`)].join('\n') + '\n';
}
