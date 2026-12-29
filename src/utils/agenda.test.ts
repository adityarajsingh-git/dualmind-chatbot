import { describe, expect, it } from 'vitest';
import { agendaIcs, buildAgenda } from './agenda';
import type { Application } from './applications';
import type { LeaveRequest } from './leaveRequests';

const today = new Date(2026, 11, 30, 10, 0);
const app = (over: Partial<Application>): Application => ({ ref: 'R1', jobId: 'j', jobTitle: 'Dev', name: 'A', email: 'a@b.co', phone: '', note: '', appliedAt: '2026-12-01', ...over });
const leave = (over: Partial<LeaveRequest>): LeaveRequest => ({ id: 'l1', type: 'casual', from: '2027-01-11', to: '2027-01-12', half: false, days: 2, reason: '', createdAt: '2026-12-29T00:00:00Z', status: 'requested', ...over });

describe('agenda', () => {
  it('collects future items only, soonest first', () => {
    const ev = buildAgenda({
      applications: [app({ interview: { start: '2027-01-05T15:30', minutes: 45, where: 'Meet, room 2' } }), app({ ref: 'P', interview: { start: '2026-12-01T10:00', minutes: 30, where: '' } })],
      leaveRequests: [leave({}), leave({ id: 'x', status: 'cancelled' }), leave({ id: 'old', from: '2026-12-01', to: '2026-12-02' })],
      exitPlan: { resign: '2027-01-04', notice: '30', serve: '', done: [] },
      includeHolidays: true,
    }, today);
    expect(ev.filter((e) => e.kind === 'interview')).toHaveLength(1);
    expect(ev.filter((e) => e.kind === 'leave')).toHaveLength(1);
    expect(ev.filter((e) => e.kind === 'exit')).toHaveLength(1);
    const dates = ev.map((e) => e.start ? e.start.getTime() : new Date(e.firstDay!).getTime());
    expect([...dates].sort((a, b) => a - b)).toEqual(dates);
  });

  it('leaves holidays out unless asked and returns no file when empty', () => {
    expect(buildAgenda({ applications: [], leaveRequests: [] }, today)).toEqual([]);
    expect(agendaIcs([])).toBeNull();
  });

  it('writes timed and all-day events with escaped text and an exclusive end date', () => {
    const ics = agendaIcs(buildAgenda({
      applications: [app({ interview: { start: '2027-01-05T15:30', minutes: 45, where: 'Meet, room 2' } })],
      leaveRequests: [leave({})],
    }, today), new Date('2026-12-30T10:00:00Z'))!;
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20270105T153000');
    expect(ics).toContain('DTEND:20270105T161500');
    expect(ics).toContain('LOCATION:Meet\\, room 2');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270111');
    expect(ics).toContain('DTEND;VALUE=DATE:20270113');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
  });
});

describe('agenda with probation', () => {
  it('adds the upcoming probation milestones as all-day events', () => {
    const ev = buildAgenda({ applications: [], leaveRequests: [], probation: { join: '2026-10-01', months: '6', done: [] } }, today);
    expect(ev.map((e) => e.uid)).toEqual(['probation-review@dualmind.local', 'probation-feedback@dualmind.local', 'probation-confirmation@dualmind.local']);
    expect(ev.at(-1)?.title).toBe('Probation ends: confirmation due');
  });
});
