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
  [/^dualmind\.interviewPrep$/, 'Interview prep progress'],
  [/^dualmind\.theme$/, 'Theme'],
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

export function buildBackup(now = new Date()): string {
  const data: Record<string, string> = {};
  for (const k of listKeys()) {
    const v = localStorage.getItem(k);
    if (v !== null && !isSecret(k)) data[k] = v;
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

/** Replaces all non-secret DualMind data with the backup's entries. Returns false if storage refused a write. */
export function restoreBackup(entries: Record<string, string>): boolean {
  try {
    for (const k of listKeys()) if (!isSecret(k)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    return true;
  } catch { return false; }
}

export function wipeAll(): void {
  for (const k of listKeys()) {
    try { localStorage.removeItem(k); } catch { /* storage blocked */ }
  }
}
