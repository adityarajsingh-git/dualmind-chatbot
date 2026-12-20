import { describe, it, expect, beforeEach, afterEach } from 'vitest'
// @ts-expect-error - plain JS module shared with the Vercel fn, no .d.ts
import { saveTicket, statusFor } from './_saveTicket.js'

describe('saveTicket validation', () => {
  const saved = process.env.MONGODB_URI
  beforeEach(() => { delete process.env.MONGODB_URI })
  afterEach(() => { if (saved) process.env.MONGODB_URI = saved })

  it.each([
    [null, 'body'],
    [[], 'body'],
    ['x', 'body'],
    [{}, 'ticketId'],
    [{ ticketId: '   ' }, 'ticketId'],
    [{ ticketId: 42 }, 'ticketId'],
    [{ ticketId: 'T1', mode: 5 }, 'mode'],
    [{ ticketId: 'T1', feedback: {} }, 'feedback'],
    [{ ticketId: 'T1', initialQuery: ['a'] }, 'initialQuery'],
  ])('rejects %j on field %s', async (body, field) => {
    const r = await saveTicket(body)
    expect(r).toEqual({ ok: false, error: 'invalid_ticket', field })
    expect(statusFor(r)).toBe(400)
  })

  it('skips (200) when valid but no database is configured', async () => {
    const r = await saveTicket({ ticketId: 'T1', feedback: 'x'.repeat(5000) })
    expect(r).toEqual({ ok: false, skipped: 'no_db_configured' })
    expect(statusFor(r)).toBe(200)
  })
})

describe('statusFor', () => {
  it('maps results to HTTP status', () => {
    expect(statusFor({ ok: true })).toBe(201)
    expect(statusFor({ ok: false, error: 'save_failed' })).toBe(500)
  })
})
