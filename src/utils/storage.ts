// Safe localStorage access: every call swallows blocked/full/corrupt storage so the app never crashes on it.

export function readStored(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writeStored(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage full or blocked: state stays in memory */ }
}
export function removeStored(key: string): void {
  try { localStorage.removeItem(key); } catch { /* storage blocked */ }
}

export interface Loaded<T> {
  value: T | null;
  /** True when stored data existed but was unusable (corrupt or from an unknown version) and was cleared */
  reset: boolean;
}

/**
 * Load `{ v, data }` saved by `saveVersioned`. `parse` validates/migrates the payload and returns null if unusable.
 * Data saved before versioning existed (no `v` field) is passed to `parse` as-is, so old saves migrate silently.
 * Anything unusable is removed, so one bad entry cannot break every later load.
 */
export function loadVersioned<T>(key: string, version: number, parse: (data: unknown) => T | null): Loaded<T> {
  const raw = readStored(key);
  if (raw === null) return { value: null, reset: false };
  try {
    const obj = JSON.parse(raw);
    const versioned = obj && typeof obj === 'object' && 'v' in obj;
    if (versioned && obj.v !== version) throw new Error('unknown version');
    const value = parse(versioned ? obj.data : obj);
    if (value !== null) return { value, reset: false };
  } catch { /* fall through to reset */ }
  removeStored(key);
  return { value: null, reset: true };
}

export function saveVersioned(key: string, version: number, data: unknown): void {
  writeStored(key, JSON.stringify({ v: version, data }));
}
