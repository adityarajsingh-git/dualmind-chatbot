import type { JobRole } from '../types';
import type { Application } from './applications';
import { countQuestions, prepQuestions, type PrepProgress } from './interviewPrep';

export type ChecklistAction = 'resume' | 'roles' | 'apply' | 'prep';

export interface ChecklistItem {
  id: ChecklistAction;
  label: string;
  hint: string;
  done: boolean;
  /** Button label that opens the place where the user can finish this step */
  cta: string;
}

export interface ChecklistInput {
  hasResume: boolean;
  shortlist: string[];
  applications: Application[];
  prep: PrepProgress;
  jobs: JobRole[];
}

/** True when every practice question of at least one applied role is ticked. */
function prepDone({ applications, prep, jobs }: ChecklistInput): boolean {
  const applied = new Set(applications.map((a) => a.jobId));
  return jobs.some((j) => {
    if (!applied.has(j.id)) return false;
    const total = countQuestions(prepQuestions(j));
    return total > 0 && (prep[j.id]?.length ?? 0) >= total;
  });
}

/** Steps derived from what the user already did in the app; nothing extra is stored. */
export function buildChecklist(input: ChecklistInput): ChecklistItem[] {
  return [
    { id: 'resume', label: 'Resume ready', hint: 'Upload your resume so DualMind can score the roles against it.', done: input.hasResume, cta: 'Upload resume' },
    { id: 'roles', label: 'Roles shortlisted', hint: 'Star the roles you are interested in from Open roles.', done: input.shortlist.length > 0, cta: 'Browse roles' },
    { id: 'apply', label: 'Applied to a role', hint: 'Send at least one application.', done: input.applications.length > 0, cta: 'Apply' },
    { id: 'prep', label: 'Interview prep done', hint: 'Tick every practice question for a role you applied to.', done: prepDone(input), cta: 'Open interview prep' },
  ];
}

export const checklistProgress = (items: ChecklistItem[]) => ({ done: items.filter((i) => i.done).length, total: items.length });
