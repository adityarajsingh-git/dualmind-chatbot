import { loadVersioned, saveVersioned, removeStored } from './storage';

export const REFEREES_KEY = 'dualmind.referees';
export const MAX_REFEREES = 20;
export const MAX_FIELD = 80;
export const MAX_NOTE = 200;

export const REFEREE_STATUSES = ['to-ask', 'asked', 'agreed', 'declined'] as const;
export type RefereeStatus = (typeof REFEREE_STATUSES)[number];
export const STATUS_LABEL: Record<RefereeStatus, string> = { 'to-ask': 'To ask', asked: 'Asked, waiting', agreed: 'Agreed', declined: 'Declined' };

export interface Referee {
  id: string;
  name: string;
  relationship: string; // e.g. "Former manager at Acme"
  contact: string; // email or phone, optional
  status: RefereeStatus;
  /** Application ref (APP-…) this referee is for; '' = any application */
  applicationRef: string;
  note: string;
}
export interface RefereeDraft { name: string; relationship: string; contact: string; applicationRef: string; note: string }

export const emptyRefereeDraft = (): RefereeDraft => ({ name: '', relationship: '', contact: '', applicationRef: '', note: '' });

/** Field errors keyed name | relationship | contact | note. Name and relationship are required. */
export function validateReferee(d: RefereeDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.name.trim()) e.name = 'Enter the referee\'s name';
  else if (d.name.trim().length > MAX_FIELD) e.name = `Keep the name under ${MAX_FIELD} characters`;
  if (!d.relationship.trim()) e.relationship = 'Say how they know your work, e.g. Former manager at Acme';
  else if (d.relationship.trim().length > MAX_FIELD) e.relationship = `Keep this under ${MAX_FIELD} characters`;
  if (d.contact.trim().length > MAX_FIELD) e.contact = `Keep this under ${MAX_FIELD} characters`;
  if (d.note.length > MAX_NOTE) e.note = `Keep the note under ${MAX_NOTE} characters`;
  return e;
}

/** Call only with a valid draft. New referees start as "To ask" and go to the top of the list. */
export function addReferee(list: Referee[], d: RefereeDraft, now: number = Date.now()): Referee[] {
  const r: Referee = {
    id: `R${now.toString(36)}-${list.length}`, name: d.name.trim(), relationship: d.relationship.trim(), contact: d.contact.trim(),
    status: 'to-ask', applicationRef: d.applicationRef, note: d.note.trim(),
  };
  return [r, ...list].slice(0, MAX_REFEREES);
}

export const setRefereeStatus = (list: Referee[], id: string, status: RefereeStatus): Referee[] => list.map((r) => (r.id === id ? { ...r, status } : r));
export const removeReferee = (list: Referee[], id: string): Referee[] => list.filter((r) => r.id !== id);

/** Referees usable for an application: those tied to it plus the "any application" ones. */
export const forApplication = (list: Referee[], ref: string): Referee[] => list.filter((r) => !r.applicationRef || r.applicationRef === ref);

export function summary(list: Referee[]): { agreed: number; waiting: number; toAsk: number; declined: number } {
  const n = (s: RefereeStatus) => list.filter((r) => r.status === s).length;
  return { agreed: n('agreed'), waiting: n('asked'), toAsk: n('to-ask'), declined: n('declined') };
}

/** A polite request. `role` is the job title when the referee is for one application, else blank. */
export function requestDraft(r: Referee, candidate: string, role: string): string {
  const first = r.name.trim().split(/\s+/)[0];
  return [
    `Subject: Would you be a reference for me?`,
    '',
    `Dear ${first},`,
    '',
    `I hope you are well. I am applying for ${role ? `the ${role} role` : 'a new role'} and would be grateful if I could list you as a reference, since you know my work well (${r.relationship}).`,
    '',
    'If you agree, the employer may contact you in the next few weeks. I am happy to send my updated resume and a short note on what the role needs, so you can speak to the most relevant work. It is also completely fine if you are not able to.',
    '',
    'Thank you for considering it.',
    '',
    'Warm regards,',
    candidate.trim() || '[Your name]',
    '',
  ].join('\n');
}

/** Plain-text list of agreed referees for pasting into an application form. */
export function agreedList(list: Referee[]): string {
  return list.filter((r) => r.status === 'agreed')
    .map((r) => `${r.name}, ${r.relationship}${r.contact ? `, ${r.contact}` : ''}`).join('\n');
}

export function loadReferees(): Referee[] {
  return loadVersioned<Referee[]>(REFEREES_KEY, 1, (d) => {
    if (!Array.isArray(d)) return null;
    return d.filter((r): r is Referee => !!r && typeof r.id === 'string' && typeof r.name === 'string' && typeof r.relationship === 'string' && REFEREE_STATUSES.includes(r.status))
      .map((r) => ({ id: r.id, name: r.name.slice(0, MAX_FIELD), relationship: r.relationship.slice(0, MAX_FIELD), contact: typeof r.contact === 'string' ? r.contact.slice(0, MAX_FIELD) : '',
        status: r.status, applicationRef: typeof r.applicationRef === 'string' ? r.applicationRef : '', note: typeof r.note === 'string' ? r.note.slice(0, MAX_NOTE) : '' }))
      .slice(0, MAX_REFEREES);
  }).value ?? [];
}

export function saveReferees(list: Referee[]): void {
  if (list.length) saveVersioned(REFEREES_KEY, 1, list); else removeStored(REFEREES_KEY);
}
