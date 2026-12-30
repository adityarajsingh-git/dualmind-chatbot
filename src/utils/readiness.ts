import type { JobRole } from '../types';
import type { Application } from './applications';
import { countQuestions, prepQuestions, type PrepNotes, type PrepProgress } from './interviewPrep';
import type { Referee } from './referees';

/** Where a failed check sends the user. */
export type ReadinessStep = 'prep' | 'notes' | 'referee';

export interface ReadinessCheck { id: ReadinessStep; label: string; done: boolean; /** What to do next, shown on the gap's button */ next: string }
export interface Readiness { percent: number; checks: ReadinessCheck[]; /** First check that is not done yet */ nextStep: ReadinessCheck | null }

export const MIN_NOTES = 3;

export interface ReadinessInput { prepared: PrepProgress; notes: PrepNotes; referees: Referee[] }

/**
 * How ready the user is for one application's interview, from three things they control:
 * half the practice questions ticked, a few written answer notes, and a referee who agreed
 * (one tied to this application, or one that is good for any application).
 */
export function readiness(app: Application, job: JobRole | undefined, input: ReadinessInput): Readiness {
  const total = job ? countQuestions(prepQuestions(job)) : 0;
  const ready = (input.prepared[app.jobId] ?? []).length;
  const noteCount = Object.keys(input.notes[app.jobId] ?? {}).length;
  const referee = input.referees.some((r) => r.status === 'agreed' && (r.applicationRef === '' || r.applicationRef === app.ref));
  const checks: ReadinessCheck[] = [
    { id: 'prep', label: total ? `Practice questions ready: ${ready} of ${total} (aim for half)` : 'Practice questions ready', done: total > 0 && ready * 2 >= total, next: 'Practise questions' },
    { id: 'notes', label: `Answer notes written: ${noteCount} of ${MIN_NOTES}`, done: noteCount >= MIN_NOTES, next: 'Write answer notes' },
    { id: 'referee', label: referee ? 'A referee has agreed' : 'No referee has agreed yet', done: referee, next: 'Line up a referee' },
  ];
  const done = checks.filter((c) => c.done).length;
  return { percent: Math.round((done / checks.length) * 100), checks, nextStep: checks.find((c) => !c.done) ?? null };
}

/** Applications with a saved interview slot that has not started yet, soonest first. */
export function upcomingInterviews(apps: Application[], now: Date = new Date()): { app: Application; at: Date }[] {
  return apps
    .map((app) => ({ app, at: app.interview ? new Date(app.interview.start) : null }))
    .filter((x): x is { app: Application; at: Date } => !!x.at && !Number.isNaN(x.at.getTime()) && x.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}
