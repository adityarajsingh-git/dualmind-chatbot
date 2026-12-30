// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { addCriterion, decisionText, defaultSheet, loadSheet, rankOffers, removeCriterion, saveSheet, setRating, setWeight, validateCriterion } from './offerDecision'
import { addOffer, compareOffers, emptyOfferDraft } from './offers'

const two = () => {
  const a = addOffer([], { ...emptyOfferDraft(), name: 'A', ctc: '1200000' }, new Date(1))
  return compareOffers(addOffer(a, { ...emptyOfferDraft(), name: 'B', ctc: '1200000' }, new Date(2)))
}

describe('offerDecision', () => {
  beforeEach(() => localStorage.clear())

  it('validates criterion labels', () => {
    const s = defaultSheet()
    expect(validateCriterion('', s.criteria)).toBeTruthy()
    expect(validateCriterion('growth', s.criteria)).toMatch(/already/)
    expect(validateCriterion('Take-home', s.criteria)).toMatch(/already/)
    expect(validateCriterion('x'.repeat(31), s.criteria)).toMatch(/under/)
    expect(validateCriterion('Commute', s.criteria)).toBe('')
  })

  it('ranks by weighted rating and shares a rank on ties', () => {
    const rows = two()
    let s = defaultSheet()
    expect(rankOffers(rows, s).map((r) => r.rank)).toEqual([1, 1])
    s = setRating(setRating(s, rows[0].id, 'growth', 2), rows[1].id, 'growth', 5)
    const r = rankOffers(rows, s)
    expect(r[0].name).toBe('B')
    expect(r[1].rank).toBe(2)
    expect(r[0].rated).toBe(2)
    expect(r[0].total).toBe(4)
  })

  it('weights matter and unrated criteria are skipped, not zeroed', () => {
    const rows = two()
    let s = setRating(setRating(defaultSheet(), rows[0].id, 'growth', 5), rows[0].id, 'balance', 1)
    s = setWeight(setWeight(s, 'growth', 5), 'balance', 1)
    const heavy = rankOffers(rows, s).find((x) => x.name === 'A')!.score
    const light = rankOffers(rows, setWeight(setWeight(s, 'growth', 1), 'balance', 5)).find((x) => x.name === 'A')!.score
    expect(heavy).toBeGreaterThan(light)
    expect(rankOffers(rows, defaultSheet())[0].score).toBe(100) // only take-home rated, tied at the top
  })

  it('removing a criterion drops its ratings; ratings clamp and clear', () => {
    const rows = two()
    let s = addCriterion(defaultSheet(), ' Commute ', 5)
    const id = s.criteria[3].id
    s = setRating(s, rows[0].id, id, 9)
    expect(s.ratings[rows[0].id][id]).toBe(5)
    expect(setRating(s, rows[0].id, id, null).ratings[rows[0].id][id]).toBeUndefined()
    expect(removeCriterion(s, id).ratings[rows[0].id][id]).toBeUndefined()
    expect(s.criteria[3].label).toBe('Commute')
  })

  it('persists, survives corrupt data and renders text', () => {
    const rows = two()
    const s = setRating(defaultSheet(), rows[0].id, 'growth', 4)
    saveSheet(s)
    expect(loadSheet()).toEqual(s)
    localStorage.setItem('dualmind.offerDecision', '{bad')
    expect(loadSheet()).toEqual(defaultSheet())
    expect(decisionText(rankOffers(rows, s), s)).toMatch(/2\. A: .*2 of 4 criteria rated/)
  })
})
