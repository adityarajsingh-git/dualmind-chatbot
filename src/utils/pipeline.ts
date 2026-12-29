import { APPLICATION_STAGES, effectiveStage, type Application } from './applications';

export const STALE_DAYS = 7;
const DAY = 86_400_000;

export interface PipelineColumn {
  stage: number;
  label: string;
  items: { app: Application; idleDays: number; stale: boolean }[];
}

/** Last time something happened on the application: submission, a demo advance, or a saved interview slot's creation is not tracked, so only the first two count. */
export function lastActivity(a: Application): number {
  const times = [a.appliedAt, ...(a.history ?? []).map(h => h.at)].map(t => new Date(t).getTime()).filter(t => !Number.isNaN(t));
  return times.length ? Math.max(...times) : NaN;
}

/** Whole days since the last activity (0 when the date is unreadable or in the future). */
export function idleDays(a: Application, now = new Date()): number {
  const t = lastActivity(a);
  return Number.isNaN(t) ? 0 : Math.max(0, Math.floor((now.getTime() - t) / DAY));
}

/**
 * Applications grouped by stage (one column per stage, oldest activity first).
 * "Stale" = no activity for STALE_DAYS and the interview stage is not reached with a future slot.
 */
export function buildPipeline(list: Application[], now = new Date()): PipelineColumn[] {
  const cols: PipelineColumn[] = APPLICATION_STAGES.map((label, stage) => ({ stage, label, items: [] }));
  for (const app of list) {
    const idle = idleDays(app, now);
    const upcoming = app.interview ? new Date(app.interview.start).getTime() > now.getTime() : false;
    cols[effectiveStage(app, now)].items.push({ app, idleDays: idle, stale: idle >= STALE_DAYS && !upcoming });
  }
  for (const c of cols) c.items.sort((a, b) => b.idleDays - a.idleDays);
  return cols;
}

export const FOLLOW_UP_KINDS = [
  { id: 'status', label: 'Status nudge' },
  { id: 'thanks', label: 'Thank-you after interview' },
  { id: 'withdraw', label: 'Withdraw politely' },
] as const;
export type FollowUpKind = typeof FOLLOW_UP_KINDS[number]['id'];

export interface FollowUpDraft { subject: string; body: string }

/**
 * Plain-text follow-up email for one application. The recipient is unknown (we only hold the
 * candidate's own email), so the greeting is generic and the user fills in the contact.
 */
export function followUpDraft(kind: FollowUpKind, a: Application, now = new Date()): FollowUpDraft {
  const days = idleDays(a, now);
  const sign = `Best regards,\n${a.name.trim() || 'Candidate'}\n${a.email}${a.phone ? `\n${a.phone}` : ''}`;
  const ref = `Application reference: ${a.ref}`;
  if (kind === 'thanks') {
    return {
      subject: `Thank you – ${a.jobTitle} interview`,
      body: `Hello,\n\nThank you for taking the time to speak with me about the ${a.jobTitle} role. I enjoyed learning more about the team and the work, and I remain very interested in the position.\n\nPlease let me know if I can share anything else that would help with your decision.\n\n${sign}\n\n${ref}`,
    };
  }
  if (kind === 'withdraw') {
    return {
      subject: `Withdrawing my application – ${a.jobTitle}`,
      body: `Hello,\n\nThank you for considering my application for the ${a.jobTitle} role. I would like to withdraw it, as I am no longer able to pursue the opportunity at this time. I appreciate the time you spent and hope we can stay in touch.\n\n${sign}\n\n${ref}`,
    };
  }
  const when = days >= 1 ? `about ${days} day${days === 1 ? '' : 's'} ago` : 'recently';
  return {
    subject: `Following up – ${a.jobTitle} application`,
    body: `Hello,\n\nI applied for the ${a.jobTitle} role ${when} and wanted to check on the status of my application. I am still very interested and happy to provide anything further that would help.\n\nThank you for your time.\n\n${sign}\n\n${ref}`,
  };
}

export const draftToText = (d: FollowUpDraft) => `Subject: ${d.subject}\n\n${d.body}`;
