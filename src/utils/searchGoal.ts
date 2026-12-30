import type { Application } from './applications';
import { readStored, removeStored, writeStored } from './storage';
import { toIso } from './leaveRequests';

export const GOAL_KEY = 'dualmind.searchGoal';
export const MAX_GOAL = 50;
/** How far back the streak looks, so a long history stays a cheap loop. */
const MAX_WEEKS = 104;

/** Monday 00:00 (local) of the week containing d. */
export function weekStart(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/** Whole number 1..MAX_GOAL from user text, else null. */
export function parseGoal(text: string): number | null {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX_GOAL ? n : null;
}

export function loadGoal(): number | null {
  const raw = readStored(GOAL_KEY);
  return raw === null ? null : parseGoal(raw);
}
export function saveGoal(n: number | null): void {
  if (n === null) removeStored(GOAL_KEY); else writeStored(GOAL_KEY, String(n));
}

export interface GoalProgress {
  goal: number;
  /** Applications submitted since this Monday */
  thisWeek: number;
  remaining: number;
  /** Consecutive finished weeks that met the goal; this week counts too once it does */
  streak: number;
}

/** Applications per week, keyed by that week's Monday (YYYY-MM-DD). Unreadable dates are skipped. */
function weeklyCounts(apps: Application[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of apps) {
    const t = new Date(a.appliedAt);
    if (Number.isNaN(t.getTime())) continue;
    const k = toIso(weekStart(t));
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function goalProgress(apps: Application[], goal: number, now: Date = new Date()): GoalProgress {
  const counts = weeklyCounts(apps);
  const start = weekStart(now);
  const thisWeek = counts.get(toIso(start)) ?? 0;
  // The week in progress never breaks a streak, it only extends it once the goal is met.
  let streak = thisWeek >= goal ? 1 : 0;
  const cursor = new Date(start);
  for (let i = 0; i < MAX_WEEKS; i++) {
    cursor.setDate(cursor.getDate() - 7);
    if ((counts.get(toIso(cursor)) ?? 0) < goal) break;
    streak++;
  }
  return { goal, thisWeek, remaining: Math.max(0, goal - thisWeek), streak };
}
