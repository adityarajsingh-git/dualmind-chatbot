import type { ChatMode, Message } from '../types';
import { loadVersioned, saveVersioned } from './storage';
import { parseChat, parseMeta, MAX_NAME, type ChatMeta } from './savedChat';

export const HISTORY_KEY = 'dualmind.history';
export const HISTORY_VERSION = 1;
export const MAX_HISTORY = 20;
export const MAX_PINNED = 10; // pinned chats are exempt from the cap, so they need their own bound

export interface HistoryEntry extends ChatMeta {
  id: string; // id of the first message: stable for one conversation, so re-archiving replaces instead of duplicating
  mode: ChatMode;
  messages: Message[];
  savedAt: string; // ISO date
}

function parseHistory(data: unknown): HistoryEntry[] | null {
  if (!Array.isArray(data)) return null;
  const out: HistoryEntry[] = [];
  for (const e of data) {
    const chat = parseChat(e);
    const savedAt = (e as { savedAt?: unknown })?.savedAt;
    if (!chat || !chat.messages.length || typeof savedAt !== 'string' || Number.isNaN(new Date(savedAt).getTime())) continue;
    out.push({ id: chat.messages[0].id, mode: chat.mode, messages: chat.messages, savedAt, ...parseMeta(chat) });
  }
  return out;
}

export const loadHistory = (): HistoryEntry[] => loadVersioned(HISTORY_KEY, HISTORY_VERSION, parseHistory).value ?? [];

export function persistHistory(list: HistoryEntry[]): void {
  saveVersioned(HISTORY_KEY, HISTORY_VERSION, list.map((e) => ({ mode: e.mode, messages: e.messages, savedAt: e.savedAt, name: e.name, pinned: e.pinned })));
}

/** Only conversations where the user actually asked something are worth keeping. */
export const isWorthKeeping = (messages: Message[]): boolean => messages.some((m) => m.sender === 'user');

/** Pinned chats first, then newest first (list order is already newest first, and the sort is stable). */
const pinnedFirst = (list: HistoryEntry[]): HistoryEntry[] => [...list.filter((e) => e.pinned), ...list.filter((e) => !e.pinned)];

/** Over the cap the oldest unpinned chats go; pinned ones are only removed by the user. */
function cap(list: HistoryEntry[]): HistoryEntry[] {
  let extra = list.length - MAX_HISTORY;
  const out = [...list];
  for (let i = out.length - 1; i >= 0 && extra > 0; i--) if (!out[i].pinned) { out.splice(i, 1); extra--; }
  return out;
}

/** Pinned first, then newest first, capped; an entry for the same conversation is replaced. Returns the list unchanged if there is nothing to keep. `meta` is the name/pin the conversation carries while it is on screen. */
export function archiveChat(list: HistoryEntry[], mode: ChatMode | null, messages: Message[], meta: ChatMeta = {}, now = new Date()): HistoryEntry[] {
  if (!mode || !isWorthKeeping(messages)) return list;
  const entry: HistoryEntry = { id: messages[0].id, mode, messages, savedAt: now.toISOString(), ...parseMeta(meta) };
  return cap(pinnedFirst([entry, ...list.filter((e) => e.id !== entry.id)]));
}

/** Empty or blank name clears the custom name (the title falls back to the first question). */
export const renameEntry = (list: HistoryEntry[], id: string, name: string): HistoryEntry[] =>
  list.map((e) => (e.id === id ? { ...e, name: name.trim().slice(0, MAX_NAME) || undefined } : e));

/** Unpinning always works; pinning is ignored once MAX_PINNED are pinned. */
export const togglePin = (list: HistoryEntry[], id: string): HistoryEntry[] =>
  pinnedFirst(list.map((e) => (e.id === id && (e.pinned || list.filter((x) => x.pinned).length < MAX_PINNED) ? { ...e, pinned: e.pinned ? undefined : true } : e)));

/** Case-insensitive match on the name and every message; blank query keeps everything. */
export function searchEntries(list: HistoryEntry[], query: string): HistoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter((e) => entryTitle(e).toLowerCase().includes(q) || e.messages.some((m) => m.content.toLowerCase().includes(q)));
}

export const removeEntry = (list: HistoryEntry[], id: string): HistoryEntry[] => list.filter((e) => e.id !== id);

/** The user's own name if set, otherwise the first thing they asked, shortened for the list. */
export function entryTitle(e: HistoryEntry): string {
  if (e.name) return e.name;
  const first = e.messages.find((m) => m.sender === 'user')?.content.trim() ?? '';
  return first.length > 70 ? first.slice(0, 70) + '…' : first || 'Conversation';
}

export const EXPORT_FORMAT = 'dualmind-chat';
export const MAX_IMPORT_BYTES = 2_000_000;

export const exportFileName = (e: HistoryEntry): string =>
  `dualmind-chat-${(entryTitle(e).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'conversation')}.json`;

/** One conversation as a self-describing JSON document (name and pin are not exported; the importer starts them fresh). */
export const exportEntryJson = (e: HistoryEntry): string =>
  JSON.stringify({ format: EXPORT_FORMAT, version: 1, mode: e.mode, name: e.name, savedAt: e.savedAt, messages: e.messages }, null, 2);

/** Add an exported conversation to the list. Same conversation (same first message id) replaces the saved copy. Never throws; bad files come back as `error`. */
export function importEntry(list: HistoryEntry[], text: string, now = new Date()): { list: HistoryEntry[]; error?: string; title?: string } {
  if (text.length > MAX_IMPORT_BYTES) return { list, error: 'That file is too large to be a DualMind chat.' };
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { list, error: 'That file is not valid JSON.' }; }
  if ((data as { format?: unknown } | null)?.format !== EXPORT_FORMAT) return { list, error: 'That is not a DualMind chat export.' };
  const chat = parseChat(data);
  if (!chat || !isWorthKeeping(chat.messages)) return { list, error: 'That chat has no messages to import.' };
  const next = archiveChat(list, chat.mode, chat.messages, { name: chat.name }, now);
  const added = next.find((e) => e.id === chat.messages[0].id);
  return { list: next, title: added ? entryTitle(added) : undefined };
}
