import type { FAQ } from '../types';

/** Category chips for the "Help topics" modal: the distinct FAQ sources, in first-seen order. */
export function helpCategories(faqs: FAQ[]): string[] {
  return Array.from(new Set(faqs.map((f) => f.source || 'General')));
}

/**
 * FAQs in one category (or all) whose question, answer or keywords contain every
 * word of the query (case-insensitive). Plain substring match: the modal is a
 * browse aid, the scored engine stays the path for free-text questions.
 */
export function filterHelpTopics(faqs: FAQ[], category: string, query: string): FAQ[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return faqs.filter((f) => {
    if (category !== 'All' && (f.source || 'General') !== category) return false;
    const hay = `${f.question} ${f.answer} ${(f.keywords || []).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Split `text` so every word of `query` (case-insensitive) is flagged for <mark>, same words the filter requires. */
export function splitByWords(text: string, query: string): { text: string; match: boolean }[] {
  const words = Array.from(new Set(query.toLowerCase().split(/\s+/).filter(Boolean)));
  if (!words.length) return [{ text, match: false }];
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return text.split(re).filter(Boolean).map((part) => ({ text: part, match: words.includes(part.toLowerCase()) }));
}
