import type { SlipKind, SlipResult } from './slipExplainer';
import { formatInr } from './payroll';
import { loadVersioned, saveVersioned, removeStored } from './storage';

export const SLIPS_KEY = 'dualmind.slips';
const VERSION = 1;
export const MAX_SLIPS = 12;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export interface SavedSlipLine { name: string; amount: number; kind: 'earning' | 'deduction' }
export interface SavedSlip { month: string; lines: SavedSlipLine[]; net: number }

const round2 = (n: number) => Math.round(n * 100) / 100;

export const monthLabel = (m: string) =>
  new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

/** Keeps pay and deduction lines only: "info" and unknown lines are not counted in net pay, so they are not compared. */
export function toSavedSlip(month: string, r: SlipResult): SavedSlip | null {
  if (!MONTH.test(month)) return null;
  const lines = r.lines.filter((l): l is typeof l & { kind: 'earning' | 'deduction' } => l.kind === 'earning' || l.kind === 'deduction')
    .map(l => ({ name: l.name, amount: l.amount, kind: l.kind }));
  return lines.length ? { month, lines, net: r.computedNet } : null;
}

export function loadSlips(): SavedSlip[] {
  return loadVersioned<SavedSlip[]>(SLIPS_KEY, VERSION, d => {
    if (!Array.isArray(d)) return null;
    return d.filter((s): s is SavedSlip => !!s && typeof s.month === 'string' && MONTH.test(s.month) && typeof s.net === 'number' && Array.isArray(s.lines))
      .map(s => ({ ...s, lines: s.lines.filter(l => l && typeof l.name === 'string' && Number.isFinite(l.amount) && (l.kind === 'earning' || l.kind === 'deduction')) }));
  }).value ?? [];
}

/** Newest month first. Saving the same month again replaces it; the oldest months fall off past the cap. */
export function addSlip(list: SavedSlip[], slip: SavedSlip): SavedSlip[] {
  return [slip, ...list.filter(s => s.month !== slip.month)].sort((a, b) => b.month.localeCompare(a.month)).slice(0, MAX_SLIPS);
}

export const removeSlip = (list: SavedSlip[], month: string): SavedSlip[] => list.filter(s => s.month !== month);

export function saveSlips(list: SavedSlip[]): void {
  if (list.length) saveVersioned(SLIPS_KEY, VERSION, list); else removeStored(SLIPS_KEY);
}

export interface SlipChange { name: string; kind: SlipKind; before: number; after: number; delta: number; text: string }
export interface SlipComparison { from: string; to: string; changes: SlipChange[]; netBefore: number; netAfter: number; netDelta: number }

function describe(name: string, before: number, after: number): string {
  if (before === 0) return `${name} is new this month: ${formatInr(after)}`;
  if (after === 0) return `${name} (${formatInr(before)}) is not on the later slip`;
  return `${name} went ${after > before ? 'up' : 'down'} by ${formatInr(Math.abs(round2(after - before)))} (${formatInr(before)} to ${formatInr(after)})`;
}

/** What changed from the earlier slip to the later one. Lines with the same friendly name are matched; unchanged lines are left out. */
export function compareSlips(earlier: SavedSlip, later: SavedSlip): SlipComparison {
  const sum = (s: SavedSlip, name: string, kind: string) => round2(s.lines.filter(l => l.name === name && l.kind === kind).reduce((t, l) => t + l.amount, 0));
  const keys = new Map<string, 'earning' | 'deduction'>();
  for (const l of [...earlier.lines, ...later.lines]) keys.set(`${l.kind}|${l.name}`, l.kind);
  const changes: SlipChange[] = [];
  for (const [k, kind] of keys) {
    const name = k.slice(k.indexOf('|') + 1);
    const before = sum(earlier, name, kind), after = sum(later, name, kind);
    if (before === after) continue;
    changes.push({ name, kind, before, after, delta: round2(after - before), text: describe(name, before, after) });
  }
  // Biggest money movement first, so the likely reason for a net-pay change is on top.
  changes.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { from: earlier.month, to: later.month, changes, netBefore: earlier.net, netAfter: later.net, netDelta: round2(later.net - earlier.net) };
}
