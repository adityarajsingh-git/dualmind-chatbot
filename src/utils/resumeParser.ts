import type { JobRole } from '../types';
import { jobRoles } from '../data/mockData';
import { extractPdfText } from './pdfText';
import { extractDocxText } from './docxText';
import { extractDocText } from './docText';

export interface ExtractedResume {
  name: string;
  experience: number; // in years
  skills: string[];
  education: string;
  location: string;
  currentRole: string;
  email?: string;
  phone?: string;
}

/**
 * Parses "3 years", "2.5 yrs", "18 months", "5+ years" etc. into years.
 * Returns null when no experience figure is found.
 */
export function parseExperience(text: string): number | null {
  const match = text.toLowerCase().match(/(\d+(?:\.\d+)?)\s*\+?\s*(years?|yrs?|months?|mos?)\b/);
  if (!match) return null;
  const value = parseFloat(match[1]);
  const years = match[2].startsWith('y') ? value : value / 12;
  return Math.round(years * 100) / 100;
}

// Skills we can recognise in free-form text (resumes rarely have a "Skills:" line).
// Common skills beyond the job catalog, so a pasted job description or a resume is not limited to catalog wording.
const EXTRA_SKILLS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'Ruby', 'PHP', 'C#', 'C++', 'Kotlin', 'Swift', 'SQL', 'NoSQL',
  'React', 'Angular', 'Vue', 'Node.js', 'Next.js', 'Django', 'Flask', 'Spring Boot', '.NET', 'GraphQL', 'REST APIs',
  'HTML', 'CSS', 'Tailwind', 'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'Kafka', 'Docker', 'Kubernetes', 'Terraform',
  'AWS', 'Azure', 'GCP', 'CI/CD', 'Jenkins', 'Git', 'Linux', 'Microservices', 'Machine Learning', 'Data Analysis',
  'Power BI', 'Tableau', 'Excel', 'Figma', 'UI/UX', 'Agile', 'Scrum', 'Jira', 'Communication', 'Leadership',
  'Project Management', 'Stakeholder Management', 'Recruitment', 'Payroll', 'Negotiation', 'Customer Support',
  'Content Writing', 'SEO', 'Accounting', 'Tally', 'Testing', 'Selenium', 'Cypress', 'Salesforce', 'Problem Solving'
];
const KNOWN_SKILLS = [...new Set([...jobRoles.flatMap((j) => j.requirements), ...EXTRA_SKILLS])];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function skillsInText(content: string): string[] {
  return KNOWN_SKILLS.filter((s) => new RegExp(`(^|[^a-z0-9])${escapeRe(s)}($|[^a-z0-9+#])`, 'i').test(content));
}

function firstLineName(content: string): string | null {
  const line = content.split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  return line && line.length <= 40 && !/[\d@:]/.test(line) ? line : null;
}

function extractFromContent(content: string, fallbackName: string): ExtractedResume {
  const nameMatch = content.match(/name:\s*([^\n\r]+)/i);
  const emailMatch = content.match(/e-?mail:\s*([^\n\r]+)/i);
  const phoneMatch = content.match(/(?:mobile|phone|contact)(?:\s*(?:number|no\.?))?:\s*([^\n\r]+)/i);
  const skillsMatch = content.match(/skills:\s*([^\n\r]+)/i);
  const educationMatch = content.match(/education:\s*([^\n\r]+)/i);
  const locationMatch = content.match(/location:\s*([^\n\r]+)/i);
  const expLineMatch = content.match(/experience:\s*([^\n\r]+)/i);
  const freeSkills = skillsMatch ? [] : skillsInText(content);
  const freeEmail = content.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  const freePhone = content.match(/(?:\+\d{1,3}[\s-]?)?\d{5}[\s-]?\d{5}\b/);

  // Prefer the "Experience:" line, then anywhere in the document
  const experience =
    (expLineMatch ? parseExperience(expLineMatch[1]) : null) ??
    parseExperience(content) ??
    0.5;

  return {
    name: nameMatch ? nameMatch[1].trim() : (firstLineName(content) ?? fallbackName),
    experience,
    skills: skillsMatch
      ? skillsMatch[1].split(',').map((s) => s.trim()).filter(Boolean)
      : freeSkills.length > 0 ? freeSkills : ['Basic Computer', 'Communication'],
    education: educationMatch ? educationMatch[1].trim() : 'Not specified',
    location: locationMatch ? locationMatch[1].trim() : 'Not specified',
    currentRole: experience < 1 ? 'Fresher' : 'Professional',
    email: emailMatch ? emailMatch[1].trim() : freeEmail?.[0],
    phone: phoneMatch ? phoneMatch[1].trim() : freePhone?.[0]
  };
}

