import { addClaim, formatRupees, loadClaims, parseAmount, removeClaim, saveClaims, validateClaim } from './claims';
import { addTask, loadHandover, removeTask, saveHandover, validateTask } from './handover';
import type { LeaveKey } from './leaveBalance';
import { addLeaveRequest, loadLeaveRequests, parseDate, saveLeaveRequests, toIso, validateLeaveRequest } from './leaveRequests';
import { loadWorkLog, logDay, removeDay, saveWorkLog, validateDay } from './workLog';
import { addWin, loadWins, removeWin, saveWins, validateWin } from './wins';

export type QuickAdd =
  | { kind: 'win'; text: string }
  | { kind: 'expense'; amount: string; category: string; note: string }
  | { kind: 'wfh'; when: 'today' | 'yesterday'; hours: string }
  | { kind: 'task'; title: string; owner: string }
  | { kind: 'leave'; type: LeaveKey; from: string; to: string };

export interface QuickAddResult { reply: string; undo: (() => void) | null }

const CATEGORY_WORDS: [string, RegExp][] = [
  ['Travel', /\b(cab|taxi|uber|ola|flight|train|bus|metro|fuel|petrol|toll|parking|hotel)\b/i],
  ['Meals', /\b(lunch|dinner|breakfast|meal|meals|food|snacks?|coffee|tea)\b/i],
  ['Internet / phone', /\b(internet|wifi|broadband|phone|mobile|recharge|data)\b/i],
  ['Equipment', /\b(laptop|mouse|keyboard|monitor|headset|charger|cable|chair|desk)\b/i],
  ['Training', /\b(course|training|udemy|coursera|workshop|certification|exam|book)\b/i],
];

export const guessCategory = (note: string): string => CATEGORY_WORDS.find(([, re]) => re.test(note))?.[0] ?? 'Other';

const WIN_RE = /^(?:(?:please\s+)?(?:log|add|save|record)\s+(?:a\s+|my\s+)?win|win)\s*[:\-–]\s*(.+)$/i;
const EXPENSE_RE = /^(?:(?:please\s+)?(?:log|add|save|record)\s+(?:an?\s+)?(?:expense|claim))\s*(?:of\s+)?(?:₹|rs\.?\s*|inr\s*)?([\d,]+(?:\.\d+)?)\s*(?:rupees|rs|inr)?\s*(.*)$/i;

const WFH_RE = /^(log\s+|i\s+)?(?:wfh|work(?:ed|ing)? from home)(?:\s+(today|yesterday))?(?:\s+(\d+(?:\.\d)?)\s*(?:h|hrs?|hours?))?$/i;
const TASK_RE = /^(?:add\s+)?(?:a\s+)?(?:handover\s+)?task\s*[:\-–]\s*(.+)$/i;
const LEAVE_RE = /^(?:request|apply(?:\s+for)?|take|add)\s+(?:a\s+)?(?:(earned|casual|sick)\s+)?leave\s+(?:on\s+|for\s+)?(tomorrow|\d{4}-\d{2}-\d{2})(?:\s+(?:to|until|-)\s+(\d{4}-\d{2}-\d{2}))?$/i;

/** "log a win: shipped X" or "add expense 450 cab"; anything else returns null and goes to the normal chat engine. */
export function parseQuickAdd(input: string): QuickAdd | null {
  const t = input.trim().replace(/\s+/g, ' ');
  const win = WIN_RE.exec(t);
  if (win) return { kind: 'win', text: win[1].trim() };
  const ex = EXPENSE_RE.exec(t);
  if (ex) {
    const note = ex[2].replace(/^(?:for|on|-|:)\s+/i, '').trim();
    return { kind: 'expense', amount: ex[1], category: guessCategory(note), note };
  }
  const wfh = WFH_RE.exec(t);
  // a bare "wfh" is a question about the policy, not an entry
  if (wfh && (wfh[1] || wfh[2] || wfh[3])) return { kind: 'wfh', when: wfh[2]?.toLowerCase() === 'yesterday' ? 'yesterday' : 'today', hours: wfh[3] ?? '8' };
  const task = TASK_RE.exec(t);
  if (task) {
    const body = task[1].trim();
    const at = body.toLowerCase().lastIndexOf(' to ');
    return at > 0 ? { kind: 'task', title: body.slice(0, at).trim(), owner: body.slice(at + 4).trim() } : { kind: 'task', title: body, owner: '' };
  }
  const lv = LEAVE_RE.exec(t);
  if (lv) {
    // "tomorrow" is resolved when the entry runs, so keep it as a marker date here
    return { kind: 'leave', type: (lv[1]?.toLowerCase() ?? 'casual') as LeaveKey, from: lv[2].toLowerCase(), to: lv[3] ?? '' };
  }
  return null;
}

