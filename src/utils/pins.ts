import { loadVersioned, saveVersioned } from './storage';
import type { ChatMode, Message } from '../types';

/** A bot answer the user kept. The text is stored as a snapshot, so it survives New Chat and history cleanup. */
export interface Pin {
  id: string; // the source message id, so pinning the same answer twice is a no-op
  question: string; // the user message that triggered the answer ('' when unknown)
  answer: string;
  mode: ChatMode | null;
  source: string; // plain "Source: …" line when the answer carried citations, else ''
  pinnedAt: string; // ISO
}

export const PINS_KEY = 'dualmind.pins';
export const MAX_PINS = 50;
const MAX_TEXT = 4000;

/** Plain text of an answer: markdown bold and the italic Source line cleaned up (same rules as Copy). */
export const plainAnswer = (s: string): string => s.replace(/\*\*/g, '').replace(/^\*(Source:.*)\*$/gm, '$1');

/** Pin from the conversation: finds the question just before the answer. Newest first, capped. */
export function addPin(list: Pin[], messages: Message[], id: string, now: Date = new Date()): Pin[] {
  const i = messages.findIndex((m) => m.id === id);
  const m = messages[i];
  if (!m || m.sender !== 'bot' || m.isSatisfactionCheck || list.some((p) => p.id === id)) return list;
  const q = messages.slice(0, i).reverse().find((x) => x.sender === 'user' && !x.isSatisfactionCheck);
  const source = m.content.match(/^\*(Source:.*)\*$/m)?.[1] ?? '';
  const pin: Pin = {
    id, question: (q?.content ?? '').slice(0, 300), answer: plainAnswer(m.content).slice(0, MAX_TEXT),
    mode: m.mode ?? null, source, pinnedAt: now.toISOString(),
  };
  return [pin, ...list].slice(0, MAX_PINS);
}

export const removePin = (list: Pin[], id: string): Pin[] => list.filter((p) => p.id !== id);

/** Case-insensitive match over question and answer; empty query keeps everything. */
export function filterPins(list: Pin[], query: string): Pin[] {
  const q = query.trim().toLowerCase();
  return q ? list.filter((p) => (p.question + ' ' + p.answer).toLowerCase().includes(q)) : list;
}

/** Plain-text export of the pinned answers, for notes or sharing. */
export function pinsToText(list: Pin[]): string {
  return list.map((p) => [p.question && `Q: ${p.question}`, p.answer, `Pinned ${p.pinnedAt.slice(0, 10)}`].filter(Boolean).join('\n')).join('\n\n---\n\n') + '\n';
}

export function loadPins(): Pin[] {
  const parsed = loadVersioned<Pin[]>(PINS_KEY, 1, (data) => {
    if (!Array.isArray(data)) return null;
    return data.filter((p): p is Pin => !!p && typeof p.id === 'string' && typeof p.answer === 'string' && p.answer.length > 0)
      .map((p) => ({
        id: p.id, answer: p.answer.slice(0, MAX_TEXT),
        question: typeof p.question === 'string' ? p.question.slice(0, 300) : '',
        mode: p.mode === 'recruitment' || p.mode === 'employee-help' ? p.mode : null,
        source: typeof p.source === 'string' ? p.source : '',
        pinnedAt: typeof p.pinnedAt === 'string' ? p.pinnedAt : '',
      }))
      .slice(0, MAX_PINS);
  });
  return parsed.value ?? [];
}

export const savePins = (list: Pin[]): void => saveVersioned(PINS_KEY, 1, list);
