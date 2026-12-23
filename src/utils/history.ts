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
