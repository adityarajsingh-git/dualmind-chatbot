import { loadVersioned, saveVersioned } from './storage';
import { LEAVE_TYPES, parseDays } from './leaveBalance';
import { HOLIDAY_DATES } from './holidays';
import type { LeaveForm, LeaveKey } from './leaveBalance';

export interface LeaveRequest {
  id: string;
  type: LeaveKey;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
  half: boolean; // half day, only for a single-day request
  days: number;
  reason: string;
  createdAt: string; // ISO
  status: 'requested' | 'cancelled';
}

export const LEAVE_REQUESTS_KEY = 'dualmind.leaveRequests';
export const MAX_LEAVE_REQUESTS = 50;
export const MAX_REASON = 200;
const MAX_SPAN_DAYS = 90;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Local-midnight Date for a YYYY-MM-DD string, or null if it is not a real calendar date. */
export function parseDate(s: string): Date | null {
  if (!DATE_RE.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}

export function toIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Working days in the range: Monday to Friday, minus company holidays. */
export function countWorkingDays(from: string, to: string): number {
  const a = parseDate(from);
  const b = parseDate(to);
  if (!a || !b || b < a) return 0;
  let n = 0;
  for (const d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6 && !HOLIDAY_DATES.has(toIso(d))) n++;
  }
  return n;
}

export interface LeaveDraft { type: LeaveKey; from: string; to: string; half: boolean; reason: string }

/** Field errors keyed type | from | to | half | reason | overlap. Sick leave may be backdated; other types may not. */
export function validateLeaveRequest(draft: LeaveDraft, existing: LeaveRequest[], today: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  const from = parseDate(draft.from);
  const to = parseDate(draft.to);
  if (!LEAVE_TYPES.some((t) => t.key === draft.type)) errors.type = 'Pick a leave type';
  if (!from) errors.from = 'Pick a start date';
  if (!to) errors.to = 'Pick an end date';
  if (from && to) {
    if (to < from) errors.to = 'End date is before the start date';
    else if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_SPAN_DAYS) errors.to = `A request can span at most ${MAX_SPAN_DAYS} days`;
    else if (countWorkingDays(draft.from, draft.to) === 0) errors.to = 'These dates are only weekends or holidays, no leave needed';
    if (draft.half && draft.from !== draft.to) errors.half = 'A half day must be a single date';
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!errors.from && draft.type !== 'sick' && from < t0) errors.from = 'Only sick leave can start in the past';
    if (!errors.to && !errors.from) {
      const clash = existing.find((r) => r.status === 'requested' && r.from <= draft.to && draft.from <= r.to);
      if (clash) errors.overlap = `This overlaps your request for ${clash.from === clash.to ? clash.from : `${clash.from} to ${clash.to}`}`;
    }
  }
  if (draft.reason.length > MAX_REASON) errors.reason = `Keep the reason under ${MAX_REASON} characters`;
  return errors;
}

export function requestedDays(draft: LeaveDraft): number {
  const n = countWorkingDays(draft.from, draft.to);
  return draft.half && draft.from === draft.to && n === 1 ? 0.5 : n;
}

/** Days left for a type from the calculator numbers minus open requests; null when no allotment was entered there. */
export function balanceAfter(type: LeaveKey, form: LeaveForm, existing: LeaveRequest[], days: number): { remaining: number; lwp: number } | null {
  const row = form[type];
  if (row.allotted.trim() === '') return null;
  const allotted = parseDays(row.allotted);
  const taken = parseDays(row.taken);
  if (allotted === null || taken === null) return null;
  const open = existing.filter((r) => r.status === 'requested' && r.type === type).reduce((s, r) => s + r.days, 0);
  const remaining = allotted - taken - open - days;
  return { remaining, lwp: Math.max(0, -remaining) };
}

export function addLeaveRequest(list: LeaveRequest[], draft: LeaveDraft, now: Date = new Date()): LeaveRequest[] {
  const req: LeaveRequest = {
    id: `LV-${now.getTime().toString(36).toUpperCase()}`,
    type: draft.type, from: draft.from, to: draft.to, half: draft.half && draft.from === draft.to,
    days: requestedDays(draft), reason: draft.reason.trim(), createdAt: now.toISOString(), status: 'requested',
  };
  return [req, ...list].slice(0, MAX_LEAVE_REQUESTS);
}

export function cancelLeaveRequest(list: LeaveRequest[], id: string): LeaveRequest[] {
  return list.map((r) => (r.id === id ? { ...r, status: 'cancelled' as const } : r));
}

export function loadLeaveRequests(): LeaveRequest[] {
  const parsed = loadVersioned<LeaveRequest[]>(LEAVE_REQUESTS_KEY, 1, (data) => {
    if (!Array.isArray(data)) return null;
    return data.filter((r): r is LeaveRequest => !!r && typeof r.id === 'string'
      && LEAVE_TYPES.some((t) => t.key === r.type) && !!parseDate(r.from) && !!parseDate(r.to)
      && typeof r.days === 'number' && (r.status === 'requested' || r.status === 'cancelled'))
      .map((r) => ({ ...r, half: !!r.half, reason: typeof r.reason === 'string' ? r.reason.slice(0, MAX_REASON) : '', createdAt: typeof r.createdAt === 'string' ? r.createdAt : '' }))
      .slice(0, MAX_LEAVE_REQUESTS);
  });
  return parsed.value ?? [];
}

export function saveLeaveRequests(list: LeaveRequest[]): void {
  saveVersioned(LEAVE_REQUESTS_KEY, 1, list);
}