/**
 * DOC/DOCX (and PDFs pdf.js cannot open) can't be read as plain text in the browser,
 * so demo content is simulated from the filename.
 * Triggers are deliberately specific so ordinary names like "resume-2024.pdf"
 * fall through to the default profile.
 */
function simulatedBinaryContent(fileName: string, fallbackName: string): string {
  if (fileName.includes('fresher') || fileName.includes('intern')) {
    return 'Name: Demo Fresher\nEmail: fresher@example.com\nMobile number: 9876500001\nSkills: Basic Computer, Communication\nExperience: 2 months';
  }
  if (fileName.includes('dummy')) {
    return 'Name: Demo Candidate\nEmail: dummy@example.com\nMobile number: 9876500002\nSkills: Basic Computer, Communication\nExperience: 8 months';
  }
  if (fileName.includes('senior') || fileName.includes('lead')) {
    return 'Name: Senior Developer\nEmail: senior@example.com\nMobile number: 9876500003\nSkills: React, JavaScript, Node.js, Python, SQL, AWS, Docker, Kubernetes\nExperience: 5 years';
  }
  if (fileName.includes('approved') || fileName.includes('accepted')) {
    return 'Name: Approved Candidate\nEmail: approved@example.com\nMobile number: 9876500004\nSkills: React, JavaScript, Node.js, Python, SQL, AWS, Docker\nExperience: 3 years';
  }
  return `Name: ${fallbackName}\nEmail: ${fallbackName.toLowerCase().replace(/\s+/g, '.')}@example.com\nMobile number: 9876500005\nSkills: React, JavaScript, Node.js, Python, SQL\nExperience: 2 years`;
}

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** Returns a user-facing error for files we should not analyse, or null when the file is fine. */
export function validateResumeFile(file: { name: string; size: number }): string | null {
  if (!/\.(pdf|docx?)$/i.test(file.name)) return 'Unsupported file type. Please upload a PDF, DOC or DOCX file.';
  if (file.size === 0) return 'This file is empty. Please choose a different resume.';
  if (file.size > MAX_RESUME_BYTES) return 'This file is larger than 5 MB. Please upload a smaller resume.';
  return null;
}

export const NO_PDF_TEXT_ERROR =
  "This PDF has no readable text (it may be a scan). Please upload a text-based PDF or a .txt resume.";
export const NO_DOCX_TEXT_ERROR = "This DOCX has no readable text. Please upload a PDF or a .txt resume instead.";
export const NO_DOC_TEXT_ERROR = "This DOC has no readable text. Please save it as DOCX or PDF and upload that instead.";

export async function parseResumeFile(file: File): Promise<ExtractedResume> {
  const fallbackName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ').trim() || 'Candidate';
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith('.pdf')) {
    let text: string | null = null;
    try {
      text = await extractPdfText(await file.arrayBuffer());
    } catch {
      // ponytail: not a parseable PDF -> keep the old filename-driven demo profile
    }
    if (text !== null) {
      if (text.trim().length < 20) throw new Error(NO_PDF_TEXT_ERROR);
      return extractFromContent(text, fallbackName);
    }
  }

  if (fileName.endsWith('.docx')) {
    let text: string | null = null;
    try {
      text = await extractDocxText(await file.arrayBuffer());
    } catch {
      // ponytail: unreadable or renamed file -> keep the filename-driven demo profile
    }
    if (text !== null) {
      if (text.trim().length < 20) throw new Error(NO_DOCX_TEXT_ERROR);
      return extractFromContent(text, fallbackName);
    }
  }

  if (fileName.endsWith('.doc')) {
    let text: string | null = null;
    try {
      text = extractDocText(await file.arrayBuffer());
    } catch {
      // ponytail: encrypted, renamed or unsupported .doc -> keep the filename-driven demo profile
    }
    if (text !== null) {
      if (text.trim().length < 20) throw new Error(NO_DOC_TEXT_ERROR);
      return extractFromContent(text, fallbackName);
    }
  }

  // Unreadable PDF/DOC/DOCX and .rtf: demo profile.
  if (/\.(pdf|docx?|rtf)$/.test(fileName)) {
    return Promise.resolve(extractFromContent(simulatedBinaryContent(fileName, fallbackName), fallbackName));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = (e.target?.result as string) || '';
      resolve(extractFromContent(content, fallbackName));
    };
    reader.onerror = () => reject(new Error('Could not read resume file'));
    reader.readAsText(file);
  });
}

