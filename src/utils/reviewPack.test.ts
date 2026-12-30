import { describe, expect, it } from 'vitest'
import { availableSections, buildReviewPack } from './reviewPack'
import { defaultProbationForm } from './probation'
import type { PackInput } from './reviewPack'

const today = new Date(2026, 11, 30)
const base = (p: Partial<PackInput> = {}): PackInput => ({
  wins: [{ id: 'w1', date: '2026-11-10', text: 'Shipped billing', impact: 'saved 2h/week' }, { id: 'w2', date: '2026-02-01', text: 'Fixed outage', impact: '' }],
  quarter: '', probation: { join: '2026-10-01', months: '6', done: ['goals'] },
  handover: [{ id: 'h1', title: 'Docs', owner: 'Ravi', due: '', done: true }, { id: 'h2', title: 'Deploys', owner: 'Mira', due: '', done: false }],
  goals: '', sections: { wins: true, probation: true, handover: true }, ...p,
})

describe('reviewPack', () => {
  it('combines the three sections and only completed handover tasks', () => {
    const t = buildReviewPack(base({ goals: ' Lead a project ' }), today)
    expect(t).toMatch(/^Self-review pack: All time/)
    expect(t).toMatch(/ACHIEVEMENTS \(2\)[\s\S]*Shipped billing \(impact: saved 2h\/week\)/)
    expect(t).toMatch(/PROBATION\nJoined 2026-10-01; probation of 6 months, confirmation 2027-04-01/)
    expect(t).toMatch(/30-day check-in: 2026-10-31 \(passed\)/)
    expect(t).toMatch(/Steps completed: agree your probation goals/)
    expect(t).toMatch(/HANDOVER COMPLETED \(1 of 2 tasks\)\n- Docs \(handed to Ravi\)/)
    expect(t).not.toMatch(/Deploys/)
    expect(t).toMatch(/GOALS FOR THE NEXT PERIOD\nLead a project/)
  })

  it('filters wins by quarter and honours section switches', () => {
    const t = buildReviewPack(base({ quarter: '2026-Q4', sections: { wins: true, probation: false, handover: false } }), today)
    expect(t).toMatch(/2026 Q4/)
    expect(t).toMatch(/ACHIEVEMENTS \(1\)/)
    expect(t).not.toMatch(/Fixed outage|PROBATION|HANDOVER/)
  })

  it('reports availability and returns empty text with nothing to say', () => {
    const empty = base({ wins: [], probation: defaultProbationForm(), handover: [] })
    expect(availableSections(empty)).toEqual({ wins: false, probation: false, handover: false })
    expect(buildReviewPack({ ...empty, goals: 'only goals' }, today)).toBe('')
    expect(availableSections(base({ quarter: '2025-Q1' })).wins).toBe(false)
  })
})
