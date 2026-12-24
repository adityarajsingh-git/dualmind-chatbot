import { deflateRawSync, crc32 } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach } from 'vitest';
import { validateResumeFile, parseResumeFile, MAX_RESUME_BYTES, scoreJob, improvementTips, rankJobs, buildResumeAnalysis, buildResumeReport, jobDepartments, filterJobs, loadLastResume, saveLastResume, LAST_RESUME_KEY, type ExtractedResume } from './resumeParser';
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

describe('parseResumeFile with real PDFs', () => {
  // Minimal one-page PDF with a text-free "scan" vs text content.
  const pdf = (lines: string[]) => {
    const stream = 'BT /F1 12 Tf 14 TL 50 700 Td ' + lines.map((l) => `(${l}) Tj T*`).join(' ') + ' ET';
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
    ];
    let out = '%PDF-1.4\n';
    const offs: number[] = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    return new File([out], 'cv.pdf', { type: 'application/pdf' });
  };

  it('reads name, contact, skills and experience from PDF text', async () => {
    const r = await parseResumeFile(pdf(['Priya Sharma', 'priya@example.com  9876543210', 'Software engineer with 4 years of experience', 'React, Node.js and AWS']));
    expect(r.name).toBe('Priya Sharma');
    expect(r.email).toBe('priya@example.com');
    expect(r.phone).toBe('9876543210');
    expect(r.experience).toBe(4);
    expect(r.skills).toEqual(expect.arrayContaining(['React', 'Node.js', 'AWS']));
  });

  it('rejects a PDF without readable text', async () => {
    await expect(parseResumeFile(pdf([]))).rejects.toThrow(/no readable text/);
  });
});

describe('parseResumeFile with real DOCX files', () => {
  // Hand-built zip (one entry) so the test needs no zip library.
  const docx = (paragraphs: string[], method: 0 | 8 = 8, entryName = 'word/document.xml') => {
    const xml = '<?xml version="1.0"?><w:document><w:body>' + paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('') + '</w:body></w:document>';
    const raw = Buffer.from(xml);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const name = Buffer.from(entryName);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28);
    const localPart = Buffer.concat([local, name, data]);
    const centralPart = Buffer.concat([central, name]);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
    end.writeUInt32LE(centralPart.length, 12); end.writeUInt32LE(localPart.length, 16);
    return new File([Buffer.concat([localPart, centralPart, end])], 'cv.docx');
  };
  const lines = ['Priya Sharma', 'priya@example.com  9876543210', 'Software engineer with 4 years of experience', 'React, Node.js &amp; AWS'];

  it('reads name, contact, skills and experience from DOCX text', async () => {
    const r = await parseResumeFile(docx(lines));
    expect(r.name).toBe('Priya Sharma');
    expect(r.email).toBe('priya@example.com');
    expect(r.phone).toBe('9876543210');
    expect(r.experience).toBe(4);
    expect(r.skills).toEqual(expect.arrayContaining(['React', 'Node.js', 'AWS']));
  });

  it('also reads stored (uncompressed) entries', async () => {
    expect((await parseResumeFile(docx(lines, 0))).name).toBe('Priya Sharma');
  });

  it('rejects a DOCX without readable text', async () => {
    await expect(parseResumeFile(docx(['hi']))).rejects.toThrow(/no readable text/);
  });

  it('keeps the filename demo profile for a file that is not a real zip or has no document part', async () => {
    const fake = new File(['not a zip'], 'Jane_Doe.docx');
    expect((await parseResumeFile(fake)).name).toBe('Jane Doe');
    expect((await parseResumeFile(docx(lines, 8, 'other.xml'))).name).toBe('cv');
  });
});

describe('parseResumeFile with real legacy .doc files', () => {
  // Fixtures were written by a real word processor (OLE compound file + piece table).
  const doc = (name: string, as = name) => new File([readFileSync(new URL(`./fixtures/${name}`, import.meta.url))], as);

  it('reads name, contact, skills and experience, including accents', async () => {
    const r = await parseResumeFile(doc('cv.doc'));
    expect(r.name).toBe('Priya Sharma');
    expect(r.email).toBe('priya@acme.io');
    expect(r.phone).toBe('9876543210');
    expect(r.experience).toBe(4);
    expect(r.skills).toEqual(expect.arrayContaining(['React', 'JavaScript', 'SQL']));
  });

  it('reads a multi-sector document', async () => {
    const r = await parseResumeFile(doc('long.doc'));
    expect(r.name).toBe('Rahul Verma');
    expect(r.skills).toEqual(expect.arrayContaining(['Python', 'AWS', 'Docker']));
  });

  it('rejects a .doc without readable text', async () => {
    await expect(parseResumeFile(doc('short.doc'))).rejects.toThrow(/no readable text/);
  });

  it('keeps the filename demo profile for a fake .doc', async () => {
    expect((await parseResumeFile(new File(['plain text'], 'Jane_Doe.doc'))).name).toBe('Jane Doe');
  });
});

describe('buildResumeReport', () => {
  it('lists profile, every role with its gaps and tips, without markdown', () => {
    const out = buildResumeReport(resume(['React', 'JavaScript'], 3), new Date('2026-01-01'));
    expect(out).toContain('Skills: React, JavaScript');
    expect(out).toContain('% match');
    expect(out).toContain('Skills to build:');
    expect(out).not.toContain('**');
    expect(out.split('\n').filter(l => /^\d+\. /.test(l))).toHaveLength(rankJobs(resume([], 3)).length);
  });
});
