import { describe, expect, it } from 'vitest'
import { matchJobDescription } from './jdMatch'
import { jobRoles } from '../data/mockData'

const [a, b] = jobRoles[0].requirements
const resume = { name: 'J', experience: 2, skills: [a], education: '', location: '', currentRole: '' }

import { bulletSkills } from './jdMatch'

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

describe('free-form skills', () => {
  const jd = `About us\n- We are great and friendly folks\nRequirements:\n- Kubernetes\n- Stakeholder storytelling\n- 5+ years of experience in the field\n- Strong ability to manage a large number of competing priorities\n\nBenefits:\n- Free lunch`
  it('reads short bullets under a requirements heading only', () => {
    expect(bulletSkills(jd)).toEqual(['Kubernetes', 'Stakeholder storytelling'])
  })
  it('recognises extra vocabulary and free-form bullets in the match', () => {
    const m = matchJobDescription({ ...resume, skills: ['Kubernetes'] }, jd)
    expect(m.covered).toEqual(['Kubernetes'])
    expect(m.gaps).toEqual(['Stakeholder storytelling'])
    expect(m.score).not.toBeNull()
  })
  it('does not match JavaScript as Java', () => {
    const m = matchJobDescription(resume, 'We use JavaScript every single day here.')
    expect(m.required).toEqual(['JavaScript'])
  })
})
