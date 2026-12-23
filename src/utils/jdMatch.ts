import { parseExperience, skillsInText, type ExtractedResume } from './resumeParser';

export const MAX_JD_CHARS = 6000;

export interface JdMatch {
  /** Skills from the known catalog vocabulary found in the description. */
  required: string[];
  covered: string[];
  gaps: string[];
  /** Years the description asks for, or null when it does not say. */
  requiredYears: number | null;
  experienceOk: boolean | null;
  /** 0-100, same 70/30 weighting as role scoring; null when no known skill was found. */
  score: number | null;
}

const overlaps = (a: string, b: string) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x.includes(y) || y.includes(x);
};

// Only skills in the job-catalog vocabulary are recognised (ponytail: no free-form skill extraction).
export function matchJobDescription(resume: ExtractedResume, jd: string): JdMatch {
  const required = skillsInText(jd);
  const covered = required.filter((r) => resume.skills.some((s) => overlaps(s, r)));
  const gaps = required.filter((r) => !covered.includes(r));
  const requiredYears = parseExperience(jd);
  const experienceOk = requiredYears === null ? null : resume.experience >= requiredYears;
  let score: number | null = null;
  if (required.length) {
    const skillPart = covered.length / required.length;
    const expPart = requiredYears ? Math.min(resume.experience / requiredYears, 1) : 1;
    score = Math.round((skillPart * 0.7 + expPart * 0.3) * 100);
  }
  return { required, covered, gaps, requiredYears, experienceOk, score };
}
