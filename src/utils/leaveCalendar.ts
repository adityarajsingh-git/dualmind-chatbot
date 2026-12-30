import { HOLIDAYS } from './holidays';
import { toIso, type LeaveRequest } from './leaveRequests';

export interface CalendarCell {
  date: string; // YYYY-MM-DD
  day: number;
  inMonth: boolean;
  weekend: boolean;
  holiday: string | null; // holiday name
  leave: { id: string; type: LeaveRequest['type']; half: boolean } | null;
}

/** Weeks (Monday first) for a month; `month` is 1–12. Leave counts only for open ("requested") requests. */
export function monthGrid(year: number, month: number, requests: LeaveRequest[]): CalendarCell[][] {
  const first = new Date(year, month - 1, 1);
  const start = new Date(year, month - 1, 1 - ((first.getDay() + 6) % 7));
  const open = requests.filter((r) => r.status === 'requested');
  const names = new Map(HOLIDAYS.map((h) => [h.date, h.name]));
  const weeks: CalendarCell[][] = [];
  const d = new Date(start);
  do {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const date = toIso(d);
      const r = open.find((q) => q.from <= date && date <= q.to);
      week.push({
        date, day: d.getDate(), inMonth: d.getMonth() === month - 1,
        weekend: d.getDay() === 0 || d.getDay() === 6, holiday: names.get(date) ?? null,
        leave: r ? { id: r.id, type: r.type, half: r.half } : null,
      });
      d.setDate(d.getDate() + 1);
    }
    weeks.push(week);
  } while (d.getMonth() === month - 1);
  return weeks;
}

/** Leave days (as counted on each request) that fall in the month, split by weekend/holiday-free working days. */
export function leaveDaysInMonth(year: number, month: number, requests: LeaveRequest[]): number {
  let n = 0;
  for (const week of monthGrid(year, month, requests)) {
    for (const c of week) {
      if (c.inMonth && c.leave && !c.weekend && !c.holiday) n += c.leave.half ? 0.5 : 1;
    }
  }
  return n;
}

/** Move a { year, month } pair by `delta` months. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}
