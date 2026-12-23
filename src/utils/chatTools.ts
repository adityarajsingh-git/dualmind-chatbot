import type { Message } from '../types';
import type { LLMResult } from './llmClient';

/** Ids of messages whose text contains the query (case-insensitive), oldest first. Satisfaction prompts are UI chrome and never match. */
export function findMatches(messages: Message[], query: string): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return messages
    .filter(m => !m.isSatisfactionCheck && m.content.toLowerCase().includes(q))
    .map(m => m.id);
}

/** Step through `count` matches with wrap-around; `dir` is +1 (next) or -1 (previous). */
export function stepIndex(current: number, count: number, dir: 1 | -1): number {
  if (count === 0) return 0;
  return (current + dir + count) % count;
}

/** The sent messages, newest first, for the ↑ / ↓ recall in the input. */
export function sentHistory(messages: Message[]): string[] {
  return messages.filter(m => m.sender === 'user').map(m => m.content).reverse();
}

/**
 * ↑ / ↓ recall: `index` is -1 while the user is typing a fresh message, otherwise the position in `history`.
 * Returns the new index and the text for the input (empty when stepping back down past the newest).
 */
export function recall(history: string[], index: number, dir: 'up' | 'down'): { index: number; text: string } | null {
  if (history.length === 0) return null;
  if (dir === 'up') {
    const next = Math.min(index + 1, history.length - 1);
    return { index: next, text: history[next] };
  }
  if (index < 0) return null;
  const next = index - 1;
  return { index: next, text: next < 0 ? '' : history[next] };
}

/** A failed AI call is worth retrying unless the key was rejected (that needs Settings, not a retry). */
export function isRetryable(result: LLMResult): boolean {
  return !result.content && result.error !== undefined && result.error !== 'auth';
}

/** Split `text` into parts, flagging case-insensitive occurrences of `query` so the UI can wrap them in <mark>. */
export function splitByQuery(text: string, query: string): { text: string; match: boolean }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const parts: { text: string; match: boolean }[] = [];
  let from = 0;
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + q.length), match: true });
    from = at + q.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts.length ? parts : [{ text, match: false }];
}
