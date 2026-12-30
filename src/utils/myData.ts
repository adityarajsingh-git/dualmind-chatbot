// Everything DualMind keeps in the browser: summary, JSON backup, restore and wipe.
// Works on raw strings, so it needs no knowledge of each feature's schema (bad data is reset by the loaders).

const BACKUP_APP = 'dualmind';
const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

export interface DataRow {
  key: string;
  label: string;
  /** Items (messages, tickets, …) when the value is a list, else null */
  count: number | null;
  bytes: number;
}

const LABELS: [RegExp, string][] = [
  [/^dualmind\.chat$/, 'Current conversation'],
  [/^dualmind\.history$/, 'Saved conversations'],
  [/^dualmind\.applications$/, 'Applications'],
  [/^dualmind\.tickets$/, 'Support tickets'],
  [/^dualmind\.lastResume$/, 'Latest resume analysis'],
  [/^dualmind\.leaveForm$/, 'Leave calculator inputs'],
  [/^dualmind\.payrollForm$/, 'Salary estimator inputs'],
  [/^dualmind\.slips$/, 'Saved salary slips'],
  [/^dualmind\.wins$/, 'Wins log'],
  [/^dualmind\.raiseCase$/, 'Raise / promotion case figures'],
  [/^dualmind\.handover$/, 'Handover tasks'],
  [/^dualmind\.workLog$/, 'Work-from-home log'],
  [/^dualmind\.leaveRequests$/, 'Leave requests'],
  [/^dualmind\.claims$/, 'Expense claims'],
  [/^dualmind\.pins$/, 'Pinned answers'],
  [/^dualmind\.exitPlan$/, 'Exit planner'],
  [/^dualmind\.probation$/, 'Probation tracker'],
  [/^dualmind\.offers$/, 'Job offers'],
  [/^dualmind\.offerDecision$/, 'Offer decision sheet'],
  [/^dualmind\.negotiation$/, 'Negotiation figures'],
  [/^dualmind\.referees$/, 'Referees'],
  [/^dualmind\.interviewPrep$/, 'Interview prep progress'],
  [/^dualmind\.interviewNotes$/, 'Interview answer notes'],
  [/^dualmind\.onboarding$/, 'New joiner checklist'],
  [/^dualmind\.shortlist$/, 'Saved roles'],
  [/^dualmind\.theme$/, 'Theme'],
  [/^dualmind\.lastBackup$/, 'Last backup date'],
  [/^dualmind\.digestOff$/, 'Today digest switch'],
  [/^dualmind\.digestDay$/, 'Today digest last shown'],
  [/^dualmind_provider$/, 'AI provider'],
  [/^dualmind_model_/, 'AI model choice'],
  [/^dualmind_key_/, 'AI API key (never exported)'],
];

const isOurs = (k: string) => k.startsWith('dualmind.') || k.startsWith('dualmind_');
/** API keys are secrets: they are shown in the summary but never written to or read from a backup. */
const isSecret = (k: string) => k.startsWith('dualmind_key_');

export function listKeys(): string[] {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && isOurs(k)) keys.push(k);
    }
    return keys.sort();
  } catch { return []; }
}

function countItems(raw: string): number | null {
  try {
    let v = JSON.parse(raw);
    if (v && typeof v === 'object' && !Array.isArray(v) && 'v' in v && 'data' in v) v = v.data; // versioned envelope
    if (Array.isArray(v)) return v.length;
    if (v && typeof v === 'object' && Array.isArray(v.messages)) return v.messages.length;
  } catch { /* plain string value */ }
  return null;
}

export function summarize(): DataRow[] {
  return listKeys().map((key) => {
    const raw = localStorage.getItem(key) ?? '';
    return {
      key,
      label: LABELS.find(([re]) => re.test(key))?.[1] ?? key,
      count: countItems(raw),
      bytes: (key.length + raw.length) * 2, // UTF-16, what the browser quota counts
    };
  });
}

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);

export const LAST_BACKUP_KEY = 'dualmind.lastBackup';
export const BACKUP_NUDGE_DAYS = 30;
/** Bookkeeping that is not the user's own data: never part of a backup, and alone it is not worth a backup nudge. */
const isBookkeeping = (k: string) => k === LAST_BACKUP_KEY || /^dualmind\.(chat|theme|digestDay|digestOff)$/.test(k) || k.startsWith('dualmind_'); // dualmind_* = AI provider, model, key

export function buildBackup(now = new Date()): string {
  const data: Record<string, string> = {};
  for (const k of listKeys()) {
    const v = localStorage.getItem(k);
    if (v !== null && !isSecret(k) && k !== LAST_BACKUP_KEY) data[k] = v;
  }
  return JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data }, null, 2);
}

export type ParsedBackup = { ok: true; entries: Record<string, string> } | { ok: false; error: string };

