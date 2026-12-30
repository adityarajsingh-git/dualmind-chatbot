import { loadVersioned, saveVersioned } from './storage';
import { calculatePayroll, defaultPayrollForm, formatInr, parseAmount } from './payroll';
import type { PayrollForm } from './payroll';
import { MAX_CTC } from './offers';
import type { Win } from './wins';

export type CaseKind = 'raise' | 'promotion';

/** Inputs as typed (strings), so a half-typed number is never rewritten. */
export interface RaiseDraft {
  kind: CaseKind;
  current: string; // yearly CTC now
  target: string; // yearly CTC asked for
  role: string; // current title
  newRole: string; // promotion only
  manager: string;
  name: string;
  tenure: string; // free text, e.g. "2 years"
}

export const RAISE_KEY = 'dualmind.raiseCase';
export const MAX_FIELD = 60;
export const MAX_PICKED = 8;

export const emptyRaiseDraft = (): RaiseDraft => ({ kind: 'raise', current: '', target: '', role: '', newRole: '', manager: '', name: '', tenure: '' });

export function validateRaise(d: RaiseDraft): Record<string, string> {
  const e: Record<string, string> = {};
  const cur = parseAmount(d.current, MAX_CTC);
  const tgt = parseAmount(d.target, MAX_CTC);
  if (cur === null || cur === 0) e.current = 'Enter your current yearly CTC, e.g. 900000';
  if (tgt === null || tgt === 0) e.target = 'Enter the yearly CTC you are asking for';
  else if (cur && tgt <= cur) e.target = `Ask for more than your current CTC (${formatInr(cur)})`;
  if (d.kind === 'promotion' && !d.newRole.trim()) e.newRole = 'Enter the role you are asking for';
  for (const k of ['role', 'newRole', 'manager', 'name', 'tenure'] as const) if (d[k].length > MAX_FIELD) e[k] = `Keep this under ${MAX_FIELD} characters`;
  return e;
}

const pct = (a: number, b: number) => Math.round(((a - b) / b) * 1000) / 10;

export interface RaiseFigures { currentCtc: number; targetCtc: number; hikePct: number; extraYearly: number; extraNetMonthly: number }

/** Hike and rough extra take-home, worked out with the saved salary percentages (fixed pay only, as an estimate). Call only with valid input. */
export function raiseFigures(d: RaiseDraft, form: PayrollForm = defaultPayrollForm()): RaiseFigures {
  const currentCtc = parseAmount(d.current, MAX_CTC) ?? 0;
  const targetCtc = parseAmount(d.target, MAX_CTC) ?? 0;
  const net = (ctc: number) => calculatePayroll({ ...form, gross: String(Math.round((ctc / 12) * 100) / 100) }).netMonthly;
  return { currentCtc, targetCtc, hikePct: pct(targetCtc, currentCtc), extraYearly: targetCtc - currentCtc, extraNetMonthly: Math.round((net(targetCtc) - net(currentCtc)) * 100) / 100 };
}

/** Wins to suggest by default: newest first, up to the cap. Wins with an impact line make a stronger case, so they go first. */
export function suggestWins(wins: Win[], limit = 5): string[] {
  const sorted = [...wins].sort((a, b) => Number(!!b.impact) - Number(!!a.impact) || b.date.localeCompare(a.date));
  return sorted.slice(0, limit).map((w) => w.id);
}

const winLine = (w: Win) => `${w.text}${w.impact ? ` (impact: ${w.impact})` : ''}`;

/** Short, figure-specific points; never generic filler. */
export function casePoints(d: RaiseDraft, picked: Win[], form?: PayrollForm): string[] {
  const f = raiseFigures(d, form);
  const promo = d.kind === 'promotion';
  const pts: string[] = [];
  pts.push(`Ask: ${formatInr(f.targetCtc)} a year, up from ${formatInr(f.currentCtc)} (${f.hikePct}% more, about ${formatInr(f.extraNetMonthly)} extra take-home a month, an estimate).`);
  if (promo) pts.push(`Frame it as the ${d.newRole.trim()} role${d.role.trim() ? `, not just a bigger ${d.role.trim()} salary` : ''}: say which of the new role's duties you already carry.`);
  if (picked.length) pts.push(`Lead with ${picked.length === 1 ? 'this result' : `these ${picked.length} results`}:`, ...picked.map((w) => `  - ${w.date}: ${winLine(w)}`));
  else pts.push('Add two or three wins from the Wins log: a request with named results is far easier to say yes to.');
  if (!picked.some((w) => w.impact)) pts.push('Add a number to at least one win (time saved, money saved, users helped); managers repeat figures upward.');
  if (f.hikePct > 25) pts.push(`${f.hikePct}% is a large single step. Be ready to propose a smaller raise now and a dated review in 6 months.`);
  else if (f.hikePct < 8) pts.push(`${f.hikePct}% is within a normal annual revision. If you want more, name what changed in your work since the last review.`);
  if (d.tenure.trim()) pts.push(`Mention your time here (${d.tenure.trim()}) once, then move on to results.`);
  pts.push('Ask for a meeting rather than answering by chat, and agree on a date for the decision before you leave the room.');
  return pts;
}

/** Email asking the manager for a conversation. Call only with valid input. */
export function caseEmail(d: RaiseDraft, picked: Win[], form?: PayrollForm): string {
  const f = raiseFigures(d, form);
  const promo = d.kind === 'promotion';
  const what = promo ? `a move to ${d.newRole.trim()}` : 'a compensation review';
  return [
    `Subject: Request for a conversation about ${what}`,
    '',
    `Hi ${d.manager.trim() || '[Manager]'},`,
    '',
    `I would like to set up 30 minutes to talk about ${what}${d.tenure.trim() ? `. I have been in the team for ${d.tenure.trim()}` : ''}${d.role.trim() ? `${d.tenure.trim() ? ' as' : ', and I am currently'} ${d.role.trim()}` : ''}.`,
    '',
    ...(picked.length ? ['Some of the work I would like to discuss:', ...picked.map((w) => `- ${winLine(w)}`), ''] : []),
    `Based on this, I would like to propose a yearly CTC of ${formatInr(f.targetCtc)}${promo ? ` with the ${d.newRole.trim()} title` : ''}. I am happy to walk through the details and hear your view.`,
    '',
    'Could we find a time this week or next?',
    '',
    'Thank you,',
    d.name.trim() || '[Your name]',
    '',
  ].join('\n');
}

/** The full sheet: talking points, then the email. */
export function buildCaseSheet(d: RaiseDraft, picked: Win[], form?: PayrollForm): string {
  return ['TALKING POINTS', ...casePoints(d, picked, form).map((p) => (p.startsWith('  ') ? p : `- ${p}`)), '', 'EMAIL TO MANAGER', caseEmail(d, picked, form)].join('\n');
}

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, MAX_FIELD) : '');

export function loadRaiseDraft(): RaiseDraft {
  return loadVersioned<RaiseDraft>(RAISE_KEY, 1, (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const v = data as Record<string, unknown>;
    return { kind: v.kind === 'promotion' ? 'promotion' : 'raise', current: str(v.current).slice(0, 14), target: str(v.target).slice(0, 14), role: str(v.role), newRole: str(v.newRole), manager: str(v.manager), name: str(v.name), tenure: str(v.tenure) };
  }).value ?? emptyRaiseDraft();
}

export const saveRaiseDraft = (d: RaiseDraft): void => saveVersioned(RAISE_KEY, 1, d);
