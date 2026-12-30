import type { JobRole } from '../types';
import type { Application } from './applications';
import { loadVersioned, saveVersioned, removeStored } from './storage';

export const PREP_KEY = 'dualmind.interviewPrep';
const PREP_VERSION = 1;

export interface PrepQuestion {
  id: string;
  text: string;
}
export interface PrepSection {
  title: string;
  questions: PrepQuestion[];
}

const BEHAVIOURAL = [
  'Tell me about a time you disagreed with a teammate. How did you resolve it?',
  'Describe a deadline you almost missed. What did you do?',
  'What is the most important thing you learned from a mistake at work?',
];

const TO_ASK = [
  'What does success look like in the first 90 days?',
  'How is the team structured and who would I work with most?',
  'What are the biggest challenges the team is facing right now?',
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Practice questions for a role, built only from the job catalog entry (title, experience, requirements). */
export function prepQuestions(job: JobRole): PrepSection[] {
  return [
    {
      title: 'About you and the role',
      questions: [
        { id: 'intro', text: 'Walk me through your background in two minutes.' },
        { id: 'why', text: `Why do you want to work as a ${job.title}?` },
        { id: 'exp', text: `This role asks for ${job.experience} of experience. Which work of yours best shows that level?` },
      ],
    },
    {
      title: 'Skills in the job post',
      questions: job.requirements.map((r) => ({
        id: `skill-${slug(r)}`,
        text: `Describe a real situation where you used ${r}. What was your part and what would you do differently now?`,
      })),
    },
    { title: 'Behavioural', questions: BEHAVIOURAL.map((text, i) => ({ id: `beh-${i}`, text })) },
    { title: 'Questions to ask them', questions: TO_ASK.map((text, i) => ({ id: `ask-${i}`, text })) },
  ];
}

export function countQuestions(sections: PrepSection[]): number {
  return sections.reduce((n, s) => n + s.questions.length, 0);
}

/** Roles the user applied to come first (once each, in application order), then the rest of the catalog. */
export function prepJobs(jobs: JobRole[], applications: Application[]): { job: JobRole; applied: boolean }[] {
  const appliedIds = new Set(applications.map((a) => a.jobId));
  const applied = jobs.filter((j) => appliedIds.has(j.id));
  const rest = jobs.filter((j) => !appliedIds.has(j.id));
  return [...applied.map((job) => ({ job, applied: true })), ...rest.map((job) => ({ job, applied: false }))];
}

/** jobId -> ids of questions marked as prepared */
export type PrepProgress = Record<string, string[]>;

export function loadPrepProgress(): PrepProgress {
  const { value } = loadVersioned<PrepProgress>(PREP_KEY, PREP_VERSION, (d) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const out: PrepProgress = {};
    for (const [k, v] of Object.entries(d)) {
      if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
    }
    return out;
  });
  return value ?? {};
}

export function savePrepProgress(p: PrepProgress): void {
  const nonEmpty = Object.fromEntries(Object.entries(p).filter(([, ids]) => ids.length > 0));
  if (Object.keys(nonEmpty).length === 0) removeStored(PREP_KEY);
  else saveVersioned(PREP_KEY, PREP_VERSION, nonEmpty);
}

export function togglePrepared(p: PrepProgress, jobId: string, qid: string): PrepProgress {
  const cur = p[jobId] ?? [];
  return { ...p, [jobId]: cur.includes(qid) ? cur.filter((x) => x !== qid) : [...cur, qid] };
}

export const NOTES_KEY = 'dualmind.interviewNotes';
export const MAX_NOTE = 1200;
export const STAR_HINT = 'Situation: what was going on?\nTask: what were you responsible for?\nAction: what did you do?\nResult: what changed, ideally with a number?';

/** jobId -> questionId -> the user's own answer notes */
export type PrepNotes = Record<string, Record<string, string>>;

/** Set (or, when blank, delete) one note. Notes are capped at MAX_NOTE characters. */
export function setNote(notes: PrepNotes, jobId: string, qid: string, text: string): PrepNotes {
  const job = { ...(notes[jobId] ?? {}) };
  if (text.trim()) job[qid] = text.slice(0, MAX_NOTE); else delete job[qid];
  const next = { ...notes, [jobId]: job };
  if (Object.keys(job).length === 0) delete next[jobId];
  return next;
}

/** One row per saved note, titled with the role it belongs to (a removed role falls back to its id). */
export function flattenNotes(notes: PrepNotes, jobs: JobRole[]): { id: string; jobTitle: string; text: string }[] {
  return Object.entries(notes).flatMap(([jobId, qs]) =>
    Object.entries(qs).map(([qid, text]) => ({ id: `${jobId}:${qid}`, jobTitle: jobs.find((j) => j.id === jobId)?.title ?? jobId, text })));
}

export function loadPrepNotes(): PrepNotes {
  const { value } = loadVersioned<PrepNotes>(NOTES_KEY, 1, (d) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const out: PrepNotes = {};
    for (const [jobId, qs] of Object.entries(d)) {
      if (!qs || typeof qs !== 'object' || Array.isArray(qs)) continue;
      for (const [qid, text] of Object.entries(qs)) {
        if (typeof text === 'string' && text.trim()) (out[jobId] ??= {})[qid] = text.slice(0, MAX_NOTE);
      }
    }
    return out;
  });
  return value ?? {};
}

export function savePrepNotes(n: PrepNotes): void {
  if (Object.keys(n).length === 0) removeStored(NOTES_KEY); else saveVersioned(NOTES_KEY, 1, n);
}

/** Questions that have notes or are ticked ready, as a cheat sheet to read before the interview. Empty string when there is nothing to show. */
export function cheatSheet(job: JobRole, sections: PrepSection[], ready: string[], notes: Record<string, string>): string {
  const lines: string[] = [];
  for (const s of sections) {
    const picked = s.questions.filter((q) => notes[q.id] || ready.includes(q.id));
    if (!picked.length) continue;
    lines.push(s.title.toUpperCase());
    for (const q of picked) {
      lines.push(`Q: ${q.text}${ready.includes(q.id) ? ' [ready]' : ''}`, notes[q.id] ? `A: ${notes[q.id].trim()}` : 'A: (no notes yet)', '');
    }
  }
  return lines.length ? [`Interview cheat sheet: ${job.title}`, '', ...lines].join('\n') : '';
}
