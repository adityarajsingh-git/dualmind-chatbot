import { beforeEach, describe, expect, it } from 'vitest';
import { CHAT_KEY, loadSavedChat, persistChat } from './savedChat';
import { readStored } from './storage';
import { getModel } from './llmClient';
import type { Message } from '../types';

const mem = new Map<string, string>();
const stub = (over: Partial<Storage> = {}) => {
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    ...over
  } as Storage;
};
beforeEach(() => { mem.clear(); stub(); });

const msg = (id: string): Message => ({ id, content: 'hi', sender: 'user', timestamp: new Date('2026-01-01T10:00:00Z') });

describe('saved chat', () => {
  it('round-trips a versioned save with real Dates', () => {
    persistChat('recruitment', [msg('1')]);
    expect(JSON.parse(mem.get(CHAT_KEY)!).v).toBe(1);
    const r = loadSavedChat();
    expect(r.mode).toBe('recruitment');
    expect(r.messages[0].timestamp).toBeInstanceOf(Date);
    expect(r.reset).toBe(false);
  });

  it('migrates an unversioned (legacy) save', () => {
    mem.set(CHAT_KEY, JSON.stringify({ mode: 'employee-help', messages: [msg('1')] }));
    const r = loadSavedChat();
    expect(r.mode).toBe('employee-help');
    expect(r.messages).toHaveLength(1);
  });

  it('missing data is a quiet fresh start', () => {
    expect(loadSavedChat()).toEqual({ mode: null, messages: [], reset: false, meta: {} });
  });

  it.each(['{not json', '{"v":1,"data":{"mode":"x","messages":[]}}', '{"v":99,"data":{}}', '"str"'])(
    'corrupt save %s is cleared and reported',
    (raw) => {
      mem.set(CHAT_KEY, raw);
      expect(loadSavedChat()).toEqual({ mode: null, messages: [], reset: true, meta: {} });
      expect(mem.has(CHAT_KEY)).toBe(false);
    }
  );

  it('drops only the bad messages', () => {
    mem.set(CHAT_KEY, JSON.stringify({ v: 1, data: { mode: 'recruitment', messages: [msg('1'), { id: 2 }, { ...msg('3'), timestamp: 'nope' }, null] } }));
    expect(loadSavedChat().messages.map((m) => m.id)).toEqual(['1']);
  });

  it('home (no mode) clears the save; blocked storage never throws', () => {
    persistChat('recruitment', [msg('1')]);
    persistChat(null, []);
    expect(mem.has(CHAT_KEY)).toBe(false);
    stub({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('blocked'); } });
    expect(() => persistChat('recruitment', [msg('1')])).not.toThrow();
    expect(loadSavedChat().reset).toBe(false);
    expect(readStored('x')).toBeNull();
  });
});

describe('AI settings', () => {
  it('a stale stored model falls back to the provider default', () => {
    mem.set('dualmind_model_gemini', 'gemini-retired');
    expect(getModel('gemini')).toBe('gemini-flash-latest');
    mem.set('dualmind_model_gemini', 'gemini-2.5-flash');
    expect(getModel('gemini')).toBe('gemini-2.5-flash');
  });
});
