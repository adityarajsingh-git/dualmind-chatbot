import type { Application } from './applications';
import type { Claim } from './claims';
import { formatRupees } from './claims';
import { daysUntil, untilLabel, upcomingHolidays } from './holidays';
import type { LeaveRequest } from './leaveRequests';
import { parseDate } from './leaveRequests';
import { LEAVE_TYPES } from './leaveBalance';
import type { ExitForm } from './exitPlan';
import { upcomingExit } from './exitPlan';
import type { ProbationForm } from './probation';
import { activeProbation } from './probation';
import { onboardingProgress } from './onboarding';
import type { HandoverTask } from './handover';
import { summarize } from './handover';
import type { Ticket } from './tickets';

/** Where an overview row sends the user: each value maps to an existing modal. */
export type OverviewAction = 'applications' | 'leave' | 'holidays' | 'exit' | 'probation' | 'claims' | 'tickets' | 'onboarding' | 'handover';

export interface OverviewItem {
  id: string;
  icon: string;
  title: string;
  detail: string;
  action: OverviewAction;
  /** Label of the button on the row */
  cta: string;
}

export interface OverviewInput {
  applications: Application[];
  leaveRequests: LeaveRequest[];
  claims: Claim[];
  tickets: Ticket[];
  onboardingDone: string[];
  /** Saved exit plan; optional so older callers keep working */
  exitPlan?: ExitForm;
  /** Saved probation tracker; optional so older callers keep working */
  probation?: ProbationForm;
  /** Saved handover tasks; optional so older callers keep working */
  handover?: HandoverTask[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtDate = (iso: string) => parseDate(iso)!.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Local "YYYY-MM-DDTHH:mm" to a Date, or null. */
function slotStart(s: string): Date | null {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Everything the user has in flight, built only from what they already stored.
 * Rows come soonest-first by urgency: interviews, leave, holiday, then the open counts.
 * A section with nothing to say is left out, so an empty list means "nothing going on".
 */
export function buildOverview(input: OverviewInput, today: Date = new Date()): OverviewItem[] {
  const items: OverviewItem[] = [];

  const interviews = input.applications
    .map((a) => ({ a, at: a.interview ? slotStart(a.interview.start) : null }))
    .filter((x): x is { a: Application; at: Date } => !!x.at && x.at.getTime() > today.getTime())
    .sort((x, y) => x.at.getTime() - y.at.getTime());
  if (interviews.length > 0) {
    const { a, at } = interviews[0];
    const when = at.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    const more = interviews.length > 1 ? ` (+${interviews.length - 1} more)` : '';
    items.push({ id: 'interview', icon: '🎤', title: `Next interview: ${a.jobTitle}`, detail: `${when}${a.interview!.where ? ` · ${a.interview!.where}` : ''}${more}`, action: 'applications', cta: 'Open applications' });
  } else if (input.applications.length > 0) {
    items.push({ id: 'applications', icon: '💼', title: plural(input.applications.length, 'application') + ' submitted', detail: 'No interview slot saved yet.', action: 'applications', cta: 'Open applications' });
  }

  const leave = input.leaveRequests
    .filter((r) => r.status === 'requested' && daysUntil(r.to, today) >= 0)
    .sort((x, y) => x.from.localeCompare(y.from));
  if (leave.length > 0) {
    const r = leave[0];
    const label = LEAVE_TYPES.find((t) => t.key === r.type)?.label ?? 'Leave';
    const range = r.from === r.to ? fmtDate(r.from) : `${fmtDate(r.from)} – ${fmtDate(r.to)}`;
    const more = leave.length > 1 ? ` (+${leave.length - 1} more)` : '';
    items.push({ id: 'leave', icon: '🌴', title: `Upcoming leave: ${label}`, detail: `${range} · ${plural(r.days, 'day')}${more}`, action: 'leave', cta: 'Open leave requests' });
  }

  const holiday = upcomingHolidays(null, today)[0];
  if (holiday) {
    items.push({ id: 'holiday', icon: '🎉', title: `Next holiday: ${holiday.name}`, detail: `${fmtDate(holiday.date)} · ${untilLabel(daysUntil(holiday.date, today)).toLowerCase()}`, action: 'holidays', cta: 'Open calendar' });
  }

  const pending = input.claims.filter((c) => c.status === 'submitted' || c.status === 'approved');
  if (pending.length > 0) {
    const total = pending.reduce((s, c) => s + c.amount, 0);
    items.push({ id: 'claims', icon: '🧾', title: `${plural(pending.length, 'expense claim')} not paid yet`, detail: `${formatRupees(total)} waiting for approval or payment`, action: 'claims', cta: 'Open claims' });
  }

  const openTickets = input.tickets.length;
  if (openTickets > 0) {
    items.push({ id: 'tickets', icon: '🎫', title: plural(openTickets, 'support ticket') + ' raised', detail: 'Tickets stay in this list until you remove them.', action: 'tickets', cta: 'Open tickets' });
  }

  const ob = onboardingProgress(input.onboardingDone);
  if (ob.done > 0 && ob.done < ob.total) {
    items.push({ id: 'onboarding', icon: '🧑‍💼', title: 'New joiner checklist in progress', detail: `${ob.done} of ${ob.total} steps done`, action: 'onboarding', cta: 'Continue' });
  }

  const exit = input.exitPlan && upcomingExit(input.exitPlan, today);
  if (exit) {
    items.splice(1, 0, { id: 'exit', icon: '🚪', title: 'Last working day: ' + fmtDate(exit.lastWorkingDay), detail: untilLabel(exit.days).toLowerCase(), action: 'exit', cta: 'Open exit planner' });
  }

  const prob = input.probation && activeProbation(input.probation, today);
  if (prob) {
    const detail = prob.phase === 'upcoming' ? 'Probation has not started yet.' : `${untilLabel(prob.daysLeft).toLowerCase()} · ${prob.percent}% of probation done`;
    items.push({ id: 'probation', icon: '🌱', title: 'Confirmation date: ' + fmtDate(prob.confirmation), detail, action: 'probation', cta: 'Open probation tracker' });
  }

  const h = input.handover && summarize(input.handover, today);
  if (h && h.total > h.done) {
    const flags = [h.overdue ? `${h.overdue} overdue` : '', h.soon ? `${h.soon} due soon` : ''].filter(Boolean).join(' · ');
    items.push({ id: 'handover', icon: '🤝', title: `Handover: ${h.done} of ${h.total} tasks done`, detail: flags || 'On track.', action: 'handover', cta: 'Open handover tracker' });
  }

  return items;
}