function minimumExperienceOf(job: JobRole): number {
  const match = job.experience.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

export function matchJobs(resume: ExtractedResume, jobs: JobRole[] = jobRoles): JobRole[] {
  return jobs.filter((job) => {
    const hasRequiredExperience = resume.experience >= minimumExperienceOf(job);
    const hasRequiredSkills = job.requirements.some((skill) =>
      resume.skills.some(
        (resumeSkill) =>
          resumeSkill.toLowerCase().includes(skill.toLowerCase()) ||
          skill.toLowerCase().includes(resumeSkill.toLowerCase())
      )
    );
    return hasRequiredExperience && hasRequiredSkills;
  });
}

export interface JobScore {
  job: JobRole;
  /** 0-100: 70% skill coverage + 30% experience fit */
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  experienceOk: boolean;
}

const skillsOverlap = (a: string, b: string) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x.includes(y) || y.includes(x);
};

export function scoreJob(resume: ExtractedResume, job: JobRole): JobScore {
  const matchedSkills = job.requirements.filter((req) => resume.skills.some((s) => skillsOverlap(s, req)));
  const missingSkills = job.requirements.filter((req) => !matchedSkills.includes(req));
  const min = minimumExperienceOf(job);
  const experienceOk = resume.experience >= min;
  const skillPart = job.requirements.length ? matchedSkills.length / job.requirements.length : 1;
  const expPart = min > 0 ? Math.min(resume.experience / min, 1) : 1;
  return { job, score: Math.round((skillPart * 0.7 + expPart * 0.3) * 100), matchedSkills, missingSkills, experienceOk };
}

/** All roles scored and ranked best first (ties keep catalog order). */
export function rankJobs(resume: ExtractedResume, jobs: JobRole[] = jobRoles): JobScore[] {
  return jobs.map((j) => scoreJob(resume, j)).sort((a, b) => b.score - a.score);
}

/** Concrete, role-specific steps to close the gap for one scored role. Empty when nothing is missing. */
export function improvementTips(resume: ExtractedResume, s: JobScore): string[] {
  const tips: string[] = [];
  if (s.missingSkills.length) {
    tips.push(`Add or build these skills for ${s.job.title}: ${s.missingSkills.join(', ')}. Show each in a small project or certification and list it under Skills.`);
  }
  if (!s.experienceOk) {
    const gap = Math.max(minimumExperienceOf(s.job) - resume.experience, 0);
    tips.push(`Experience gap: about ${Math.round(gap * 10) / 10} year(s) short of ${s.job.experience}. Internships, freelance or open-source work can count towards it.`);
  }
  return tips;
}

export function buildResumeAnalysis(fileName: string, resume: ExtractedResume): string {
  const ranked = rankJobs(resume);
  const eligible = new Set(matchJobs(resume).map((j) => j.id));
  const scored = ranked.filter((r) => eligible.has(r.job.id));
  const matchingJobs = scored.map((r) => r.job);

  let content = `📄 **Resume Analysis Complete!**\n\n**File**: ${fileName}\n**Name**: ${resume.name}\n**Current Role**: ${resume.currentRole}\n**Experience**: ${resume.experience} years\n**Education**: ${resume.education}\n**Location**: ${resume.location}\n**Skills Detected**: ${resume.skills.join(', ')}`;

  if (resume.email) content += `\n**Email**: ${resume.email}`;
  if (resume.phone) content += `\n**Phone**: ${resume.phone}`;
  content += `\n\n`;

  if (resume.experience < 1) {
    content += `❌ **Application Rejected - Insufficient Experience**\n\n`;
    content += `**Reason for Rejection:**\n`;
    content += `• Minimum experience required: 1 year\n`;
    content += `• Your current experience: ${resume.experience} years\n`;
    content += `• Experience gap: ${(1 - resume.experience).toFixed(1)} years\n\n`;
    content += `**Recommendations:**\n`;
    content += `• Gain more professional experience through internships or entry-level roles\n`;
    content += `• Build relevant skills through projects and certifications\n`;
    content += `• Reapply when you have at least 1 year of experience\n\n`;
    content += `**We encourage you to apply again in the future when you meet our experience requirements!**`;
  } else if (matchingJobs.length > 0) {
    content += `🎉 **Congratulations! You are eligible for ${matchingJobs.length} position(s):**\n\n`;
    scored.forEach(({ job, score, matchedSkills, missingSkills }, index) => {
      content += `**${index + 1}. ${job.title}** (${job.department}) — **${score}% match**\n`;
      content += `• Experience Required: ${job.experience} ✅\n`;
      content += `• Skills you have: ${matchedSkills.join(', ')} ✅\n`;
      if (missingSkills.length) content += `• Skills to build: ${missingSkills.join(', ')}\n`;
      content += `• Location: ${job.location}\n`;
      content += `• Description: ${job.description}\n\n`;
    });
    const topTips = improvementTips(resume, scored[0]);
    if (topTips.length) content += `**💡 Strengthen your fit for ${scored[0].job.title}:**\n${topTips.map((t) => `• ${t}`).join('\n')}\n\n`;
    content += `**Next Steps:**\n• Click "Proceed with Application" below\n• Our team will review your profile\n• You'll receive an email confirmation shortly\n• HR will contact you for next steps`;
  } else {
    content += `😔 **We're sorry, but we couldn't find a perfect match for your current profile.**\n\n`;
    const closest = ranked.slice(0, 3);
    content += `**Closest roles right now:**\n`;
    closest.forEach(({ job, score, missingSkills, experienceOk }) => {
      content += `• **${job.title}** — ${score}% match`;
      const gaps = [...(experienceOk ? [] : [`${job.experience} experience`]), ...missingSkills];
      if (gaps.length) content += ` (missing: ${gaps.join(', ')})`;
      content += `\n`;
    });
    const closestTips = improvementTips(resume, closest[0]);
    if (closestTips.length) content += `\n**💡 Fastest way to qualify for ${closest[0].job.title}:**\n${closestTips.map((t) => `• ${t}`).join('\n')}\n`;
    content += `\n**Why this happened:**\n`;
    content += `• Your experience (${resume.experience} years) may not meet requirements for matching roles\n`;
    content += `• Skills gap in areas we're actively hiring for\n\n`;
    content += `**📈 How to improve your chances:**\n`;
    content += `• Consider upskilling in high-demand areas:\n`;
    content += `  - Tech: React, JavaScript, Python, AWS\n`;
    content += `  - Sales: CRM tools, communication skills\n`;
    content += `  - Analytics: SQL, Excel, Tableau\n\n`;
    content += `**🔄 Alternative Options:**\n`;
    content += `• Certification courses to enhance your skill set\n`;
    content += `• Freelance projects to build your portfolio\n`;
    content += `• Re-apply in 3–6 months after skill development\n\n`;
    content += `**Thank you for your interest!** We'll keep your profile in our database for future opportunities. 🚀`;
  }

  return content;
}

