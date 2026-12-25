import { loadVersioned, saveVersioned } from './storage';
import { parseDate } from './leaveRequests';
import { toCsv } from './exportFile';

export type ClaimStatus = 'submitted' | 'approved' | 'paid' | 'rejected';
export const CLAIM_STATUSES: { key: ClaimStatus; label: string }[] = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'approved', label: 'Approved' },
  { key: 'paid', label: 'Paid' },
  { key: 'rejected', label: 'Rejected' },
];
export const CLAIM_CATEGORIES = ['Travel', 'Meals', 'Internet / phone', 'Equipment', 'Training', 'Other'] as const;

export interface Claim {
  id: string;
  category: string;
  amount: number; // rupees, 2 decimals max
  date: string; // expense date, YYYY-MM-DD
  note: string;
  status: ClaimStatus;
  createdAt: string; // ISO
}

export const CLAIMS_KEY = 'dualmind.claims';
export const MAX_CLAIMS = 200;
export const MAX_NOTE = 200;
export const MAX_AMOUNT = 10_000_000;

export interface ClaimDraft { category: string; amount: string; date: string; note: string }

/** Parses a typed amount ("1,250.50"); null when it is not a positive number with at most 2 decimals. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n <= MAX_AMOUNT ? n : null;
}

/** Field errors keyed category | amount | date | note. Expense dates cannot be in the future. */
export function validateClaim(d: ClaimDraft, today: Date = new Date()): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!(CLAIM_CATEGORIES as readonly string[]).includes(d.category)) errors.category = 'Pick a category';
  if (parseAmount(d.amount) === null) errors.amount = 'Enter an amount above 0 (up to 2 decimals)';
  const date = parseDate(d.date);
  if (!date) errors.date = 'Pick the expense date';
  else if (date > new Date(today.getFullYear(), today.getMonth(), today.getDate())) errors.date = 'The expense date cannot be in the future';
  if (d.note.length > MAX_NOTE) errors.note = `Keep the note under ${MAX_NOTE} characters`;
  return errors;
}

export function addClaim(list: Claim[], d: ClaimDraft, now: Date = new Date()): Claim[] {
  const claim: Claim = {
    id: `CL-${now.getTime().toString(36).toUpperCase()}`,
    category: d.category, amount: parseAmount(d.amount) ?? 0, date: d.date, note: d.note.trim(),
    status: 'submitted', createdAt: now.toISOString(),
  };
  return [claim, ...list].slice(0, MAX_CLAIMS);
}

export const setClaimStatus = (list: Claim[], id: string, status: ClaimStatus): Claim[] =>
  list.map((c) => (c.id === id ? { ...c, status } : c));

export const removeClaim = (list: Claim[], id: string): Claim[] => list.filter((c) => c.id !== id);

export interface MonthTotal { month: string; total: number; pending: number; count: number } // month = YYYY-MM

/** Per-month totals by expense date, newest month first. Rejected claims are not counted; "pending" = submitted or approved. */
export function monthlyTotals(list: Claim[]): MonthTotal[] {
  const by = new Map<string, MonthTotal>();
  for (const c of list) {
    if (c.status === 'rejected') continue;
    const month = c.date.slice(0, 7);
    const row = by.get(month) ?? { month, total: 0, pending: 0, count: 0 };
    row.total = Math.round((row.total + c.amount) * 100) / 100;
    if (c.status !== 'paid') row.pending = Math.round((row.pending + c.amount) * 100) / 100;
    row.count++;
    by.set(month, row);
  }
  return [...by.values()].sort((a, b) => b.month.localeCompare(a.month));
}

export const formatRupees = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function loadClaims(): Claim[] {
  const parsed = loadVersioned<Claim[]>(CLAIMS_KEY, 1, (data) => {
    if (!Array.isArray(data)) return null;
    return data.filter((c): c is Claim => !!c && typeof c.id === 'string' && typeof c.amount === 'number' && c.amount > 0
      && !!parseDate(c.date) && CLAIM_STATUSES.some((s) => s.key === c.status))
      .map((c) => ({ ...c, category: typeof c.category === 'string' ? c.category : 'Other', note: typeof c.note === 'string' ? c.note.slice(0, MAX_NOTE) : '', createdAt: typeof c.createdAt === 'string' ? c.createdAt : '' }))
      .slice(0, MAX_CLAIMS);
  });
  return parsed.value ?? [];
}

export function saveClaims(list: Claim[]): void {
  saveVersioned(CLAIMS_KEY, 1, list);
}

/** CSV of the claim log (newest first, as listed). Amount is a plain number so spreadsheets can sum it. */
export function claimsToCsv(list: Claim[]): string {
  return toCsv([
    ['ID', 'Expense date', 'Category', 'Amount (INR)', 'Status', 'Note'],
    ...list.map((c) => [c.id, c.date, c.category, c.amount.toFixed(2), CLAIM_STATUSES.find((s) => s.key === c.status)?.label ?? c.status, c.note]),
  ]);
}
