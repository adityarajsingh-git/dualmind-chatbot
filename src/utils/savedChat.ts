import type { ChatMode, FAQ, Message } from '../types';
import { loadVersioned, removeStored, saveVersioned } from './storage';

export const CHAT_KEY = 'dualmind.chat';
export const CHAT_VERSION = 1;

const isFAQ = (f: unknown): f is FAQ =>
  !!f && typeof (f as FAQ).question === 'string' && typeof (f as FAQ).answer === 'string';

export function parseMessage(m: unknown): Message | null {
  const x = m as Partial<Omit<Message, 'timestamp'>> & { timestamp?: unknown };
  if (!x || typeof x.id !== 'string' || typeof x.content !== 'string') return null;
  if (x.sender !== 'user' && x.sender !== 'bot') return null;
  const timestamp = new Date(x.timestamp as string);
  if (Number.isNaN(timestamp.getTime())) return null;
  const msg: Message = { id: x.id, content: x.content, sender: x.sender, timestamp };
  if (x.isSatisfactionCheck === true) msg.isSatisfactionCheck = true;
  if (x.mode === 'recruitment' || x.mode === 'employee-help') msg.mode = x.mode;
  if (Array.isArray(x.citations)) msg.citations = x.citations.filter(isFAQ);
  if (typeof x.retryText === 'string') msg.retryText = x.retryText;
  return msg;
}

/** User-chosen label and pin of a conversation; both optional. */
export interface ChatMeta { name?: string; pinned?: boolean }
export const MAX_NAME = 60;

export function parseMeta(d: { name?: unknown; pinned?: unknown }): ChatMeta {
  const meta: ChatMeta = {};
  if (typeof d.name === 'string' && d.name.trim()) meta.name = d.name.trim().slice(0, MAX_NAME);
  if (d.pinned === true) meta.pinned = true;
  return meta;
}

export function parseChat(data: unknown): ({ mode: ChatMode; messages: Message[] } & ChatMeta) | null {
  const d = data as { mode?: unknown; messages?: unknown; name?: unknown; pinned?: unknown };
  if (!d || (d.mode !== 'recruitment' && d.mode !== 'employee-help') || !Array.isArray(d.messages)) return null;
  // Drop individual bad messages instead of the whole chat
  return { mode: d.mode, messages: d.messages.map(parseMessage).filter((m): m is Message => m !== null), ...parseMeta(d) };
}

/** Restore the last conversation; `reset` is true when saved data was corrupt and a fresh chat was started. */
export function loadSavedChat(): { mode: ChatMode | null; messages: Message[]; reset: boolean; meta: ChatMeta } {
  const { value, reset } = loadVersioned(CHAT_KEY, CHAT_VERSION, parseChat);
  return { mode: value?.mode ?? null, messages: value?.messages ?? [], reset, meta: value ? parseMeta(value) : {} };
}

/** No mode (home / New Chat) means nothing to keep. */
export function persistChat(mode: ChatMode | null, messages: Message[], meta: ChatMeta = {}): void {
  if (mode) saveVersioned(CHAT_KEY, CHAT_VERSION, { mode, messages, ...meta });
  else removeStored(CHAT_KEY);
}
