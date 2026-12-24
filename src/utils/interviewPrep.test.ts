// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { jobRoles } from '../data/mockData';
import {
  prepQuestions, countQuestions, prepJobs, togglePrepared, loadPrepProgress, savePrepProgress, PREP_KEY,
} from './interviewPrep';
import type { Application } from './applications';

beforeEach(() => localStorage.clear());

describe('prepQuestions', () => {
  it('has one skill question per requirement and unique ids', () => {
    const job = jobRoles[0];
    const sections = prepQuestions(job);
    const skills = sections.find((s) => s.title.startsWith('Skills'))!;
    expect(skills.questions).toHaveLength(job.requirements.length);
    expect(skills.questions[0].text).toContain(job.requirements[0]);
    const ids = sections.flatMap((s) => s.questions.map((q) => q.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(countQuestions(sections)).toBe(ids.length);
  });
});

describe('prepJobs', () => {
  it('lists applied roles first', () => {
    const apps = [{ jobId: jobRoles[3].id }] as Application[];
    const list = prepJobs(jobRoles, apps);
    expect(list[0]).toEqual({ job: jobRoles[3], applied: true });
    expect(list).toHaveLength(jobRoles.length);
    expect(list.filter((x) => x.applied)).toHaveLength(1);
  });
});

describe('progress', () => {
  it('toggles on and off', () => {
    let p = togglePrepared({}, '1', 'intro');
    expect(p['1']).toEqual(['intro']);
    p = togglePrepared(p, '1', 'intro');
    expect(p['1']).toEqual([]);
  });
  it('round-trips and removes the key when empty', () => {
    savePrepProgress({ '1': ['intro'] });
    expect(loadPrepProgress()).toEqual({ '1': ['intro'] });
    savePrepProgress({ '1': [] });
    expect(localStorage.getItem(PREP_KEY)).toBeNull();
  });
  it('resets corrupt data instead of throwing', () => {
    localStorage.setItem(PREP_KEY, '{nope');
    expect(loadPrepProgress()).toEqual({});
    expect(localStorage.getItem(PREP_KEY)).toBeNull();
  });
});
