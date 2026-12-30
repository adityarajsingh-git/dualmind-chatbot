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
import { readStored, removeStored, writeStored } from './storage';
import { backupStatus } from './myData';

export const DIGEST_KEY = 'dualmind.digestDay';
export const DIGEST_OFF_KEY = 'dualmind.digestOff';
export const MAX_DIGEST_ROWS = 4;

export const digestEnabled = (): boolean => readStored(DIGEST_OFF_KEY) !== '1';
export function setDigestEnabled(on: boolean): void {
  if (on) removeStored(DIGEST_OFF_KEY); else writeStored(DIGEST_OFF_KEY, '1');
}

const TODAY_PHRASES = new Set(["what's on today", 'what do i have today', 'my day', 'my day today', 'today', 'my today', 'my agenda', 'agenda', 'my digest', 'digest', "today's digest", "today's agenda", "today's summary", 'today at a glance', 'my plan for today']);

/** "what's on today", "today's digest", "my day", "agenda"... asked on its own; longer questions go to the normal engine. */
export function isTodayQuery(text: string): boolean {
  const t = text.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (for me|please)$/, '');
  return TODAY_PHRASES.has(t.replace(/^(show me|show|give me|tell me) /, '').replace(/^(what'?s|what is) (on )?(for )?/, "what's on "));
}

const BACKUP_LINE = (days: number | null) =>
  `💾 ${days === null ? 'You have not downloaded a backup yet' : `Your last backup was ${days} days ago`}. Open **My data** (AI settings) and use "Download backup".`;

/**
 * The "Today" message: the most urgent rows of My overview as a short bullet list.
 * Rows that are not personal (the shared holiday) and the raw ticket count are skipped;
 * null means there is nothing worth interrupting the user with.
 */
export function digestText(items: OverviewItem[], backupDays?: number | null): string | null {
  const rows = items.filter((i) => i.id !== 'holiday' && i.id !== 'tickets');
  const backup = backupDays !== undefined;
  if (rows.length === 0 && !backup) return null;
  const shown = rows.slice(0, MAX_DIGEST_ROWS).map((i) => `• ${i.icon} ${i.title} — ${i.detail}`);
  const rest = rows.length - shown.length;
  const tail = rest > 0 ? `\n…and ${rest} more. Open **My overview** to see everything.` : '\nOpen **My overview** to act on any of these.';
  const backupLine = backup ? `\n${BACKUP_LINE(backupDays)}` : '';
  return `📅 **Today at a glance**\n${shown.join('\n')}${rows.length ? tail : ''}${backupLine}`.replace('glance**\n\n', 'glance**\n');
}

/** True when the digest has not been shown on this calendar day yet. */
export const digestDue = (lastDay: string | null, today: Date = new Date()) => lastDay !== toIso(today);

function currentDigest(applications: Application[], tickets: Ticket[], today: Date): string | null {
  const b = backupStatus(today);
  return digestText(buildOverview({
    applications, tickets, leaveRequests: loadLeaveRequests(), claims: loadClaims(), handover: loadHandover(),
    onboardingDone: loadOnboarding(), exitPlan: loadExitForm(), probation: loadProbationForm(),
  }, today), b.due ? b.daysSince : undefined);
}

/**
 * The digest message for right now, or null when it is switched off, was already shown today or there is nothing to say.
 * Reads the saved tools from storage, and records the day only when it returns a message.
 */
export function takeDigest(applications: Application[], tickets: Ticket[], today: Date = new Date()): string | null {
  if (!digestEnabled() || !digestDue(readStored(DIGEST_KEY), today)) return null;
  const text = currentDigest(applications, tickets, today);
  if (text) writeStored(DIGEST_KEY, toIso(today));
  return text;
}

/** The digest on request: works even when the daily one is off or already shown, and always answers. */
export function digestOnDemand(applications: Application[], tickets: Ticket[], today: Date = new Date()): string {
  return currentDigest(applications, tickets, today)
    ?? '📅 **Today at a glance**\nNothing is in flight today: no interviews, leave, open claims or handover tasks are coming up. Open **My overview** to see the full picture.';
}
