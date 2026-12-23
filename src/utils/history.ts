import type { ChatMode, Message } from '../types';
import { loadVersioned, saveVersioned } from './storage';
import { parseChat } from './savedChat';

export const HISTORY_KEY = 'dualmind.history';
export const HISTORY_VERSION = 1;
export const MAX_HISTORY = 20;

export interface HistoryEntry {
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
    out.push({ id: chat.messages[0].id, mode: chat.mode, messages: chat.messages, savedAt });
  }
  return out;
}

export const loadHistory = (): HistoryEntry[] => loadVersioned(HISTORY_KEY, HISTORY_VERSION, parseHistory).value ?? [];

export function persistHistory(list: HistoryEntry[]): void {
  saveVersioned(HISTORY_KEY, HISTORY_VERSION, list.map((e) => ({ mode: e.mode, messages: e.messages, savedAt: e.savedAt })));
}

/** Only conversations where the user actually asked something are worth keeping. */
export const isWorthKeeping = (messages: Message[]): boolean => messages.some((m) => m.sender === 'user');

/** Newest first, capped; an entry for the same conversation is replaced. Returns the list unchanged if there is nothing to keep. */
export function archiveChat(list: HistoryEntry[], mode: ChatMode | null, messages: Message[], now = new Date()): HistoryEntry[] {
  if (!mode || !isWorthKeeping(messages)) return list;
  const entry: HistoryEntry = { id: messages[0].id, mode, messages, savedAt: now.toISOString() };
  return [entry, ...list.filter((e) => e.id !== entry.id)].slice(0, MAX_HISTORY);
}

export const removeEntry = (list: HistoryEntry[], id: string): HistoryEntry[] => list.filter((e) => e.id !== id);

/** First thing the user asked, shortened for the list. */
export function entryTitle(e: HistoryEntry): string {
  const first = e.messages.find((m) => m.sender === 'user')?.content.trim() ?? '';
  return first.length > 70 ? first.slice(0, 70) + '…' : first || 'Conversation';
}
