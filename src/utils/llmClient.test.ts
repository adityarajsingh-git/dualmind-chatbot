// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fallbackNote, generateLLMResponse, testApiKey, AI_TIMEOUT_MS } from './llmClient';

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
  it('explains timeout, stop and offline fallbacks', () => {
    expect(fallbackNote({ content: null, error: 'timeout' })).toContain('too long');
    expect(fallbackNote({ content: null, error: 'cancelled' })).toContain('stopped');
    expect(fallbackNote({ content: null, error: 'offline' })).toContain('offline');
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

describe('generateLLMResponse cancellation', () => {
  // A fetch that never answers but rejects like the real one when aborted
  const hangingFetch = () =>
    vi.fn((_url: string, init: { signal: AbortSignal }) =>
      new Promise((_res, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    );
  const setup = () => {
    localStorage.setItem('dualmind_provider', 'gemini');
    localStorage.setItem('dualmind_key_gemini', 'k');
  };
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('times out a hanging request', async () => {
    vi.useFakeTimers();
    setup();
    vi.stubGlobal('fetch', hangingFetch());
    const p = generateLLMResponse('reset password', 'employee-help', []);
    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS + 1);
    expect((await p).error).toBe('timeout');
  });
  it('returns cancelled when the caller aborts', async () => {
    setup();
    vi.stubGlobal('fetch', hangingFetch());
    const ctrl = new AbortController();
    const p = generateLLMResponse('reset password', 'employee-help', [], ctrl.signal);
    ctrl.abort();
    expect((await p).error).toBe('cancelled');
  });
  it('skips the network call when offline', async () => {
    setup();
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect((await generateLLMResponse('hi', 'employee-help', [])).error).toBe('offline');
    expect(f).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