/** Plain-text report of a resume analysis: profile, every role ranked with its gaps, and tips for the closest role. */
export function buildResumeReport(resume: ExtractedResume, now = new Date()): string {
  const ranked = rankJobs(resume);
  const eligible = new Set(matchJobs(resume).map((j) => j.id));
  const lines = [
    'DualMind resume analysis',
    `Generated ${now.toLocaleDateString()}`,
    '',
    `Name: ${resume.name}`,
    `Current role: ${resume.currentRole}`,
    `Experience: ${resume.experience} years`,
    `Education: ${resume.education}`,
    `Location: ${resume.location}`,
    `Skills: ${resume.skills.join(', ') || 'none detected'}`,
    '',
    'Role matches (best first)'
  ];
  ranked.forEach(({ job, score, matchedSkills, missingSkills, experienceOk }, i) => {
    lines.push(`${i + 1}. ${job.title} (${job.department}) - ${score}% match${eligible.has(job.id) ? ', eligible' : ''}`);
    lines.push(`   Skills you have: ${matchedSkills.join(', ') || 'none'}`);
    lines.push(`   Skills to build: ${missingSkills.join(', ') || 'none'}`);
    lines.push(`   Experience: ${job.experience} ${experienceOk ? 'met' : 'not yet met'}`);
  });
  const tips = ranked.length ? improvementTips(resume, ranked[0]) : [];
  if (tips.length) lines.push('', `How to improve your fit for ${ranked[0].job.title}`, ...tips.map((t) => `- ${t}`));
  lines.push('', 'Scores are an estimate from the skills and experience found in the resume text.');
  return lines.join('\n') + '\n';
}

export const jobDepartments = (jobs: JobRole[]): string[] => [...new Set(jobs.map((j) => j.department))];

/** 'All' (or an empty value) returns every role. */
export const filterJobs = (jobs: JobRole[], dept: string): JobRole[] =>
  !dept || dept === 'All' ? jobs : jobs.filter((j) => j.department === dept);

export const LAST_RESUME_KEY = 'dualmind.lastResume';

/** Latest analysed resume kept across refresh; null when absent or malformed. Eligible roles are re-derived by the caller. */
export function loadLastResume(): ExtractedResume | null {
  try {
    const r = JSON.parse(localStorage.getItem(LAST_RESUME_KEY) ?? 'null');
    const ok = r && typeof r.name === 'string' && typeof r.experience === 'number' && Array.isArray(r.skills);
    return ok ? r : null;
  } catch {
    return null;
  }
}

export function saveLastResume(r: ExtractedResume | null): void {
  try {
    if (r) localStorage.setItem(LAST_RESUME_KEY, JSON.stringify(r));
    else localStorage.removeItem(LAST_RESUME_KEY);
  } catch { /* storage unavailable: chips just won't survive a refresh */ }
}
