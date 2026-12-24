import { describe, expect, it } from 'vitest'
import { buildChecklist, checklistProgress } from './checklist'
import { jobRoles } from '../data/mockData'
import { prepQuestions } from './interviewPrep'
import type { Application } from './applications'

const app = { ref: 'APP-1', jobId: jobRoles[0].id, jobTitle: jobRoles[0].title, name: 'J', email: 'j@x.io', phone: '', note: '', appliedAt: new Date().toISOString() } as Application
const base = { hasResume: false, shortlist: [], applications: [], prep: {}, jobs: jobRoles }
const ids = (items: ReturnType<typeof buildChecklist>) => items.filter((i) => i.done).map((i) => i.id)

describe('buildChecklist', () => {
  it('starts with nothing done', () => {
    expect(checklistProgress(buildChecklist(base))).toEqual({ done: 0, total: 4 })
  })
  it('derives each step from existing data', () => {
    expect(ids(buildChecklist({ ...base, hasResume: true, shortlist: ['1'], applications: [app] }))).toEqual(['resume', 'roles', 'apply'])
  })
  it('needs every question of an applied role for prep', () => {
    const all = prepQuestions(jobRoles[0]).flatMap((s) => s.questions.map((q) => q.id))
    const partial = { [jobRoles[0].id]: all.slice(1) }
    expect(ids(buildChecklist({ ...base, applications: [app], prep: partial }))).toEqual(['apply'])
    expect(ids(buildChecklist({ ...base, applications: [app], prep: { [jobRoles[0].id]: all } }))).toEqual(['apply', 'prep'])
  })
  it('ignores finished prep for a role the user did not apply to', () => {
    const all = prepQuestions(jobRoles[0]).flatMap((s) => s.questions.map((q) => q.id))
    expect(ids(buildChecklist({ ...base, prep: { [jobRoles[0].id]: all } }))).toEqual([])
  })
})
