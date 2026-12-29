import { HOLIDAYS } from './holidays';
import type { Holiday } from './holidays';
import { parseDate, toIso } from './leaveRequests';
import type { LeaveRequest } from './leaveRequests';

export const MAX_PLAN_LEAVE = 3;
const HORIZON_DAYS = 365;
const SPAN = 7;

export interface Break {
  start: string;
  end: string;
  /** Calendar days off in a row, weekends and holidays included */
  totalDays: number;
  /** Working days the user has to take as leave */
  leaveDays: number;
  /** The working days to apply for */
  leaveDates: string[];
  holidays: string[];
  /** True when an open leave request already touches these dates */
  overlapsRequest: boolean;
}

const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Stretches of days off that need at most `maxLeave` leave days, built around each upcoming holiday.
 * A stretch always starts and ends on a weekend or holiday and is as long as it can be for that leave,
 * so it is never padded with extra working days. Stretches inside a longer one that needs no more leave are dropped.
 */
export function suggestBreaks(
  maxLeave: number = MAX_PLAN_LEAVE,
  requests: LeaveRequest[] = [],
  today: Date = new Date(),
  holidays: Holiday[] = HOLIDAYS,
): Break[] {
  const t0 = midnight(today);
  const limit = addDays(t0, HORIZON_DAYS);
  const hset = new Set(holidays.map((h) => h.date));
  const off = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || hset.has(toIso(d));
  const found = new Map<string, Break>();

  for (const h of holidays) {
    const hd = parseDate(h.date);
    if (!hd || hd < t0 || hd > limit) continue;
    for (let i = 0; i <= SPAN; i++) {
      const a = addDays(hd, -i);
      if (a < t0 || !off(a) || (a > t0 && off(addDays(a, -1)))) continue;
      for (let j = 0; j <= SPAN; j++) {
        const b = addDays(hd, j);
        if (!off(b) || off(addDays(b, 1))) continue;
        const leaveDates: string[] = [];
        let total = 0;
        for (let d = new Date(a); d <= b; d = addDays(d, 1)) {
          total++;
          if (!off(d)) leaveDates.push(toIso(d));
        }
        if (leaveDates.length > maxLeave || total < 3) continue;
        const start = toIso(a);
        const end = toIso(b);
        found.set(`${start}|${end}`, { start, end, totalDays: total, leaveDays: leaveDates.length, leaveDates, holidays: [], overlapsRequest: false });
      }
    }
  }

  const all = [...found.values()];
  const kept = all.filter((x) => !all.some((y) => y !== x && y.start <= x.start && y.end >= x.end && y.leaveDays <= x.leaveDays));
  const open = requests.filter((r) => r.status === 'requested');
  for (const k of kept) {
    k.holidays = holidays.filter((h) => h.date >= k.start && h.date <= k.end).map((h) => h.name);
    k.overlapsRequest = open.some((r) => r.from <= k.end && r.to >= k.start);
  }
  return kept.sort((p, q) => p.start.localeCompare(q.start) || p.leaveDays - q.leaveDays);
}

/** Calendar days off gained per leave day; `null` when no leave is needed. */
export const valueOf = (b: Break): number | null => (b.leaveDays === 0 ? null : Math.round((b.totalDays / b.leaveDays) * 10) / 10);
