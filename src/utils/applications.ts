import type { JobRole } from '../types';

export interface Application {
  ref: string;
  jobId: string;
  jobTitle: string;
  name: string;
  email: string;
  phone: string;
  note: string;
  appliedAt: string; // ISO date
}

export interface ApplicationForm {
  name: string;
  email: string;
  phone: string;
  note: string;
}

export const APPLICATIONS_KEY = 'dualmind.applications';
export const MAX_NOTE_LENGTH = 500;

export type ApplicationErrors = Partial<Record<keyof ApplicationForm, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateApplication(f: ApplicationForm): ApplicationErrors {
  const errors: ApplicationErrors = {};
  if (f.name.trim().length < 2) errors.name = 'Please enter your full name.';
  if (!EMAIL_RE.test(f.email.trim())) errors.email = 'Please enter a valid email address.';
  const phone = f.phone.trim();
  if (phone && !/^\+?[\d\s-]{7,15}$/.test(phone)) errors.phone = 'Phone should be 7–15 digits (optional).';
  if (f.note.length > MAX_NOTE_LENGTH) errors.note = `Keep the note under ${MAX_NOTE_LENGTH} characters.`;
  return errors;
}

export function loadApplications(): Application[] {
  try {
    const list = JSON.parse(localStorage.getItem(APPLICATIONS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(a => a && typeof a.ref === 'string' && typeof a.jobId === 'string') : [];
  } catch {
    return [];
  }
}

export function saveApplications(list: Application[]): void {
  try {
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(list));
  } catch { /* storage full or blocked: the in-memory list still works for this session */ }
}

/** True when this email already applied to this role (case-insensitive). */
export function hasApplied(list: Application[], jobId: string, email: string): boolean {
  const e = email.trim().toLowerCase();
  return list.some(a => a.jobId === jobId && a.email.toLowerCase() === e);
}

export function createApplication(job: JobRole, f: ApplicationForm, now = new Date()): Application {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return {
    ref: `APP-${now.getTime().toString(36).toUpperCase().slice(-5)}${rand}`,
    jobId: job.id,
    jobTitle: job.title,
    name: f.name.trim(),
    email: f.email.trim(),
    phone: f.phone.trim(),
    note: f.note.trim(),
    appliedAt: now.toISOString()
  };
}

export function withdrawApplication(list: Application[], ref: string): Application[] {
  return list.filter(a => a.ref !== ref);
}

/** Name / email / phone found in a parsed resume, as form defaults (missing fields stay empty). */
export function prefillFromResume(r: { name: string; email?: string; phone?: string }): Partial<ApplicationForm> {
  return { name: r.name.trim(), email: r.email?.trim() ?? '', phone: r.phone?.trim() ?? '' };
}

export const APPLICATION_STAGES = ['Submitted', 'Under review', 'Interview'] as const;

/**
 * Demo status only: there is no backend, so the stage is derived from the
 * application age (< 1 day Submitted, < 3 days Under review, then Interview).
 * Returns the index into APPLICATION_STAGES.
 */
export function applicationStage(appliedAt: string, now = new Date()): number {
  const t = new Date(appliedAt).getTime();
  if (Number.isNaN(t)) return 0;
  const days = (now.getTime() - t) / 86_400_000;
  return days < 1 ? 0 : days < 3 ? 1 : 2;
}
