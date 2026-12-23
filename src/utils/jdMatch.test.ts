import { describe, expect, it } from 'vitest'
import { matchJobDescription } from './jdMatch'
import { jobRoles } from '../data/mockData'

const [a, b] = jobRoles[0].requirements
const resume = { name: 'J', experience: 2, skills: [a], education: '', location: '', currentRole: '' }

describe('matchJobDescription', () => {
  it('splits known skills into covered and gaps and checks experience', () => {
    const m = matchJobDescription(resume, `We need ${a} and ${b}. 3+ years of experience.`)
    expect(m.covered).toEqual([a])
    expect(m.gaps).toContain(b)
    expect(m.requiredYears).toBe(3)
    expect(m.experienceOk).toBe(false)
    expect(m.score).toBeGreaterThan(0)
    expect(m.score).toBeLessThan(100)
  })
  it('returns a null score and unknown experience when nothing is recognised', () => {
    const m = matchJobDescription(resume, 'Looking for a friendly person.')
    expect(m.required).toEqual([])
    expect(m.score).toBeNull()
    expect(m.experienceOk).toBeNull()
  })
})
