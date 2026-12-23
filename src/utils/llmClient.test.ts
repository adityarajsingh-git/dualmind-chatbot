import { afterEach, describe, expect, it, vi } from 'vitest';
import { fallbackNote, testApiKey } from './llmClient';

describe('fallbackNote', () => {
  it('tells the user to wait or switch model on rate limit', () => {
    const note = fallbackNote({ content: null, error: 'rate_limit', detail: 'Gemini 429' });
    expect(note).toContain('rate limit');
    expect(note).toContain('Gemini 429');
    expect(note).toContain('built-in knowledge base');
  });
  it('points to Settings on auth errors', () => {
    expect(fallbackNote({ content: null, error: 'auth' })).toContain('Check Settings');
  });
  it('uses the generic note otherwise', () => {
    expect(fallbackNote({ content: null, error: 'other' })).toContain('unavailable');
  });
});

describe('testApiKey', () => {
  afterEach(() => vi.unstubAllGlobals());
  const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

  it('rejects an empty key without a network call', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await testApiKey('gemini', '  ', 'gemini-flash-latest');
    expect(r.content).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it('succeeds when the provider returns text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { candidates: [{ content: { parts: [{ text: 'OK' }] } }] })));
    expect((await testApiKey('gemini', 'k', 'm')).content).toBe('OK');
  });
  it('reports a rejected key and a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(400, { error: { message: 'API key not valid' } })));
    const bad = await testApiKey('gemini', 'k', 'm');
    expect(bad.error).toBe('auth');
    expect(bad.detail).toContain('API key not valid');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect((await testApiKey('gemini', 'k', 'm')).detail).toContain('offline');
  });
});
