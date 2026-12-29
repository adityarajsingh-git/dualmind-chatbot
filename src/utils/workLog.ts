import { loadVersioned, saveVersioned, removeStored } from './storage';
import { parseDate, toIso } from './leaveRequests';
import { toCsv } from './exportFile';

export const WORKLOG_KEY = 'dualmind.workLog';
const VERSION = 1;
export const MAX_DAYS = 400;
export const MAX_HOURS = 16;

export type WorkPlace = 'office' | 'wfh' | 'field';
export const PLACES: { key: WorkPlace; label: string }[] = [
  { key: 'office', label: 'Office' }, { key: 'wfh', label: 'Work from home' }, { key: 'field', label: 'Field / client site' },
];

export interface WorkDay { date: string; place: WorkPlace; hours: number }
export interface WorkLog { days: WorkDay[]; /** Monthly work-from-home allowance in days; 0 = no limit */ wfhLimit: number }
export interface WorkDraft { date: string; place: WorkPlace; hours: string }

export const EMPTY_LOG: WorkLog = { days: [], wfhLimit: 0 };

export function validateDay(d: WorkDraft, today: Date = new Date()): Record<string, string> {
  const e: Record<string, string> = {};
  const date = parseDate(d.date);
  if (!date) e.date = 'Pick the date';
  else if (toIso(date) > toIso(today)) e.date = 'That date is in the future';
  const h = Number(d.hours);
  if (!d.hours.trim() || Number.isNaN(h)) e.hours = 'Enter the hours worked, e.g. 8';
  else if (h <= 0 || h > MAX_HOURS) e.hours = `Hours must be between 0.5 and ${MAX_HOURS}`;
  else if (h * 2 !== Math.round(h * 2)) e.hours = 'Use steps of half an hour';
  return e;
}

/** One entry per date: logging a date again replaces it. Newest first, capped. */
export function logDay(log: WorkLog, d: WorkDraft): WorkLog {
  const day: WorkDay = { date: d.date, place: d.place, hours: Number(d.hours) };
  const days = [day, ...log.days.filter((x) => x.date !== d.date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_DAYS);
  return { ...log, days };
}

export const removeDay = (log: WorkLog, date: string): WorkLog => ({ ...log, days: log.days.filter((d) => d.date !== date) });

export function setLimit(log: WorkLog, raw: string): WorkLog {
  const n = Math.floor(Number(raw));
  return { ...log, wfhLimit: Number.isFinite(n) && n > 0 ? Math.min(n, 31) : 0 };
}

export const monthOf = (date: string): string => date.slice(0, 7);
export const monthsIn = (log: WorkLog): string[] => [...new Set(log.days.map((d) => monthOf(d.date)))].sort().reverse();
export const monthLabel = (m: string): string => {
  const d = parseDate(`${m}-01`);
  return d ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : m;
};

export interface MonthSummary { days: number; hours: number; avgHours: number; byPlace: Record<WorkPlace, number>; wfhOver: number }

export function summarizeMonth(log: WorkLog, month: string): MonthSummary {
  const days = log.days.filter((d) => monthOf(d.date) === month);
  const byPlace: Record<WorkPlace, number> = { office: 0, wfh: 0, field: 0 };
  let hours = 0;
  for (const d of days) { byPlace[d.place]++; hours += d.hours; }
  return {
    days: days.length, hours, avgHours: days.length ? Math.round((hours / days.length) * 10) / 10 : 0, byPlace,
    wfhOver: log.wfhLimit > 0 ? Math.max(0, byPlace.wfh - log.wfhLimit) : 0,
  };
}

/** CSV of one month (or all months when `month` is empty), oldest first. */
export function workLogCsv(log: WorkLog, month: string): string {
  const rows = log.days.filter((d) => !month || monthOf(d.date) === month).sort((a, b) => a.date.localeCompare(b.date));
  return toCsv([['Date', 'Place', 'Hours'], ...rows.map((d) => [d.date, PLACES.find((p) => p.key === d.place)!.label, d.hours])]);
}

export function loadWorkLog(): WorkLog {
  return loadVersioned<WorkLog>(WORKLOG_KEY, VERSION, (d) => {
    const o = d as { days?: unknown; wfhLimit?: unknown } | null;
    if (!o || !Array.isArray(o.days)) return null;
    const days = o.days.filter((x): x is WorkDay => !!x && !!parseDate(x.date) && PLACES.some((p) => p.key === x.place) && typeof x.hours === 'number' && x.hours > 0 && x.hours <= MAX_HOURS)
      .map((x) => ({ date: x.date, place: x.place, hours: x.hours })).slice(0, MAX_DAYS);
    return { days, wfhLimit: typeof o.wfhLimit === 'number' && o.wfhLimit > 0 && o.wfhLimit <= 31 ? Math.floor(o.wfhLimit) : 0 };
  }).value ?? EMPTY_LOG;
}

export function saveWorkLog(log: WorkLog): void {
  if (log.days.length || log.wfhLimit) saveVersioned(WORKLOG_KEY, VERSION, log); else removeStored(WORKLOG_KEY);
}
