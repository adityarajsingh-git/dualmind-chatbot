// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { guessCategory, parseQuickAdd, runQuickAdd } from './quickAdd'
import { loadClaims } from './claims'
import { loadWins } from './wins'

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
