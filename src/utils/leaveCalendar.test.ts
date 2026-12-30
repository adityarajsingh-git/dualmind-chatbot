import { describe, expect, it } from 'vitest'
import { leaveDaysInMonth, monthGrid, shiftMonth } from './leaveCalendar'
import type { LeaveRequest } from './leaveRequests'

const req = (from: string, to: string, extra: Partial<LeaveRequest> = {}): LeaveRequest =>
  ({ id: 'a', type: 'casual', from, to, half: false, days: 1, reason: '', createdAt: '', status: 'requested', ...extra })

describe('monthGrid', () => {
  it('starts on Monday, has full weeks and flags weekends and holidays', () => {
    const g = monthGrid(2027, 1, [])
    expect(g.every((w) => w.length === 7)).toBe(true)
    expect(g[0][0].date).toBe('2026-12-28') // Jan 1 2027 is a Friday
    expect(g[0][0].inMonth).toBe(false)
    expect(g[0][4]).toMatchObject({ date: '2027-01-01', inMonth: true, holiday: "New Year's Day" })
    expect(g[0][5].weekend).toBe(true)
  })
  it('marks open leave only, not cancelled', () => {
    const g = monthGrid(2027, 2, [req('2027-02-02', '2027-02-03'), req('2027-02-10', '2027-02-10', { status: 'cancelled' })])
    const cells = g.flat()
    expect(cells.filter((c) => c.leave).map((c) => c.date)).toEqual(['2027-02-02', '2027-02-03'])
  })
  it('handles a month that fits four weeks', () => {
    expect(monthGrid(2027, 2, []).length).toBe(4) // Feb 2027 starts Monday, 28 days
  })
})

describe('leaveDaysInMonth', () => {
  it('skips weekends and holidays and counts a half day as 0.5', () => {
    // Fri 22 Jan - Tue 26 Jan (Republic Day): Fri, Mon count; Sat, Sun, holiday do not
    expect(leaveDaysInMonth(2027, 1, [req('2027-01-22', '2027-01-26')])).toBe(2)
    expect(leaveDaysInMonth(2027, 2, [req('2027-02-03', '2027-02-03', { half: true })])).toBe(0.5)
  })
  it('counts only the days inside the month for a request that spans two', () => {
    expect(leaveDaysInMonth(2027, 2, [req('2027-01-28', '2027-02-02')])).toBe(2) // Feb 1 and 2
  })
})

describe('shiftMonth', () => {
  it('wraps across years', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 })
  })
})
