import type { Application } from './applications';
import type { Ticket } from './tickets';
import { loadClaims } from './claims';
import { loadExitForm } from './exitPlan';
import { loadHandover } from './handover';
import { loadLeaveRequests } from './leaveRequests';
import { loadOnboarding } from './onboarding';
import { loadProbationForm } from './probation';
import { buildOverview, type OverviewItem } from './overview';
import { toIso } from './leaveRequests';
import { readStored, writeStored } from './storage';

export const DIGEST_KEY = 'dualmind.digestDay';
export const MAX_DIGEST_ROWS = 4;

/**
 * The "Today" message: the most urgent rows of My overview as a short bullet list.
 * Rows that are not personal (the shared holiday) and the raw ticket count are skipped;
 * null means there is nothing worth interrupting the user with.
 */
export function digestText(items: OverviewItem[]): string | null {
  const rows = items.filter((i) => i.id !== 'holiday' && i.id !== 'tickets');
  if (rows.length === 0) return null;
  const shown = rows.slice(0, MAX_DIGEST_ROWS).map((i) => `• ${i.icon} ${i.title} — ${i.detail}`);
  const rest = rows.length - shown.length;
  const tail = rest > 0 ? `\n…and ${rest} more. Open **My overview** to see everything.` : '\nOpen **My overview** to act on any of these.';
  return `📅 **Today at a glance**\n${shown.join('\n')}${tail}`;
}

/** True when the digest has not been shown on this calendar day yet. */
export const digestDue = (lastDay: string | null, today: Date = new Date()) => lastDay !== toIso(today);

/**
 * The digest message for right now, or null when it was already shown today or there is nothing to say.
 * Reads the saved tools from storage, and records the day only when it returns a message.
 */
export function takeDigest(applications: Application[], tickets: Ticket[], today: Date = new Date()): string | null {
  if (!digestDue(readStored(DIGEST_KEY), today)) return null;
  const text = digestText(buildOverview({
    applications, tickets, leaveRequests: loadLeaveRequests(), claims: loadClaims(), handover: loadHandover(),
    onboardingDone: loadOnboarding(), exitPlan: loadExitForm(), probation: loadProbationForm(),
  }, today));
  if (text) writeStored(DIGEST_KEY, toIso(today));
  return text;
}
