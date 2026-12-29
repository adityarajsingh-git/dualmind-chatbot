import { describe, expect, it } from 'vitest';
import { coverLetter, validateCoverLetterInput } from './coverLetter';
import type { JobRole } from '../types';
import type { ExtractedResume } from './resumeParser';

const job: JobRole = { id: '1', title: 'Data Analyst', department: 'Analytics', requirements: ['SQL', 'Excel', 'Tableau'], description: '', experience: '2+ years', location: 'Pune' };
const resume: ExtractedResume = { name: 'Jane', experience: 3, skills: ['SQL', 'Excel'], education: '', location: '', currentRole: 'Junior Analyst' };
const input = { name: ' Jane Doe ', company: 'Acme', hiringManager: '' };

describe('coverLetter', () => {
  it('uses the resume honestly: held skills as held, missing skills as being built', () => {
    const t = coverLetter(input, job, resume);
    expect(t).toContain('Dear Hiring Manager,');
    expect(t).toContain('Data Analyst position at Acme');
    expect(t).toContain('I already work with SQL and Excel');
    expect(t).toContain('actively building my skills in Tableau');
    expect(t).toContain('3 years');
    expect(t.trimEnd().endsWith('Jane Doe')).toBe(true);
  });
  it('works without a resume or optional fields and flags a small experience gap', () => {
    const t = coverLetter({ name: 'Jane', company: '', hiringManager: 'Ms Rao' }, job, null);
    expect(t).toContain('Dear Ms Rao,');
    expect(t).not.toContain(' at ');
    expect(t).not.toContain('I already work');
    expect(coverLetter(input, job, { ...resume, experience: 1 })).toContain('a little under the 2+ years');
  });
  it('requires a name and caps lengths', () => {
    expect(validateCoverLetterInput({ name: ' ', company: '', hiringManager: '' }).name).toBeTruthy();
    expect(validateCoverLetterInput({ name: 'a', company: 'x'.repeat(81), hiringManager: '' }).company).toBeTruthy();
    expect(validateCoverLetterInput(input)).toEqual({});
  });
});
