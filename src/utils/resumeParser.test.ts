import { describe, it, expect, beforeEach } from 'vitest';
import { validateResumeFile, MAX_RESUME_BYTES, scoreJob, improvementTips, rankJobs, buildResumeAnalysis, jobDepartments, filterJobs, loadLastResume, saveLastResume, LAST_RESUME_KEY, type ExtractedResume } from './resumeParser';
import { jobRoles } from '../data/mockData';

describe('validateResumeFile', () => {
  it('accepts normal pdf/doc/docx', () => {
    expect(validateResumeFile({ name: 'cv.PDF', size: 1000 })).toBeNull();
    expect(validateResumeFile({ name: 'cv.docx', size: 1000 })).toBeNull();
  });
  it('rejects empty, oversized and unsupported files', () => {
    expect(validateResumeFile({ name: 'cv.pdf', size: 0 })).toMatch(/empty/);
    expect(validateResumeFile({ name: 'cv.pdf', size: MAX_RESUME_BYTES + 1 })).toMatch(/5 MB/);
    expect(validateResumeFile({ name: 'cv.exe', size: 10 })).toMatch(/Unsupported/);
  });
});

const resume = (skills: string[], experience: number): ExtractedResume => ({
  name: 'T', experience, skills, education: '-', location: '-', currentRole: 'Professional'
});

describe('scoreJob / rankJobs', () => {
  const swe = jobRoles.find((j) => j.title === 'Software Engineer')!;
  it('splits matched and missing skills', () => {
    const r = scoreJob(resume(['react', 'Node.js'], 3), swe);
    expect(r.matchedSkills).toEqual(['React', 'Node.js']);
    expect(r.missingSkills).toEqual(['TypeScript', 'AWS']);
    expect(r.experienceOk).toBe(true);
  });
  it('scores full match 100 and no match with no experience 0', () => {
    expect(scoreJob(resume(swe.requirements, 4), swe).score).toBe(100);
    expect(scoreJob(resume([], 0), swe).score).toBe(0);
  });
  it('flags short experience and ranks best first', () => {
    expect(scoreJob(resume(swe.requirements, 1), swe).experienceOk).toBe(false);
    const ranked = rankJobs(resume(['SQL', 'Python', 'Tableau', 'Statistics'], 3));
    expect(ranked[0].job.title).toBe('Data Analyst');
    expect(ranked.map((r) => r.score)).toEqual([...ranked.map((r) => r.score)].sort((a, b) => b - a));
  });
});

describe('buildResumeAnalysis', () => {
  it('shows scores and skills to build for eligible roles', () => {
    const out = buildResumeAnalysis('cv.pdf', resume(['React', 'JavaScript'], 3));
    expect(out).toContain('Congratulations! You are eligible');
    expect(out).toMatch(/\d+% match/);
    expect(out).toContain('Skills to build:');
  });
  it('lists closest roles when nothing is eligible', () => {
    const out = buildResumeAnalysis('cv.pdf', resume(['Cooking'], 2));
    expect(out).toContain('Closest roles right now');
    expect(out).toContain('missing:');
  });
});

describe('role catalog browsing', () => {
  it('lists distinct departments and filters by one', () => {
    const depts = jobDepartments(jobRoles);
    expect(new Set(depts).size).toBe(depts.length);
    expect(filterJobs(jobRoles, 'All')).toHaveLength(jobRoles.length);
    expect(filterJobs(jobRoles, depts[0]).every((j) => j.department === depts[0])).toBe(true);
    expect(filterJobs(jobRoles, 'Nope')).toEqual([]);
  });
});

describe('last resume persistence', () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k)
    } as Storage;
  });
  const r = { name: 'Asha', experience: 3, skills: ['React'], education: '', location: '', currentRole: '' };
  it('round-trips and clears', () => {
    saveLastResume(r);
    expect(loadLastResume()).toEqual(r);
    saveLastResume(null);
    expect(loadLastResume()).toBeNull();
  });
  it('ignores malformed data', () => {
    mem.set(LAST_RESUME_KEY, '{"name":1}');
    expect(loadLastResume()).toBeNull();
    mem.set(LAST_RESUME_KEY, 'nope');
    expect(loadLastResume()).toBeNull();
  });
});

describe('improvementTips', () => {
  const r: ExtractedResume = { name: 'A', experience: 1, skills: ['React'], education: '', location: '', currentRole: 'Professional' };
  it('lists missing skills and the experience gap for a role', () => {
    const job = jobRoles.find((j) => j.requirements.length > 1 && parseFloat(j.experience) > 1)!;
    const tips = improvementTips(r, scoreJob(r, job));
    expect(tips.some((t) => t.includes('skills'))).toBe(true);
    expect(tips.some((t) => t.includes('Experience gap'))).toBe(true);
  });
  it('is empty when nothing is missing', () => {
    const job = jobRoles[0];
    const full = { ...r, experience: 20, skills: job.requirements };
    expect(improvementTips(full, scoreJob(full, job))).toEqual([]);
  });
  it('appears in the analysis text', () => {
    expect(buildResumeAnalysis('cv.pdf', { ...r, skills: ['Cooking'], experience: 2 })).toContain('💡');
  });
});
