import type { JobRole } from '../types';
import type { ExtractedResume, JobScore } from './resumeParser';
import { scoreJob } from './resumeParser';
import { loadVersioned, saveVersioned, removeStored } from './storage';

export const SHORTLIST_KEY = 'dualmind.shortlist';
const VERSION = 1;
export const MAX_COMPARE = 3;

/** Saved role ids. Ids that are no longer in the catalog are dropped so stale saves never show up. */
export function loadShortlist(jobs: JobRole[]): string[] {
  const known = new Set(jobs.map((j) => j.id));
  const { value } = loadVersioned<string[]>(SHORTLIST_KEY, VERSION, (d) =>
    Array.isArray(d) ? [...new Set(d.filter((x): x is string => typeof x === 'string' && known.has(x)))] : null
  );
  return value ?? [];
}

export function saveShortlist(ids: string[]): void {
  if (ids.length === 0) removeStored(SHORTLIST_KEY);
  else saveVersioned(SHORTLIST_KEY, VERSION, ids);
}

export const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

/** Adds an id to the compare selection; ignored once MAX_COMPARE roles are selected. */
export const toggleCompare = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= MAX_COMPARE ? ids : [...ids, id];

export interface CompareColumn {
  job: JobRole;
  /** Requirements every compared role asks for */
  shared: string[];
  /** Requirements only this role asks for */
  unique: string[];
  /** Fit against the analysed resume, null when no resume was analysed */
  fit: JobScore | null;
}

const key = (s: string) => s.trim().toLowerCase();

export function compareRoles(jobs: JobRole[], resume: ExtractedResume | null): CompareColumn[] {
  const counts = new Map<string, number>();
  for (const j of jobs) for (const r of new Set(j.requirements.map(key))) counts.set(r, (counts.get(r) ?? 0) + 1);
  const everywhere = (r: string) => jobs.length > 1 && counts.get(key(r)) === jobs.length;
  const onlyHere = (r: string) => counts.get(key(r)) === 1;
  return jobs.map((job) => ({
    job,
    shared: job.requirements.filter(everywhere),
    unique: job.requirements.filter(onlyHere),
    fit: resume ? scoreJob(resume, job) : null,
  }));
}
