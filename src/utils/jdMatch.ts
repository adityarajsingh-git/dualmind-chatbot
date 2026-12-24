import { parseExperience, skillsInText, type ExtractedResume } from './resumeParser';

export const MAX_JD_CHARS = 6000;

export interface JdMatch {
  /** Skills found in the description: known vocabulary plus short bullets under a requirements heading. */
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

const HEADING_RE = /^(?:key\s+)?(?:requirements?|skills?|must[- ]haves?|qualifications?|what you(?:'ll)? need|what we(?:'re| are) looking for)\b[^\n]*:?\s*$/i;
const BULLET_RE = /^\s*(?:[-*•–]|\d+[.)])\s+(.+?)\s*$/;

/**
 * Short bullet items under a "Requirements / Skills / Qualifications" heading
 * that are not in the known vocabulary. Long sentences are skipped on purpose:
 * only skill-like phrases (up to 4 words) are treated as skills.
 */
export function bulletSkills(jd: string): string[] {
  const out: string[] = [];
  let inSection = false;
  for (const line of jd.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (HEADING_RE.test(line.trim())) { inSection = true; continue; }
    const m = line.match(BULLET_RE);
    if (!m) { inSection = false; continue; }
    if (!inSection) continue;
    const item = m[1].replace(/[.;,]+$/, '').trim();
    if (item.length >= 2 && item.length <= 40 && item.split(/\s+/).length <= 4 && !/\d\s*\+?\s*(years?|yrs?)/i.test(item)) out.push(item);
  }
  return out;
}

const MAX_REQUIRED = 15;

export function matchJobDescription(resume: ExtractedResume, jd: string): JdMatch {
  const known = skillsInText(jd);
  const extra = bulletSkills(jd).filter((b) => !known.some((k) => overlaps(k, b)));
  const required = [...new Set([...known, ...extra])].slice(0, MAX_REQUIRED);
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
