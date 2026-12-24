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
