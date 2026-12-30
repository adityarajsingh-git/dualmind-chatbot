// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { guessCategory, parseQuickAdd, runQuickAdd } from './quickAdd'
import { loadClaims } from './claims'
import { loadWins } from './wins'
import { loadWorkLog } from './workLog'
import { loadHandover } from './handover'
import { loadLeaveRequests } from './leaveRequests'

beforeEach(() => localStorage.clear())

describe('parseQuickAdd', () => {
  it('reads wins in a few phrasings', () => {
    expect(parseQuickAdd('log a win: shipped the payroll fix')).toEqual({ kind: 'win', text: 'shipped the payroll fix' })
    expect(parseQuickAdd('Win - cut build time by 40%')).toEqual({ kind: 'win', text: 'cut build time by 40%' })
  })
  it('reads expenses with a guessed category', () => {
    expect(parseQuickAdd('add expense 450 cab')).toEqual({ kind: 'expense', amount: '450', category: 'Travel', note: 'cab' })
    expect(parseQuickAdd('log expense of ₹1,200.50 for team lunch')).toEqual({ kind: 'expense', amount: '1,200.50', category: 'Meals', note: 'team lunch' })
    expect(parseQuickAdd('add expense 99')).toMatchObject({ category: 'Other', note: '' })
  })
  it('reads wfh, task and leave commands', () => {
    expect(parseQuickAdd('wfh today')).toEqual({ kind: 'wfh', when: 'today', hours: '8' })
    expect(parseQuickAdd('log wfh yesterday 6 hours')).toEqual({ kind: 'wfh', when: 'yesterday', hours: '6' })
    expect(parseQuickAdd('task: send the vendor keys to Sam')).toEqual({ kind: 'task', title: 'send the vendor keys', owner: 'Sam' })
    expect(parseQuickAdd('handover task: close the audit')).toEqual({ kind: 'task', title: 'close the audit', owner: '' })
    expect(parseQuickAdd('request sick leave tomorrow')).toEqual({ kind: 'leave', type: 'sick', from: 'tomorrow', to: '' })
    expect(parseQuickAdd('take leave 2027-01-20 to 2027-01-21')).toEqual({ kind: 'leave', type: 'casual', from: '2027-01-20', to: '2027-01-21' })
  })
  it('does not treat a bare policy word or question as a command', () => {
    for (const t of ['wfh', 'work from home', 'wfh policy', 'how do I request leave', 'leave tomorrow']) expect(parseQuickAdd(t)).toBeNull()
  })
  it('leaves normal questions alone', () => {
    for (const t of ['how do I claim an expense', 'what is a win-win policy', 'add expense', 'log a win', 'expense policy 450']) expect(parseQuickAdd(t)).toBeNull()
  })
})

describe('guessCategory', () => {
  it('falls back to Other', () => expect(guessCategory('gift')).toBe('Other'))
})

describe('runQuickAdd', () => {
  const today = new Date(2026, 11, 30)
  it('saves a win and undoes it', () => {
    const r = runQuickAdd({ kind: 'win', text: 'Closed the audit' }, today)
    expect(loadWins().map((w) => w.text)).toEqual(['Closed the audit'])
    r.undo!()
    expect(loadWins()).toEqual([])
  })
  it('saves a claim and undo removes only that claim', () => {
    runQuickAdd({ kind: 'expense', amount: '100', category: 'Meals', note: 'tea' }, new Date(2026, 11, 29))
    const r = runQuickAdd({ kind: 'expense', amount: '450', category: 'Travel', note: 'cab' }, today)
    expect(loadClaims().length).toBe(2)
    expect(r.reply).toContain('₹450')
    r.undo!()
    expect(loadClaims().map((c) => c.note)).toEqual(['tea'])
  })
  it('refuses a bad amount or an overlong win and saves nothing', () => {
    const a = runQuickAdd({ kind: 'expense', amount: '0', category: 'Other', note: '' }, today)
    const b = runQuickAdd({ kind: 'win', text: 'x'.repeat(300) }, today)
    expect(a.undo).toBeNull(); expect(b.undo).toBeNull()
    expect(a.reply).toContain('did not save')
    expect(loadClaims()).toEqual([]); expect(loadWins()).toEqual([])
  })
})

describe('runQuickAdd: wfh, task, leave', () => {
  const today = new Date(2027, 0, 5) // Tuesday
  it('logs wfh and undo restores the earlier entry for that day', () => {
    localStorage.setItem('dualmind.workLog', JSON.stringify({ v: 1, data: { days: [{ date: '2027-01-05', place: 'office', hours: 9 }], wfhLimit: 0 } }))
    const r = runQuickAdd({ kind: 'wfh', when: 'today', hours: '8' }, today)
    expect(loadWorkLog().days[0]).toMatchObject({ place: 'wfh', hours: 8 })
    expect(r.reply).toContain('replaced')
    r.undo!()
    expect(loadWorkLog().days[0]).toMatchObject({ place: 'office', hours: 9 })
  })
  it('rejects wfh hours that are not half-hour steps', () => {
    expect(runQuickAdd({ kind: 'wfh', when: 'today', hours: '7.3' }, today).undo).toBeNull()
  })
  it('adds a handover task, asks for an owner when missing, and undoes', () => {
    expect(runQuickAdd({ kind: 'task', title: 'Close audit', owner: '' }, today).reply).toContain('Who takes')
    expect(loadHandover()).toEqual([])
    const r = runQuickAdd({ kind: 'task', title: 'Close audit', owner: 'Sam' }, today)
    expect(loadHandover()[0]).toMatchObject({ title: 'Close audit', owner: 'Sam' })
    r.undo!()
    expect(loadHandover()).toEqual([])
  })
  it('requests leave for tomorrow, blocks overlap and weekend-only dates, and undoes', () => {
    const r = runQuickAdd({ kind: 'leave', type: 'casual', from: 'tomorrow', to: '' }, today)
    expect(loadLeaveRequests()[0]).toMatchObject({ from: '2027-01-06', to: '2027-01-06', days: 1, type: 'casual' })
    expect(runQuickAdd({ kind: 'leave', type: 'sick', from: '2027-01-06', to: '' }, today).reply).toContain('overlaps')
    expect(runQuickAdd({ kind: 'leave', type: 'casual', from: '2027-01-09', to: '2027-01-10' }, today).undo).toBeNull()
    expect(runQuickAdd({ kind: 'leave', type: 'casual', from: '2027-02-30', to: '' }, today).reply).toContain('not a real date')
    r.undo!()
    expect(loadLeaveRequests()).toEqual([])
  })
})
