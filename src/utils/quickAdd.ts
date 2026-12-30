import { addClaim, formatRupees, loadClaims, parseAmount, removeClaim, saveClaims, validateClaim } from './claims';
import { toIso } from './leaveRequests';
import { addWin, loadWins, removeWin, saveWins, validateWin } from './wins';

export type QuickAdd =
  | { kind: 'win'; text: string }
  | { kind: 'expense'; amount: string; category: string; note: string };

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
