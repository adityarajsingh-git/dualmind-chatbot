import { describe, expect, it } from 'vitest'
import { buildCaseSheet, caseEmail, casePoints, emptyRaiseDraft, raiseFigures, suggestWins, validateRaise } from './raiseCase'
import type { RaiseDraft } from './raiseCase'
import type { Win } from './wins'

const wins: Win[] = [
  { id: 'a', date: '2026-03-01', text: 'Led migration', impact: 'cut 2 days' },
  { id: 'b', date: '2026-11-01', text: 'Fixed outage', impact: '' },
  { id: 'c', date: '2026-10-01', text: 'Mentored two joiners', impact: '' },
]
const d = (p: Partial<RaiseDraft> = {}): RaiseDraft => ({ ...emptyRaiseDraft(), current: '1000000', target: '1200000', manager: 'Mira', name: 'Asha', ...p })

describe('raiseCase', () => {
  it('validates figures and the promotion role', () => {
    expect(Object.keys(validateRaise(emptyRaiseDraft())).sort()).toEqual(['current', 'target'])
    expect(validateRaise(d({ target: '900000' })).target).toMatch(/more than your current/)
    expect(validateRaise(d({ kind: 'promotion' })).newRole).toBeTruthy()
    expect(validateRaise(d())).toEqual({})
    expect(validateRaise(d({ current: 'abc' })).current).toBeTruthy()
  })

  it('computes the hike and extra take-home', () => {
    const f = raiseFigures(d())
    expect(f.hikePct).toBe(20)
    expect(f.extraYearly).toBe(200000)
    expect(f.extraNetMonthly).toBeGreaterThan(0)
    expect(f.extraNetMonthly).toBeLessThan(200000 / 12)
  })

  it('suggests wins with an impact first, then the newest', () => {
    expect(suggestWins(wins, 2)).toEqual(['a', 'b'])
  })

  it('writes figure-specific points and flags missing numbers', () => {
    const p = casePoints(d({ target: '1400000' }), [wins[1]]).join('\n')
    expect(p).toMatch(/40% more/)
    expect(p).toMatch(/large single step/)
    expect(p).toMatch(/Add a number to at least one win/)
    expect(casePoints(d(), []).join('\n')).toMatch(/Add two or three wins/)
    expect(casePoints(d({ target: '1050000' }), [wins[0]]).join('\n')).toMatch(/normal annual revision/)
  })

  it('builds an email for a promotion with placeholders for blanks', () => {
    const e = caseEmail(d({ kind: 'promotion', newRole: 'Senior Engineer', role: 'Engineer', tenure: '2 years', manager: '', name: '' }), [wins[0]])
    expect(e).toMatch(/Subject: Request for a conversation about a move to Senior Engineer/)
    expect(e).toMatch(/Hi \[Manager\]/)
    expect(e).toMatch(/- Led migration \(impact: cut 2 days\)/)
    expect(e).toMatch(/₹12,00,000 with the Senior Engineer title/)
    expect(e).toMatch(/\[Your name\]/)
    expect(buildCaseSheet(d(), [])).toMatch(/^TALKING POINTS\n- Ask:[\s\S]*EMAIL TO MANAGER\nSubject/)
  })
})
