import { describe, expect, it } from 'vitest';
import { findAnything, MAX_PER_GROUP } from './findAnything';
import type { FindSources } from './findAnything';

const src: FindSources = {
  faqs: [
    { question: 'How do I reset my password?', answer: 'Use the self-service portal.', keywords: ['login'], source: 'IT Support' } as never,
    { question: 'How many casual leaves?', answer: 'Twelve a year.', keywords: [], source: 'Leave Policy' } as never,
  ],
  pins: [{ id: 'm1', question: 'What is the notice period?', answer: 'Sixty days.', mode: 'employee-help', source: '', pinnedAt: '' }],
  tickets: [{ id: 'TKT-1', mode: 'employee-help', summary: 'VPN not working', feedback: 'tried reset', createdAt: '', storage: 'local' }],
  applications: [{ ref: 'APP-1', jobId: 'j', jobTitle: 'Data Analyst', name: 'A', email: 'a@b.co', phone: '', note: '', appliedAt: '', privateNote: 'call recruiter Monday' }],
  history: [{ id: 'h1', mode: 'employee-help', savedAt: '', messages: [{ id: 'h1', content: 'How do I get a laptop?', sender: 'user', timestamp: new Date() }] }],
  claims: [{ id: 'CL-1', category: 'Travel', amount: 1250, date: '2026-12-02', note: 'Airport cab', status: 'submitted', createdAt: '' }],
  leave: [{ id: 'LR-1', type: 'casual', from: '2027-01-04', to: '2027-01-05', half: false, days: 2, reason: 'Family wedding', createdAt: '', status: 'requested' }],
  holidays: [{ date: '2027-03-22', name: 'Holi' }],
};

describe('findAnything', () => {
  it('returns nothing for an empty or one-letter query', () => {
    expect(findAnything(src, '')).toEqual([]);
    expect(findAnything(src, ' a ')).toEqual([]);
  });

  it('finds across sources and labels each by kind', () => {
    const kinds = (q: string) => findAnything(src, q).map(r => r.kind);
    expect(kinds('reset')).toEqual(['help', 'ticket']);
    expect(kinds('notice')).toEqual(['pin']);
    expect(kinds('analyst')).toEqual(['application']);
    expect(kinds('laptop')).toEqual(['chat']);
  });

  it('matches private notes and requires every word, case-insensitively', () => {
    expect(findAnything(src, 'RECRUITER monday').map(r => r.id)).toEqual(['APP-1']);
    expect(findAnything(src, 'recruiter tuesday')).toEqual([]);
  });

  it('finds claims, leave requests and holidays', () => {
    const find = (q: string) => findAnything(src, q).map(r => `${r.kind}:${r.id}`);
    expect(find('cab')).toEqual(['claim:CL-1']);
    expect(find('1250')).toEqual(['claim:CL-1']);
    expect(find('wedding')).toEqual(['leave:LR-1']);
    expect(find('holi')).toEqual(['holiday:2027-03-22']);
  });

  it('caps each group', () => {
    const many = { ...src, tickets: Array.from({ length: 12 }, (_, i) => ({ id: `T${i}`, mode: 'x', summary: 'printer jam', feedback: '', createdAt: '', storage: 'local' as const })) };
    expect(findAnything(many, 'printer')).toHaveLength(MAX_PER_GROUP);
  });
});
