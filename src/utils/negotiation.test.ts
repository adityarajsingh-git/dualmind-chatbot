// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import { counterEmail, emptyNegotiation, loadNegotiations, saveNegotiations, scenarios, suggestFigures, talkingPoints, validateNegotiation } from './negotiation'
import type { Offer } from './offers'

const offer: Offer = { id: 'o1', name: 'Acme', ctc: 1_200_000, variablePct: 10, joiningDate: '', noticeDays: 60 }

describe('negotiation', () => {
  beforeEach(() => localStorage.clear())

  it('suggests rounded figures above the offer', () => {
    expect(suggestFigures(offer)).toEqual({ floor: '1260000', target: '1380000' })
  })

  it('validates target, floor and optional current', () => {
    expect(validateNegotiation(offer, emptyNegotiation(offer))).toEqual({})
    expect(validateNegotiation(offer, { ...emptyNegotiation(offer), target: '1100000' }).target).toMatch(/more than the offer/)
    expect(validateNegotiation(offer, { ...emptyNegotiation(offer), floor: '1500000' }).floor).toMatch(/above your target/)
    expect(validateNegotiation(offer, { ...emptyNegotiation(offer), target: '' }).target).toBeTruthy()
    expect(validateNegotiation(offer, { ...emptyNegotiation(offer), current: 'abc' }).current).toBeTruthy()
    expect(validateNegotiation(offer, { ...emptyNegotiation(offer), reason: 'x'.repeat(300) }).reason).toBeTruthy()
  })

  it('builds scenarios with uplift and hike', () => {
    const rows = scenarios(offer, { ...emptyNegotiation(offer), current: '1000000' })
    expect(rows.map(r => r.label)).toEqual(['Offer', 'Lowest I would accept', 'My target'])
    expect(rows[0].upliftPct).toBe(0)
    expect(rows[2].upliftPct).toBe(15)
    expect(rows[2].hikePct).toBe(38)
    expect(rows[2].netMonthly).toBeGreaterThan(rows[0].netMonthly)
    expect(scenarios(offer, emptyNegotiation(offer))[2].hikePct).toBeNull()
  })

  it('gives talking points tied to the offer', () => {
    const pts = talkingPoints(offer, { ...emptyNegotiation(offer), target: '1800000' }).join(' ')
    expect(pts).toMatch(/50% above the offer/)
    expect(pts).toMatch(/10% of this CTC is variable/)
    expect(pts).toMatch(/60 days of notice/)
  })

  it('writes the counter email with a name and an optional reason', () => {
    const mail = counterEmail(offer, { ...emptyNegotiation(offer), name: 'Asha', reason: 'my current package is higher.' })
    expect(mail).toMatch(/₹13,80,000\. My current package is higher\./)
    expect(mail).toMatch(/₹1,80,000 more/)
    expect(mail.trim().endsWith('Asha')).toBe(true)
    expect(counterEmail(offer, emptyNegotiation(offer))).toMatch(/\[Your name\]/)
  })

  it('round-trips storage and drops bad data', () => {
    saveNegotiations({ o1: { ...emptyNegotiation(offer), name: 'Asha' } })
    expect(loadNegotiations().o1.name).toBe('Asha')
    localStorage.setItem('dualmind.negotiation', '{bad')
    expect(loadNegotiations()).toEqual({})
  })
})
