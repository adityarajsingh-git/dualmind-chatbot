// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { archiveChat, entryTitle, loadHistory, MAX_HISTORY, persistHistory, removeEntry } from './history';
import { HISTORY_KEY } from './history';

const msg = (id: string, sender: 'user' | 'bot', content = 'hi'): Message => ({ id, sender, content, timestamp: new Date('2026-12-01T10:00:00Z') });
const chat = (id: string) => [msg(id, 'bot', 'Welcome'), msg(id + 'u', 'user', 'how do I reset my password?')];

beforeEach(() => localStorage.clear());

describe('history', () => {
  it('ignores home screens and chats without a user message', () => {
    expect(archiveChat([], null, chat('a'))).toEqual([]);
    expect(archiveChat([], 'employee-help', [msg('a', 'bot')])).toEqual([]);
  });

  it('archives newest first and replaces the same conversation instead of duplicating it', () => {
    let list = archiveChat([], 'employee-help', chat('a'));
    list = archiveChat(list, 'recruitment', chat('b'));
    list = archiveChat(list, 'employee-help', [...chat('a'), msg('a2', 'bot')]);
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(list[0].messages).toHaveLength(3);
  });

  it('caps the list', () => {
    let list: ReturnType<typeof archiveChat> = [];
    for (let i = 0; i < MAX_HISTORY + 5; i++) list = archiveChat(list, 'recruitment', chat('c' + i));
    expect(list).toHaveLength(MAX_HISTORY);
    expect(list[0].id).toBe('c' + (MAX_HISTORY + 4));
  });

  it('round-trips through storage and drops bad entries', () => {
    const list = archiveChat([], 'recruitment', chat('a'));
    persistHistory(list);
    expect(loadHistory()[0].messages[1].content).toBe('how do I reset my password?');
    expect(loadHistory()[0].messages[0].timestamp).toBeInstanceOf(Date);
    localStorage.setItem(HISTORY_KEY, JSON.stringify({ v: 1, data: [{ mode: 'x', messages: [] }, { mode: 'recruitment', messages: [], savedAt: 'nope' }] }));
    expect(loadHistory()).toEqual([]);
    localStorage.setItem(HISTORY_KEY, '{not json');
    expect(loadHistory()).toEqual([]);
  });

  it('removes an entry and titles it from the first user message', () => {
    const list = archiveChat([], 'recruitment', chat('a'));
    expect(entryTitle(list[0])).toBe('how do I reset my password?');
    expect(removeEntry(list, 'a')).toEqual([]);
  });
});
