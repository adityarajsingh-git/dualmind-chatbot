import { describe, it, expect } from 'vitest';
import { helpCategories, filterHelpTopics } from './helpTopics';
import { employeeHelpFAQs } from '../data/mockData';

describe('helpTopics', () => {
  it('lists each category once', () => {
    const c = helpCategories(employeeHelpFAQs);
    expect(c).toContain('Leave Policy');
    expect(new Set(c).size).toBe(c.length);
  });
  it('returns everything for All + empty query', () => {
    expect(filterHelpTopics(employeeHelpFAQs, 'All', '  ')).toHaveLength(employeeHelpFAQs.length);
  });
  it('filters by category', () => {
    const r = filterHelpTopics(employeeHelpFAQs, 'Payroll', '');
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((f) => f.source === 'Payroll')).toBe(true);
  });
  it('requires every query word, case-insensitively', () => {
    const r = filterHelpTopics(employeeHelpFAQs, 'All', 'SICK leave');
    expect(r.length).toBeGreaterThan(0);
    expect(filterHelpTopics(employeeHelpFAQs, 'All', 'sick zzzzqq')).toEqual([]);
  });
  it('combines category and query', () => {
    expect(filterHelpTopics(employeeHelpFAQs, 'Payroll', 'sick')).toEqual([]);
  });
});
