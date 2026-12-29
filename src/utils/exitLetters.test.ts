import { describe, expect, it } from 'vitest';
import { handoverTemplate, letterDate, resignationLetter, validateLetterInput } from './exitLetters';
import type { LetterInput } from './exitLetters';

const base: LetterInput = { name: 'Asha Rao', role: 'Data Analyst', manager: 'Ravi', reason: 'to pursue a new opportunity.', resign: '2099-02-01', lastWorkingDay: '2099-03-02' };

describe('exit letters', () => {
  it('requires a name and limits lengths', () => {
    expect(validateLetterInput(base)).toEqual({});
    expect(validateLetterInput({ ...base, name: '  ' }).name).toMatch(/Enter your name/);
    expect(validateLetterInput({ ...base, manager: 'x'.repeat(81), reason: 'y'.repeat(161) })).toEqual({
      manager: 'Keep this under 80 characters', reason: 'Keep the reason under 160 characters',
    });
  });

  it('writes the resignation letter with dates, role, manager and reason', () => {
    const t = resignationLetter(base);
    expect(t).toContain('Date: 1 February 2099');
    expect(t).toContain('Dear Ravi,');
    expect(t).toContain('as Data Analyst, to pursue a new opportunity. As per my notice period, my last working day will be 2 March 2099.');
    expect(t.trimEnd().endsWith('Asha Rao')).toBe(true);
  });

  it('falls back gracefully when the optional fields are empty', () => {
    const t = resignationLetter({ ...base, role: '', manager: '', reason: '' });
    expect(t).toContain('Dear Manager,');
    expect(t).toContain('resign from my position. As per');
  });

  it('builds a numbered handover skeleton', () => {
    const t = handoverTemplate(base);
    expect(t).toContain('Handover note: Asha Rao, Data Analyst');
    expect(t).toContain('Prepared for: Ravi');
    expect(t).toContain('6. Open risks');
    expect(letterDate('2099-03-02')).toBe('2 March 2099');
  });
});
