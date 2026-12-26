// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { Message } from '../types';
import { archiveChat, entryTitle, exportEntryJson, exportFileName, importEntry, loadHistory, MAX_HISTORY, MAX_PINNED, persistHistory, removeEntry, renameEntry, searchEntries, togglePin } from './history';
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

describe('history organiser', () => {
  const build = (ids: string[]) => ids.reduce((l, id) => archiveChat(l, 'recruitment', chat(id)), [] as ReturnType<typeof archiveChat>);

  it('renames, falls back to the first question on blank, and caps the name', () => {
    const list = renameEntry(build(['a']), 'a', '  Payroll thread  ');
    expect(entryTitle(list[0])).toBe('Payroll thread');
    expect(entryTitle(renameEntry(list, 'a', '   ')[0])).toBe('how do I reset my password?');
    expect(renameEntry(list, 'a', 'x'.repeat(200))[0].name).toHaveLength(60);
  });

  it('pins to the top and keeps pinned chats above newer ones', () => {
    let list = togglePin(build(['a', 'b', 'c']), 'a');
    expect(list.map((e) => e.id)).toEqual(['a', 'c', 'b']);
    list = archiveChat(list, 'recruitment', chat('d'));
    expect(list.map((e) => e.id)).toEqual(['a', 'd', 'c', 'b']);
    expect(togglePin(list, 'a')[0].pinned).toBeUndefined();
  });

  it('keeps name and pin when a reopened chat is archived again', () => {
    const list = archiveChat([], 'recruitment', chat('a'), { name: 'Mine', pinned: true });
    expect(list[0]).toMatchObject({ name: 'Mine', pinned: true });
  });

  it('never drops a pinned chat to the cap, and bounds the number of pins', () => {
    let list = togglePin(build(['old']), 'old');
    for (let i = 0; i < MAX_HISTORY + 3; i++) list = archiveChat(list, 'recruitment', chat('n' + i));
    expect(list).toHaveLength(MAX_HISTORY);
    expect(list[0].id).toBe('old');
    let many = build(Array.from({ length: MAX_PINNED + 2 }, (_, i) => 'p' + i));
    for (const e of [...many]) many = togglePin(many, e.id);
    expect(many.filter((e) => e.pinned)).toHaveLength(MAX_PINNED);
  });

  it('searches names and message text, case-insensitively', () => {
    const list = renameEntry(build(['a', 'b']), 'b', 'Offer letter');
    expect(searchEntries(list, 'OFFER').map((e) => e.id)).toEqual(['b']);
    expect(searchEntries(list, 'password')).toHaveLength(2);
    expect(searchEntries(list, 'zzz')).toEqual([]);
    expect(searchEntries(list, '  ')).toHaveLength(2);
  });

  it('round-trips name and pin through storage', () => {
    persistHistory(archiveChat([], 'recruitment', chat('a'), { name: 'Keep me', pinned: true }));
    expect(loadHistory()[0]).toMatchObject({ name: 'Keep me', pinned: true });
  });
});

describe('export / import', () => {
  const saved = archiveChat([], 'employee-help', chat('a'), { name: 'Password help' });

  it('round-trips a conversation, keeping name, mode and timestamps', () => {
    const out = importEntry([], exportEntryJson(saved[0]));
    expect(out.error).toBeUndefined();
    expect(out.title).toBe('Password help');
    expect(out.list[0]).toMatchObject({ id: 'a', mode: 'employee-help', name: 'Password help' });
    expect(out.list[0].messages[1].timestamp).toEqual(saved[0].messages[1].timestamp);
  });

  it('replaces the same conversation instead of duplicating it', () => {
    expect(importEntry(saved, exportEntryJson(saved[0])).list).toHaveLength(1);
  });

  it('rejects bad files with a message and leaves the list alone', () => {
    for (const text of ['nope', '{}', '[]', 'null', JSON.stringify({ format: 'dualmind-chat', mode: 'x', messages: [] }),
      JSON.stringify({ format: 'dualmind-chat', mode: 'recruitment', messages: [{ id: 'z', sender: 'bot', content: 'hi', timestamp: '2026-12-01' }] })]) {
      const out = importEntry(saved, text);
      expect(out.error).toBeTruthy();
      expect(out.list).toBe(saved);
    }
  });

  it('builds a safe file name', () => {
    expect(exportFileName(saved[0])).toBe('dualmind-chat-password-help.json');
    expect(exportFileName({ ...saved[0], name: '???', messages: [] })).toBe('dualmind-chat-conversation.json');
  });
});
