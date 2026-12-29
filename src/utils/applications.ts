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
  /** Demo override of the derived status stage (index into APPLICATION_STAGES). */
  demoStage?: number;
  /** When each demo stage was reached through "Advance (demo)"; cleared by Reset. */
  history?: { stage: number; at: string }[];
  /** Private note of the candidate, never part of the submitted application. */
  privateNote?: string;
  /** Preferred interview slot, a local reminder only (nothing is sent to the employer). */
  interview?: InterviewSlot;
}

export interface InterviewSlot {
  /** Local date-time as typed in a datetime-local input: YYYY-MM-DDTHH:mm. */
  start: string;
  minutes: number;
  where: string;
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

/** Stage shown for an application: the demo override when set, else derived from its age. */
export function effectiveStage(a: Application, now = new Date()): number {
  const o = a.demoStage;
  return typeof o === 'number' && Number.isInteger(o) && o >= 0 && o < APPLICATION_STAGES.length ? o : applicationStage(a.appliedAt, now);
}

/** Moves one application a stage forward (capped at the last stage), or clears the override with `reset`. */
export function advanceDemoStage(list: Application[], ref: string, reset = false, now = new Date()): Application[] {
  return list.map(a => {
    if (a.ref !== ref) return a;
    if (reset) { const { demoStage: _drop, history: _h, ...rest } = a; void _drop; void _h; return rest; }
    const stage = Math.min(effectiveStage(a, now) + 1, APPLICATION_STAGES.length - 1);
    return { ...a, demoStage: stage, history: [...(a.history ?? []), { stage, at: now.toISOString() }] };
  });
}

export const MAX_PRIVATE_NOTE = 500;

/** Stores (trimmed, capped) or clears the private note of one application. */
export function setPrivateNote(list: Application[], ref: string, text: string): Application[] {
  const note = text.trim().slice(0, MAX_PRIVATE_NOTE);
  return list.map(a => {
    if (a.ref !== ref) return a;
    const { privateNote: _drop, ...rest } = a;
    void _drop;
    return note ? { ...rest, privateNote: note } : rest;
  });
}

/** Stage log shown under an application: the submission, then each demo advance, oldest first. */
export function statusHistory(a: Application): { label: string; at: string; demo: boolean }[] {
  const steps = (a.history ?? []).filter(h => Number.isInteger(h.stage) && h.stage >= 0 && h.stage < APPLICATION_STAGES.length);
  return [
    { label: APPLICATION_STAGES[0], at: a.appliedAt, demo: false },
    ...steps.map(h => ({ label: APPLICATION_STAGES[h.stage], at: h.at, demo: true }))
  ];
}

export const INTERVIEW_MINUTES = [30, 45, 60, 90] as const;
export const MAX_INTERVIEW_WHERE = 120;
const LOCAL_DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Error text for an interview slot, or null when it is valid. Past times are rejected. */
export function validateInterviewSlot(s: InterviewSlot, now = new Date()): string | null {
  const m = LOCAL_DT_RE.exec(s.start);
  if (!m) return 'Pick a date and time.';
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1) return 'Pick a valid date and time.';
  if (d.getTime() <= now.getTime()) return 'Pick a time in the future.';
  if (!(INTERVIEW_MINUTES as readonly number[]).includes(s.minutes)) return 'Pick a duration from the list.';
  if (s.where.length > MAX_INTERVIEW_WHERE) return `Keep the place or link under ${MAX_INTERVIEW_WHERE} characters.`;
  return null;
}

/** Stores the slot on one application (trimmed), or clears it when `slot` is null. */
export function setInterviewSlot(list: Application[], ref: string, slot: InterviewSlot | null): Application[] {
  return list.map(a => {
    if (a.ref !== ref) return a;
    const { interview: _drop, ...rest } = a;
    void _drop;
    return slot ? { ...rest, interview: { ...slot, where: slot.where.trim() } } : rest;
  });
}

export const icsText = (v: string) => v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const pad = (n: number) => String(n).padStart(2, '0');
export const icsLocal = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
/** RFC 5545 line folding: 75 characters per line, continuation lines start with a space. */
export const fold = (line: string) => line.length <= 75 ? line : line.slice(0, 75) + '\r\n' + line.slice(75).match(/.{1,74}/g)!.map(c => ' ' + c).join('\r\n');

/**
 * iCalendar file for the interview reminder. Times are "floating" (no time zone),
 * so the calendar shows the slot at the same wall-clock time the user picked.
 * Returns null when the application has no valid stored slot.
 */
export function interviewIcs(a: Application, now = new Date()): string | null {
  const s = a.interview;
  const m = s && LOCAL_DT_RE.exec(s.start);
  if (!s || !m) return null;
  const start = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + s.minutes * 60_000);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DualMind//Interview reminder//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${a.ref}@dualmind.local`,
    `DTSTAMP:${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${icsLocal(start)}`, `DTEND:${icsLocal(end)}`,
    `SUMMARY:${icsText(`Interview: ${a.jobTitle}`)}`,
    ...(s.where ? [`LOCATION:${icsText(s.where)}`] : []),
    `DESCRIPTION:${icsText(`Preferred interview slot for application ${a.ref}. Personal reminder, not confirmed by the employer.`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Interview in 1 hour', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
