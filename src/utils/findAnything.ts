import type { FAQ } from '../types';
import type { Application } from './applications';
import type { HistoryEntry } from './history';
import { entryTitle } from './history';
import type { Pin } from './pins';
import type { Ticket } from './tickets';

export type FindKind = 'help' | 'pin' | 'ticket' | 'application' | 'chat';

export interface FindResult {
  kind: FindKind;
  id: string;
  title: string;
  detail: string;
}

export interface FindSources {
  faqs: FAQ[];
  pins: Pin[];
  tickets: Ticket[];
  applications: Application[];
  history: HistoryEntry[];
}

export const FIND_GROUPS: { kind: FindKind; label: string }[] = [
  { kind: 'help', label: 'Help topics' },
  { kind: 'pin', label: 'Pinned answers' },
  { kind: 'ticket', label: 'Tickets' },
  { kind: 'application', label: 'Applications' },
  { kind: 'chat', label: 'Saved chats' },
];

export const MAX_PER_GROUP = 5;
export const MIN_QUERY = 2;

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (hay: string, ws: string[]) => { const h = hay.toLowerCase(); return ws.every(w => h.includes(w)); };
const clip = (s: string, n = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };

/**
 * One search over everything kept on this device. Every word of the query must appear
 * (case-insensitive substring), each group is capped at MAX_PER_GROUP, and a query
 * shorter than MIN_QUERY characters returns nothing.
 */
export function findAnything(src: FindSources, query: string): FindResult[] {
  const q = query.trim();
  if (q.length < MIN_QUERY) return [];
  const ws = words(q);
  const take = <T,>(list: T[], hay: (t: T) => string, map: (t: T) => FindResult) =>
    list.filter(t => matches(hay(t), ws)).slice(0, MAX_PER_GROUP).map(map);
  return [
    ...take(src.faqs, f => `${f.question} ${f.answer} ${(f.keywords ?? []).join(' ')}`, f => ({ kind: 'help', id: f.question, title: f.question, detail: clip(f.answer) })),
    ...take(src.pins, p => `${p.question} ${p.answer} ${p.source}`, p => ({ kind: 'pin', id: p.id, title: clip(p.question || p.answer, 70), detail: clip(p.answer) })),
    ...take(src.tickets, t => `${t.id} ${t.summary} ${t.feedback}`, t => ({ kind: 'ticket', id: t.id, title: clip(t.summary || t.id, 70), detail: t.id })),
    ...take(src.applications, a => `${a.ref} ${a.jobTitle} ${a.note} ${a.privateNote ?? ''}`, a => ({ kind: 'application', id: a.ref, title: a.jobTitle, detail: a.ref })),
    ...take(src.history, e => `${entryTitle(e)} ${e.messages.map(m => m.content).join(' ')}`, e => ({ kind: 'chat', id: e.id, title: entryTitle(e), detail: `${e.messages.length} messages` })),
  ];
}
