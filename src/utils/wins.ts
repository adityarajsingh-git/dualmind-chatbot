import { loadVersioned, saveVersioned, removeStored } from './storage';
import { parseDate, toIso } from './leaveRequests';

export const WINS_KEY = 'dualmind.wins';
const VERSION = 1;
export const MAX_WINS = 200;
export const MAX_WIN_TEXT = 200;

export interface Win { id: string; date: string; text: string; impact: string }
export interface WinDraft { date: string; text: string; impact: string }

export function validateWin(d: WinDraft, today: Date = new Date()): Record<string, string> {
  const e: Record<string, string> = {};
  const date = parseDate(d.date);
  if (!date) e.date = 'Pick the date it happened';
  else if (toIso(date) > toIso(today)) e.date = 'That date is in the future';
  if (!d.text.trim()) e.text = 'Describe what you did';
  else if (d.text.trim().length > MAX_WIN_TEXT) e.text = `Keep it under ${MAX_WIN_TEXT} characters`;
  if (d.impact.trim().length > MAX_WIN_TEXT) e.impact = `Keep it under ${MAX_WIN_TEXT} characters`;
  return e;
}

/** Newest first (by date, then newest entry); the oldest fall off past the cap. */
export function addWin(list: Win[], d: WinDraft, now: number = Date.now()): Win[] {
  const win: Win = { id: `w${now}-${list.length}`, date: d.date, text: d.text.trim(), impact: d.impact.trim() };
  return [win, ...list].sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_WINS);
}

export const removeWin = (list: Win[], id: string): Win[] => list.filter((w) => w.id !== id);

/** Calendar quarter as `2026-Q4`; teams with a different financial year can still read it by month. */
export function quarterOf(date: string): string {
  const d = parseDate(date);
  return d ? `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}` : '';
}

export const quartersIn = (list: Win[]): string[] => [...new Set(list.map((w) => quarterOf(w.date)).filter(Boolean))].sort().reverse();

export const filterByQuarter = (list: Win[], quarter: string): Win[] => (quarter ? list.filter((w) => quarterOf(w.date) === quarter) : list);

export const quarterLabel = (q: string): string => (q ? q.replace('-', ' ') : 'All time');

/** Plain-text self-review: grouped by month, oldest first, so it reads as a story of the period. */
export function buildSummary(list: Win[], quarter: string): string {
  if (!list.length) return '';
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  const lines = [`Self-review notes: ${quarterLabel(quarter)}`, `${list.length} ${list.length === 1 ? 'achievement' : 'achievements'}`, ''];
  let month = '';
  for (const w of sorted) {
    const d = parseDate(w.date);
    const m = d ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : w.date;
    if (m !== month) { if (month) lines.push(''); lines.push(m); month = m; }
    lines.push(`- ${w.date}: ${w.text}${w.impact ? ` (impact: ${w.impact})` : ''}`);
  }
  return lines.join('\n') + '\n';
}

export function loadWins(): Win[] {
  return loadVersioned<Win[]>(WINS_KEY, VERSION, (d) => {
    if (!Array.isArray(d)) return null;
    return d.filter((w): w is Win => !!w && typeof w.id === 'string' && typeof w.text === 'string' && typeof w.date === 'string' && !!parseDate(w.date))
      .map((w) => ({ id: w.id, date: w.date, text: w.text.slice(0, MAX_WIN_TEXT), impact: typeof w.impact === 'string' ? w.impact.slice(0, MAX_WIN_TEXT) : '' }))
      .slice(0, MAX_WINS);
  }).value ?? [];
}

export function saveWins(list: Win[]): void {
  if (list.length) saveVersioned(WINS_KEY, VERSION, list); else removeStored(WINS_KEY);
}