/** Validates and saves the entry in the matching tool; on bad input nothing is saved and the reply says why. */
export function runQuickAdd(q: QuickAdd, today: Date = new Date()): QuickAddResult {
  const date = toIso(today);
  if (q.kind === 'win') {
    const draft = { date, text: q.text, impact: '' };
    const errors = validateWin(draft, today);
    if (errors.text) return { reply: `I did not save that win: ${errors.text.toLowerCase()}.`, undo: null };
    const before = loadWins();
    const after = addWin(before, draft);
    const added = after.find((w) => !before.some((b) => b.id === w.id));
    saveWins(after);
    return {
      reply: `🏆 Saved to your **Wins log** (${date}): "${draft.text}". Open the Wins log to add the impact.`,
      undo: () => saveWins(removeWin(loadWins(), added?.id ?? '')),
    };
  }
  if (q.kind === 'wfh') {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (q.when === 'yesterday' ? 1 : 0));
    const draft = { date: toIso(day), place: 'wfh' as const, hours: q.hours };
    const errors = validateDay(draft, today);
    if (errors.hours) return { reply: `I did not save that day: ${errors.hours.charAt(0).toLowerCase()}${errors.hours.slice(1)}.`, undo: null };
    const log = loadWorkLog();
    const prev = log.days.find((d) => d.date === draft.date);
    saveWorkLog(logDay(log, draft));
    return {
      reply: `🏠 Logged **work from home** for ${draft.date} (${q.hours} h) in the Work-from-home log.${prev ? ' It replaced your earlier entry for that day.' : ''}`,
      undo: () => {
        const cur = loadWorkLog();
        saveWorkLog(prev ? logDay(cur, { date: prev.date, place: prev.place, hours: String(prev.hours) }) : removeDay(cur, draft.date));
      },
    };
  }
  if (q.kind === 'task') {
    const draft = { title: q.title, owner: q.owner, due: '' };
    const errors = validateTask(draft, today);
    if (errors.owner && !q.owner) return { reply: 'Who takes this task over? Say it like "task: send the vendor keys to Sam".', undo: null };
    const first = errors.title ?? errors.owner;
    if (first) return { reply: `I did not save that task: ${first.charAt(0).toLowerCase()}${first.slice(1)}.`, undo: null };
    const before = loadHandover();
    const after = addTask(before, draft);
    const added = after.find((t) => !before.some((b) => b.id === t.id));
    if (!added) return { reply: 'Your handover list is full, so I did not save that task.', undo: null };
    saveHandover(after);
    return { reply: `📦 Added to the **Handover tracker**: "${draft.title}" → ${draft.owner.trim()} (no due date yet).`, undo: () => saveHandover(removeTask(loadHandover(), added.id)) };
  }
  if (q.kind === 'leave') {
    const from = q.from === 'tomorrow' ? toIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)) : q.from;
    const to = q.to || from;
    if (!parseDate(from)) return { reply: 'I did not save that leave: that is not a real date. Use YYYY-MM-DD or "tomorrow".', undo: null };
    const draft = { type: q.type, from, to, half: false, reason: '' };
    const list = loadLeaveRequests();
    const errors = validateLeaveRequest(draft, list, today);
    const first = errors.from ?? errors.to ?? errors.overlap;
    if (first) return { reply: `I did not request that leave: ${first.charAt(0).toLowerCase()}${first.slice(1)}.`, undo: null };
    const after = addLeaveRequest(list, draft, today);
    const added = after[0];
    saveLeaveRequests(after);
    return {
      reply: `🌴 Leave request saved: ${q.type} leave ${from === to ? from : `${from} to ${to}`} (${added.days} working ${added.days === 1 ? 'day' : 'days'}). It is a personal record, not sent to HR.`,
      undo: () => saveLeaveRequests(loadLeaveRequests().filter((r) => r.id !== added.id)),
    };
  }
  const draft = { category: q.category, amount: q.amount, date, note: q.note };
  const errors = validateClaim(draft, today);
  const first = errors.amount ?? errors.note;
  if (first) return { reply: `I did not save that expense: ${first.charAt(0).toLowerCase()}${first.slice(1)}.`, undo: null };
  const after = addClaim(loadClaims(), draft, today);
  const added = after[0];
  saveClaims(after);
  return {
    reply: `🧾 Saved to **Expense claims**: ${formatRupees(parseAmount(q.amount) ?? 0)} · ${q.category}${q.note ? ` · ${q.note}` : ''} (${date}, status Submitted). Open Expense claims to change the status.`,
    undo: () => saveClaims(removeClaim(loadClaims(), added.id)),
  };
}
