import { loadVersioned, saveVersioned, removeStored } from './storage';
import { parseDate, toIso } from './leaveRequests';
import { daysUntil } from './holidays';

export const HANDOVER_KEY = 'dualmind.handover';
const VERSION = 1;
export const MAX_TASKS = 60;
export const MAX_TEXT = 120;
/** A task due within this many days is flagged "due soon". */
export const SOON_DAYS = 3;

export interface HandoverTask { id: string; title: string; owner: string; due: string; done: boolean }
export interface HandoverDraft { title: string; owner: string; due: string }
export type TaskState = 'done' | 'overdue' | 'soon' | 'later' | 'undated';

export function validateTask(d: HandoverDraft, today: Date = new Date()): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.title.trim()) e.title = 'Describe the task';
  else if (d.title.trim().length > MAX_TEXT) e.title = `Keep it under ${MAX_TEXT} characters`;
  if (!d.owner.trim()) e.owner = 'Who takes it over?';
  else if (d.owner.trim().length > 60) e.owner = 'Keep the name under 60 characters';
  if (d.due) {
    const p = parseDate(d.due);
    if (!p) e.due = 'Pick a valid date';
    else if (toIso(p) < toIso(today)) e.due = 'That date has already passed';
  }
  return e;
}

export function addTask(list: HandoverTask[], d: HandoverDraft, now: number = Date.now()): HandoverTask[] {
  const t: HandoverTask = { id: `h${now}-${list.length}`, title: d.title.trim(), owner: d.owner.trim(), due: d.due, done: false };
  return [...list, t].slice(0, MAX_TASKS);
}

export const toggleTask = (list: HandoverTask[], id: string): HandoverTask[] => list.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
export const removeTask = (list: HandoverTask[], id: string): HandoverTask[] => list.filter((t) => t.id !== id);

export function taskState(t: HandoverTask, today: Date = new Date()): TaskState {
  if (t.done) return 'done';
  if (!t.due) return 'undated';
  const n = daysUntil(t.due, today);
  return n < 0 ? 'overdue' : n <= SOON_DAYS ? 'soon' : 'later';
}

const RANK: Record<TaskState, number> = { overdue: 0, soon: 1, later: 2, undated: 3, done: 4 };

/** Most urgent first: overdue, due soon, later (by date), undated, then finished. */
export function sortTasks(list: HandoverTask[], today: Date = new Date()): HandoverTask[] {
  return [...list].sort((a, b) => RANK[taskState(a, today)] - RANK[taskState(b, today)] || (a.due || '9').localeCompare(b.due || '9'));
}

export interface HandoverSummary { total: number; done: number; overdue: number; soon: number; percent: number }

export function summarize(list: HandoverTask[], today: Date = new Date()): HandoverSummary {
  const states = list.map((t) => taskState(t, today));
  const done = states.filter((s) => s === 'done').length;
  return {
    total: list.length, done,
    overdue: states.filter((s) => s === 'overdue').length,
    soon: states.filter((s) => s === 'soon').length,
    percent: list.length ? Math.round((done / list.length) * 100) : 0,
  };
}

/** Plain-text handover note grouped by person taking over, for sharing with the manager. */
export function buildHandoverText(list: HandoverTask[], today: Date = new Date()): string {
  if (!list.length) return '';
  const s = summarize(list, today);
  const lines = ['Handover plan', `${s.done} of ${s.total} tasks done`, ''];
  const owners = [...new Set(sortTasks(list, today).map((t) => t.owner))];
  for (const o of owners) {
    lines.push(o);
    for (const t of sortTasks(list, today).filter((x) => x.owner === o)) {
      lines.push(`- [${t.done ? 'x' : ' '}] ${t.title}${t.due ? ` (due ${t.due})` : ''}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function loadHandover(): HandoverTask[] {
  return loadVersioned<HandoverTask[]>(HANDOVER_KEY, VERSION, (d) => {
    if (!Array.isArray(d)) return null;
    return d.filter((t): t is HandoverTask => !!t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.owner === 'string')
      .map((t) => ({ id: t.id, title: t.title.slice(0, MAX_TEXT), owner: t.owner.slice(0, 60), due: typeof t.due === 'string' && parseDate(t.due) ? t.due : '', done: t.done === true }))
      .slice(0, MAX_TASKS);
  }).value ?? [];
}

export function saveHandover(list: HandoverTask[]): void {
  if (list.length) saveVersioned(HANDOVER_KEY, VERSION, list); else removeStored(HANDOVER_KEY);
}
