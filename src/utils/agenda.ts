import type { Application } from './applications';
import { fold, icsLocal, icsText } from './applications';
import type { ExitForm } from './exitPlan';
import { calculateExit, validateExitForm } from './exitPlan';
import type { ProbationForm } from './probation';
import { activeProbation } from './probation';
import { daysUntil, upcomingHolidays } from './holidays';
import { LEAVE_TYPES } from './leaveBalance';
import type { LeaveRequest } from './leaveRequests';
import { parseDate, toIso } from './leaveRequests';

export interface AgendaEvent {
  uid: string;
  kind: 'interview' | 'leave' | 'holiday' | 'exit' | 'probation';
  title: string;
  /** Timed events carry a start Date and minutes; all-day events carry first/last day as YYYY-MM-DD */
  start?: Date;
  minutes?: number;
  firstDay?: string;
  lastDay?: string;
  where?: string;
}

export interface AgendaInput {
  applications: Application[];
  leaveRequests: LeaveRequest[];
  exitPlan?: ExitForm;
  probation?: ProbationForm;
  includeHolidays?: boolean;
}

const LOCAL_DT_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Everything dated that the user has in flight and that is still ahead, soonest first. Built only from stored data. */
export function buildAgenda(input: AgendaInput, today: Date = new Date()): AgendaEvent[] {
  const ev: AgendaEvent[] = [];
  for (const a of input.applications) {
    const m = a.interview && LOCAL_DT_RE.exec(a.interview.start);
    if (!a.interview || !m) continue;
    const start = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    if (Number.isNaN(start.getTime()) || start.getTime() <= today.getTime()) continue;
    ev.push({ uid: `${a.ref}@dualmind.local`, kind: 'interview', title: `Interview: ${a.jobTitle}`, start, minutes: a.interview.minutes, where: a.interview.where });
  }
  for (const r of input.leaveRequests) {
    if (r.status !== 'requested' || daysUntil(r.to, today) < 0 || !parseDate(r.from) || !parseDate(r.to)) continue;
    const label = LEAVE_TYPES.find((t) => t.key === r.type)?.label ?? 'Leave';
    ev.push({ uid: `leave-${r.id}@dualmind.local`, kind: 'leave', title: `Leave: ${label}${r.half ? ' (half day)' : ''}`, firstDay: r.from, lastDay: r.to });
  }
  if (input.includeHolidays) {
    for (const h of upcomingHolidays(null, today)) ev.push({ uid: `holiday-${h.date}@dualmind.local`, kind: 'holiday', title: h.name, firstDay: h.date, lastDay: h.date });
  }
  if (input.exitPlan && Object.keys(validateExitForm(input.exitPlan)).length === 0) {
    const lwd = calculateExit(input.exitPlan, null, null).lastWorkingDay;
    if (daysUntil(lwd, today) >= 0) ev.push({ uid: 'exit@dualmind.local', kind: 'exit', title: 'Last working day', firstDay: lwd, lastDay: lwd });
  }
  const prob = input.probation && activeProbation(input.probation, today);
  if (prob) {
    for (const m of prob.milestones) {
      if (daysUntil(m.date, today) < 0) continue;
      ev.push({ uid: `probation-${m.id}@dualmind.local`, kind: 'probation', title: m.id === 'confirmation' ? 'Probation ends: confirmation due' : `Probation: ${m.label}`, firstDay: m.date, lastDay: m.date });
    }
  }
  const key = (e: AgendaEvent) => e.start ? icsLocal(e.start) : e.firstDay!.replace(/-/g, '') + 'T000000';
  return ev.sort((a, b) => key(a).localeCompare(key(b)));
}

const dayStamp = (iso: string) => iso.replace(/-/g, '');
const dayAfter = (iso: string) => { const d = parseDate(iso)!; d.setDate(d.getDate() + 1); return dayStamp(toIso(d)); };

/** One iCalendar file for the whole agenda (floating times, all-day events end the day after). Null when there is nothing to export. */
export function agendaIcs(events: AgendaEvent[], now: Date = new Date()): string | null {
  if (events.length === 0) return null;
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DualMind//Agenda//EN', 'CALSCALE:GREGORIAN'];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`);
    if (e.start) {
      lines.push(`DTSTART:${icsLocal(e.start)}`, `DTEND:${icsLocal(new Date(e.start.getTime() + (e.minutes ?? 30) * 60_000))}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${dayStamp(e.firstDay!)}`, `DTEND;VALUE=DATE:${dayAfter(e.lastDay!)}`);
    }
    lines.push(`SUMMARY:${icsText(e.title)}`);
    if (e.where) lines.push(`LOCATION:${icsText(e.where)}`);
    lines.push(`DESCRIPTION:${icsText('Personal reminder from DualMind, not confirmed by the employer or HR.')}`);
    if (e.kind === 'interview') lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Interview in 1 hour', 'TRIGGER:-PT1H', 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
