// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest'
import { addReferee, agreedList, emptyRefereeDraft, forApplication, loadReferees, MAX_REFEREES, removeReferee, REFEREES_KEY, requestDraft, saveReferees, setRefereeStatus, summary, validateReferee } from './referees'

const draft = (o: Partial<ReturnType<typeof emptyRefereeDraft>> = {}) => ({ ...emptyRefereeDraft(), name: 'Meera Rao', relationship: 'Former manager at Acme', ...o })

describe('referees', () => {
  beforeEach(() => localStorage.clear())

  it('validates required fields and lengths', () => {
    expect(validateReferee(draft())).toEqual({})
    expect(Object.keys(validateReferee(emptyRefereeDraft()))).toEqual(['name', 'relationship'])
    expect(validateReferee(draft({ note: 'x'.repeat(201) })).note).toBeTruthy()
  })

  it('adds as "to ask" on top, caps the list, changes status and removes', () => {
    let list = addReferee([], draft({ contact: ' m@x.io ' }), 1)
    expect(list[0]).toMatchObject({ status: 'to-ask', contact: 'm@x.io' })
    list = addReferee(list, draft({ name: 'Second' }), 2)
    expect(list[0].name).toBe('Second')
    list = setRefereeStatus(list, list[0].id, 'agreed')
    expect(summary(list)).toEqual({ agreed: 1, waiting: 0, toAsk: 1, declined: 0 })
    for (let i = 0; i < 30; i++) list = addReferee(list, draft({ name: `N${i}` }), 10 + i)
    expect(list).toHaveLength(MAX_REFEREES)
    expect(removeReferee(list, list[0].id)).toHaveLength(MAX_REFEREES - 1)
  })

  it('filters by application and keeps "any application" referees', () => {
    const list = [...addReferee(addReferee([], draft({ applicationRef: 'APP-1' }), 1), draft({ name: 'Any' }), 2)]
    expect(forApplication(list, 'APP-1')).toHaveLength(2)
    expect(forApplication(list, 'APP-2').map(r => r.name)).toEqual(['Any'])
  })

  it('drafts a request with the first name, role and sign-off', () => {
    const r = addReferee([], draft(), 1)[0]
    const text = requestDraft(r, 'Asha', 'Data Analyst')
    expect(text).toContain('Dear Meera,')
    expect(text).toContain('the Data Analyst role')
    expect(text).toContain('Former manager at Acme')
    expect(text.trim().endsWith('Asha')).toBe(true)
    expect(requestDraft(r, '', '')).toMatch(/a new role[\s\S]*\[Your name\]/)
  })

  it('lists only agreed referees', () => {
    let list = addReferee([], draft({ contact: 'm@x.io' }), 1)
    expect(agreedList(list)).toBe('')
    list = setRefereeStatus(list, list[0].id, 'agreed')
    expect(agreedList(list)).toBe('Meera Rao, Former manager at Acme, m@x.io')
  })

  it('round-trips storage, drops bad rows, clears the key when empty', () => {
    saveReferees(addReferee([], draft(), 1))
    expect(loadReferees()).toHaveLength(1)
    localStorage.setItem(REFEREES_KEY, JSON.stringify({ v: 1, data: [{ id: 'a', name: 'X', relationship: 'Y', status: 'bogus' }, { id: 'b', name: 'Ok', relationship: 'Peer', status: 'asked' }] }))
    expect(loadReferees().map(r => r.name)).toEqual(['Ok'])
    saveReferees([])
    expect(localStorage.getItem(REFEREES_KEY)).toBeNull()
  })
})
