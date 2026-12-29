import type { JobRole } from '../types';
import type { ExtractedResume } from './resumeParser';
import { scoreJob } from './resumeParser';

export interface CoverLetterInput {
  name: string;
  company: string; // optional
  hiringManager: string; // optional
}

export const MAX_FIELD = 80;
const MAX_LISTED = 4;

/** Field errors keyed name | company | hiringManager. Only the name is required. */
export function validateCoverLetterInput(i: CoverLetterInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!i.name.trim()) e.name = 'Enter your name so the letter can be signed';
  for (const k of ['name', 'company', 'hiringManager'] as const) if (i[k].length > MAX_FIELD) e[k] = `Keep this under ${MAX_FIELD} characters`;
  return e;
}

const joinList = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const years = (n: number) => `${n % 1 === 0 ? n : n.toFixed(1)} ${n === 1 ? 'year' : 'years'}`;

/**
 * A short cover letter for one catalog role. Uses the analysed resume when there is one (skills the role asks for,
 * experience, current role) and stays honest about gaps: missing skills are phrased as "building", never as held.
 * Call only with valid input.
 */
export function coverLetter(i: CoverLetterInput, job: JobRole, resume: ExtractedResume | null): string {
  const company = i.company.trim();
  const manager = i.hiringManager.trim();
  const body: string[] = [
    `I am writing to apply for the ${job.title} position${company ? ` at ${company}` : ''}. ` +
      `The role in ${job.department} (${job.location}) matches the work I want to do next.`,
  ];
  if (resume) {
    const s = scoreJob(resume, job);
    const bits: string[] = [];
    if (resume.currentRole.trim()) bits.push(`I currently work as ${resume.currentRole.trim()}`);
    if (resume.experience > 0) bits.push(`I bring ${years(resume.experience)} of experience${s.experienceOk ? '' : `, a little under the ${job.experience} you ask for, and I learn quickly`}`);
    if (bits.length) body.push(`${bits.join(', and ')}.`);
    if (s.matchedSkills.length) body.push(`Your requirements include ${joinList(job.requirements.slice(0, MAX_LISTED))}. I already work with ${joinList(s.matchedSkills.slice(0, MAX_LISTED))}.`);
    if (s.missingSkills.length) body.push(`I am actively building my skills in ${joinList(s.missingSkills.slice(0, 2))}.`);
  } else {
    body.push(`Your requirements include ${joinList(job.requirements.slice(0, MAX_LISTED))}, and I would be glad to talk about how my background fits them.`);
  }
  body.push('I would welcome the chance to discuss how I can contribute to your team. Thank you for your time and consideration.');
  return [`Dear ${manager || 'Hiring Manager'},`, '', `Subject: Application for ${job.title}`, '', ...body.flatMap(p => [p, '']), 'Sincerely,', i.name.trim()].join('\n') + '\n';
}
