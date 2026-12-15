import { describe, expect, it } from 'vitest';
import { generateBotResponse, matchedFAQ } from './responseEngine';

describe('generateBotResponse', () => {
  it('greets with the mode-specific welcome on short greetings', () => {
    expect(generateBotResponse('hello', 'recruitment')).toContain('Recruitment Assistant');
    expect(generateBotResponse('hey', 'employee-help')).toContain('Employee Help Desk');
  });

  it('does not treat a greeting plus a real question as a greeting', () => {
    expect(generateBotResponse('hi, how do I reset my password', 'employee-help')).not.toContain('Welcome to');
  });

  it('answers thanks with the mode-specific reply', () => {
    expect(generateBotResponse('thanks a lot', 'recruitment')).toContain("You're very welcome");
    expect(generateBotResponse('thank you', 'employee-help')).toContain("You're welcome");
  });

  it('answers a clear question from the FAQ knowledge base', () => {
    expect(generateBotResponse('how do I reset my password', 'employee-help')).toMatch(/password/i);
  });

  it('falls back to a topic answer when no FAQ matches', () => {
    expect(generateBotResponse('referral', 'recruitment')).toContain('referred you');
  });

  it('shows the guided default listing topics for gibberish', () => {
    expect(generateBotResponse('qwertyzzz', 'employee-help')).toContain('Leave & attendance');
    expect(generateBotResponse('qwertyzzz', 'recruitment')).toContain('Open roles');
  });
});

describe('matchedFAQ', () => {
  it('returns the FAQ cited in the reply, and null when nothing matches', () => {
    const faq = matchedFAQ('how do I reset my password', 'employee-help');
    expect(faq).not.toBeNull();
    expect(generateBotResponse('how do I reset my password', 'employee-help')).toContain(faq!.answer);
    expect(matchedFAQ('zzzz qqqq', 'employee-help')).toBeNull();
  });
});

describe('defaultReplySuggestions', () => {
  it('extracts the quoted example questions from the default reply only', async () => {
    const { defaultReplySuggestions } = await import('./responseEngine');
    const qs = defaultReplySuggestions(generateBotResponse('zzzz qqqq', 'employee-help'));
    expect(qs).toContain('how do I reset my password?');
    expect(qs.length).toBeGreaterThanOrEqual(4);
    expect(defaultReplySuggestions(generateBotResponse('hello', 'recruitment'))).toEqual([]);
  });
});
