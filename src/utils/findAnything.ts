import type { FAQ } from '../types';
import type { Application } from './applications';
import type { HistoryEntry } from './history';
import { entryTitle } from './history';
import type { Claim } from './claims';
import type { Holiday } from './holidays';
import { LEAVE_TYPES } from './leaveBalance';
import type { LeaveRequest } from './leaveRequests';
import type { Pin } from './pins';
import type { Referee } from './referees';
import { STATUS_LABEL } from './referees';
import type { Win } from './wins';
import type { HandoverTask } from './handover';
import type { Ticket } from './tickets';

export type FindKind = 'help' | 'pin' | 'ticket' | 'application' | 'chat' | 'claim' | 'leave' | 'holiday' | 'referee' | 'win' | 'handover' | 'note';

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
  claims: Claim[];
  leave: LeaveRequest[];
  holidays: Holiday[];
  /** The sources below are optional so older callers keep working */
  referees?: Referee[];
  wins?: Win[];
  handover?: HandoverTask[];
  /** Interview answer notes, flattened to one row per note */
  notes?: { id: string; jobTitle: string; text: string }[];
}

export const FIND_GROUPS: { kind: FindKind; label: string }[] = [
  { kind: 'help', label: 'Help topics' },
  { kind: 'pin', label: 'Pinned answers' },
  { kind: 'ticket', label: 'Tickets' },
  { kind: 'application', label: 'Applications' },
  { kind: 'chat', label: 'Saved chats' },
  { kind: 'claim', label: 'Expense claims' },
  { kind: 'leave', label: 'Leave requests' },
  { kind: 'holiday', label: 'Holidays' },
  { kind: 'referee', label: 'Referees' },
  { kind: 'win', label: 'Wins' },
  { kind: 'handover', label: 'Handover tasks' },
  { kind: 'note', label: 'Interview notes' },
];

export const MAX_PER_GROUP = 5;
export const MIN_QUERY = 2;

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (hay: string, ws: string[]) => { const h = hay.toLowerCase(); return ws.every(w => h.includes(w)); };
const leaveLabel = (r: LeaveRequest) => LEAVE_TYPES.find(t => t.key === r.type)?.label ?? r.type;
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
    ...take(src.claims, c => `${c.id} ${c.category} ${c.note} ${c.status} ${c.amount} ${c.date}`, c => ({ kind: 'claim', id: c.id, title: `${c.category}: ₹${c.amount}`, detail: clip(`${c.date} · ${c.status}${c.note ? ' · ' + c.note : ''}`) })),
    ...take(src.leave, r => `${leaveLabel(r)} ${r.reason} ${r.from} ${r.to} ${r.status}`, r => ({ kind: 'leave', id: r.id, title: `${leaveLabel(r)}: ${r.from === r.to ? r.from : `${r.from} to ${r.to}`}`, detail: clip(`${r.days} ${r.days === 1 ? 'day' : 'days'} · ${r.status}${r.reason ? ' · ' + r.reason : ''}`) })),
    ...take(src.holidays, h => `${h.name} ${h.date}`, h => ({ kind: 'holiday', id: h.date, title: h.name, detail: h.date })),
    ...take(src.referees ?? [], r => `${r.name} ${r.relationship} ${r.note} ${r.applicationRef} ${STATUS_LABEL[r.status]}`, r => ({ kind: 'referee', id: r.id, title: r.name, detail: clip(`${STATUS_LABEL[r.status]}${r.relationship ? ' · ' + r.relationship : ''}`) })),
    ...take(src.wins ?? [], w => `${w.text} ${w.impact} ${w.date}`, w => ({ kind: 'win', id: w.id, title: clip(w.text, 70), detail: clip(`${w.date}${w.impact ? ' · ' + w.impact : ''}`) })),
    ...take(src.handover ?? [], t => `${t.title} ${t.owner} ${t.due}`, t => ({ kind: 'handover', id: t.id, title: clip(t.title, 70), detail: clip(`${t.owner}${t.due ? ' · due ' + t.due : ''}${t.done ? ' · done' : ''}`) })),
    ...take(src.notes ?? [], n => `${n.jobTitle} ${n.text}`, n => ({ kind: 'note', id: n.id, title: n.jobTitle, detail: clip(n.text) })),
  ];
}
