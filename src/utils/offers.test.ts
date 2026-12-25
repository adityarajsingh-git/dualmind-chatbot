// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import { offersToCsv, offersToText, addOffer, compareOffers, daysUntilJoining, emptyOfferDraft, loadOffers, MAX_OFFERS, removeOffer, saveOffers, validateOffer } from './offers'

const draft = (o: Partial<ReturnType<typeof emptyOfferDraft>>) => ({ ...emptyOfferDraft(), name: 'Acme', ctc: '1200000', ...o })

describe('offers', () => {
  beforeEach(() => localStorage.clear())

  it('validates fields', () => {
    expect(validateOffer(draft({}))).toEqual({})
    expect(Object.keys(validateOffer(emptyOfferDraft()))).toEqual(['name', 'ctc'])
    expect(validateOffer(draft({ variablePct: '101' })).variablePct).toBeTruthy()
    expect(validateOffer(draft({ noticeDays: '9x' })).noticeDays).toBeTruthy()
    expect(validateOffer(draft({ joiningDate: '2024-13-40' })).joiningDate).toBeTruthy()
  })

  it('adds, caps and removes', () => {
    let list = addOffer([], draft({ ctc: '12,00,000', noticeDays: '60' }))
    expect(list[0]).toMatchObject({ ctc: 1200000, noticeDays: 60, variablePct: 0 })
    for (let i = 0; i < 8; i++) list = addOffer(list, draft({ name: `O${i}` }))
    expect(list.length).toBe(MAX_OFFERS)
    expect(removeOffer(list, list[0].id).length).toBe(MAX_OFFERS - 1)
  })

  it('compares take-home on the fixed part and flags the best offer', () => {
    const a = addOffer([], draft({ name: 'A', ctc: '1200000' }))
    const both = addOffer(a, draft({ name: 'B', ctc: '1200000', variablePct: '20' }), new Date(1))
    const rows = compareOffers(both)
    expect(rows[0].best).toBe(true)
    expect(rows[1].best).toBe(false)
    expect(rows[1].variableYearly).toBe(240000)
    expect(rows[1].fixedYearly).toBe(960000)
    expect(rows[1].netVsBest).toBeLessThan(0)
    expect(rows[0].netVsBest).toBe(0)
    expect(compareOffers(a)[0].best).toBe(false) // a single offer has nothing to beat
  })

  it('counts days to joining', () => {
    const o = addOffer([], draft({ joiningDate: '2025-01-10' }))[0]
    expect(daysUntilJoining(o, new Date(2025, 0, 1))).toBe(9)
    expect(daysUntilJoining({ ...o, joiningDate: '' })).toBeNull()
  })

  it('round-trips storage and drops bad entries', () => {
    saveOffers(addOffer([], draft({})))
    expect(loadOffers().length).toBe(1)
    localStorage.setItem('dualmind.offers', JSON.stringify({ v: 1, data: [{ id: 'x', name: 'n', ctc: -5, variablePct: 0 }] }))
    expect(loadOffers()).toEqual([])
  })
})

describe('offer export', () => {
  it('builds csv and text with the best offer marked', () => {
    let list = addOffer([], draft({ name: 'A', ctc: '1200000' }))
    list = addOffer(list, draft({ name: 'B', ctc: '1800000' }))
    const rows = compareOffers(list)
    const csv = offersToCsv(rows)
    expect(csv.split('\r\n')[0]).toBe(',A,B')
    expect(csv).toContain('Yearly CTC (INR),1200000,1800000')
    const text = offersToText(rows)
    expect(text).toMatch(/- B \[highest take-home\]/)
    expect(text).not.toMatch(/- A \[/)
  })
})