export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'That file is too large to be a DualMind backup.' };
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { return { ok: false, error: 'That file is not valid JSON.' }; }
  const o = obj as { app?: unknown; version?: unknown; data?: unknown } | null;
  if (!o || o.app !== BACKUP_APP || typeof o.data !== 'object' || o.data === null || Array.isArray(o.data)) {
    return { ok: false, error: 'That file is not a DualMind backup.' };
  }
  if (o.version !== BACKUP_VERSION) return { ok: false, error: 'This backup was made by an unsupported version.' };
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(o.data)) {
    if (typeof v !== 'string' || !isOurs(k) || isSecret(k)) continue; // foreign keys and secrets are ignored, never written
    entries[k] = v;
  }
  if (Object.keys(entries).length === 0) return { ok: false, error: 'The backup contains no data to restore.' };
  return { ok: true, entries };
}

/**
 * Replaces all non-secret DualMind data with the backup's entries. All-or-nothing: if storage refuses a write,
 * the previous data is put back and false is returned.
 */
export function restoreBackup(entries: Record<string, string>): boolean {
  const before: Record<string, string> = {};
  for (const k of listKeys()) {
    const v = localStorage.getItem(k);
    if (v !== null && !isSecret(k)) before[k] = v;
  }
  try {
    for (const k of Object.keys(before)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    return true;
  } catch {
    try {
      for (const k of listKeys()) if (!isSecret(k)) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(before)) localStorage.setItem(k, v);
    } catch { /* storage is blocked entirely: nothing more can be done */ }
    return false;
  }
}

export function wipeAll(): void {
  for (const k of listKeys()) {
    try { localStorage.removeItem(k); } catch { /* storage blocked */ }
  }
}

export const OLD_DAYS = 30;

/** Dated lists: which field holds the item's date. Pinned saved chats are never "old". */
const DATED: { key: string; field: string; label: string }[] = [
  { key: 'dualmind.tickets', field: 'createdAt', label: 'support tickets' },
  { key: 'dualmind.applications', field: 'appliedAt', label: 'applications' },
  { key: 'dualmind.history', field: 'savedAt', label: 'saved conversations' },
];

type Dated = Record<string, unknown>;

function splitOld(raw: string, field: string, now: Date): { kept: unknown[]; old: number; wrap: (kept: unknown[]) => string } | null {
  try {
    const parsed = JSON.parse(raw);
    const envelope = parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'v' in parsed && Array.isArray(parsed.data);
    const items: unknown[] = envelope ? parsed.data : parsed;
    if (!Array.isArray(items)) return null;
    const cutoff = now.getTime() - OLD_DAYS * 86_400_000;
    const isOld = (i: unknown) => {
      const d = (i as Dated | null)?.[field];
      return typeof d === 'string' && new Date(d).getTime() < cutoff && !(i as Dated).pinned; // bad dates are kept, never guessed
    };
    return { kept: items.filter((i) => !isOld(i)), old: items.filter(isOld).length, wrap: (kept) => JSON.stringify(envelope ? { ...parsed, data: kept } : kept) };
  } catch { return null; }
}

export interface OldItems { key: string; label: string; count: number }

/** What "Delete old items" would remove: items older than 30 days, per list. */
export function findOld(now = new Date()): OldItems[] {
  const out: OldItems[] = [];
  for (const { key, field, label } of DATED) {
    const raw = localStorage.getItem(key);
    const r = raw === null ? null : splitOld(raw, field, now);
    if (r && r.old > 0) out.push({ key, label, count: r.old });
  }
  return out;
}

/** Removes items older than 30 days from tickets, applications and unpinned saved chats. Returns how many went. */
export function deleteOld(now = new Date()): number {
  let removed = 0;
  for (const { key, field } of DATED) {
    const raw = localStorage.getItem(key);
    const r = raw === null ? null : splitOld(raw, field, now);
    if (!r || r.old === 0) continue;
    try { localStorage.setItem(key, r.wrap(r.kept)); removed += r.old; } catch { /* storage blocked: nothing removed */ }
  }
  return removed;
}

/** Called when a backup file was handed to the user. */
export function markBackupDone(now = new Date()): void {
  try { localStorage.setItem(LAST_BACKUP_KEY, now.toISOString()); } catch { /* storage blocked */ }
}

export interface BackupStatus { due: boolean; daysSince: number | null }

/** A nudge is due when there is user data (an empty list does not count) and no backup in the last 30 days (never backed up counts as due). */
export function backupStatus(now = new Date()): BackupStatus {
  if (!listKeys().some((k) => !isBookkeeping(k) && countItems(localStorage.getItem(k) ?? '') !== 0)) return { due: false, daysSince: null };
  let last: number | null = null;
  try {
    const t = new Date(localStorage.getItem(LAST_BACKUP_KEY) ?? '').getTime();
    last = Number.isNaN(t) ? null : t;
  } catch { /* storage blocked */ }
  if (last === null) return { due: true, daysSince: null };
  const daysSince = Math.floor((now.getTime() - last) / 86_400_000);
  return { due: daysSince >= BACKUP_NUDGE_DAYS, daysSince };
}
