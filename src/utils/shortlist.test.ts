// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { compareRoles, loadShortlist, saveShortlist, toggleCompare, toggleId, SHORTLIST_KEY } from './shortlist'
import { jobRoles } from '../data/mockData'

beforeEach(() => localStorage.clear())

describe('shortlist storage', () => {
  it('round-trips ids and drops unknown or non-string entries', () => {
    saveShortlist([jobRoles[0].id, 'gone'])
    expect(loadShortlist(jobRoles)).toEqual([jobRoles[0].id])
    localStorage.setItem(SHORTLIST_KEY, JSON.stringify({ v: 1, data: [1, jobRoles[1].id, jobRoles[1].id] }))
    expect(loadShortlist(jobRoles)).toEqual([jobRoles[1].id])
  })
  it('clears the key when empty and resets corrupt data', () => {
    saveShortlist(['a'])
    saveShortlist([])
    expect(localStorage.getItem(SHORTLIST_KEY)).toBeNull()
    localStorage.setItem(SHORTLIST_KEY, '{nope')
    expect(loadShortlist(jobRoles)).toEqual([])
    expect(localStorage.getItem(SHORTLIST_KEY)).toBeNull()
  })
})

describe('toggles', () => {
  it('toggleId adds and removes', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b'])
  })
  it('toggleCompare caps at 3 but always allows removal', () => {
    expect(toggleCompare(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c'])
    expect(toggleCompare(['a', 'b', 'c'], 'b')).toEqual(['a', 'c'])
  })
})

describe('compareRoles', () => {
  const a = { ...jobRoles[0], requirements: ['React', 'SQL'] }
  const b = { ...jobRoles[1], requirements: ['react', 'Go'] }
  it('splits shared and unique requirements case-insensitively', () => {
    const [ca, cb] = compareRoles([a, b], null)
    expect(ca.shared).toEqual(['React'])
    expect(ca.unique).toEqual(['SQL'])
    expect(cb.shared).toEqual(['react'])
    expect(cb.unique).toEqual(['Go'])
    expect(ca.fit).toBeNull()
  })
  it('a single role has no shared skills and scores against a resume', () => {
    const resume = { name: 'x', experience: 5, skills: ['React'], education: '', location: '', currentRole: '' }
    const [c] = compareRoles([a], resume)
    expect(c.shared).toEqual([])
    expect(c.fit?.matchedSkills).toEqual(['React'])
  })
})
