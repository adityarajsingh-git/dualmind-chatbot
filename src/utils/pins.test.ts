// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { addPin, filterPins, loadPins, pinsToText, removePin, savePins, MAX_PINS } from './pins';
import type { Message } from '../types';
import type { Pin } from './pins';

const msg = (id: string, sender: 'user' | 'bot', content: string, extra: Partial<Message> = {}): Message => ({ id, sender, content, timestamp: new Date(), ...extra });
const chat = [
  msg('1', 'user', 'How do I reset my password?'),
  msg('2', 'bot', '**Reset** it on the portal.\n*Source: IT Support*', { mode: 'employee-help' }),
  msg('3', 'bot', 'Was this helpful?', { isSatisfactionCheck: true }),
];

beforeEach(() => localStorage.clear());

describe('pins', () => {
  it('pins a bot answer with its question and source, once', () => {
    const list = addPin([], chat, '2', new Date('2026-12-29T10:00:00Z'));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: '2', question: 'How do I reset my password?', source: 'Source: IT Support', mode: 'employee-help' });
    expect(list[0].answer).toBe('Reset it on the portal.\nSource: IT Support');
    expect(addPin(list, chat, '2')).toBe(list);
  });

  it('ignores user messages, satisfaction checks and unknown ids', () => {
    for (const id of ['1', '3', 'nope']) expect(addPin([], chat, id)).toEqual([]);
  });

  it('caps the list and removes by id', () => {
    let list: Pin[] = [];
    for (let i = 0; i < MAX_PINS + 5; i++) list = addPin(list, [msg(`b${i}`, 'bot', `a${i}`)], `b${i}`);
    expect(list).toHaveLength(MAX_PINS);
    expect(list[0].id).toBe(`b${MAX_PINS + 4}`);
    expect(removePin(list, list[0].id)).toHaveLength(MAX_PINS - 1);
  });

  it('filters, exports, and round-trips through storage (dropping bad entries)', () => {
    const list = addPin([], chat, '2');
    expect(filterPins(list, ' PASSWORD ')).toHaveLength(1);
    expect(filterPins(list, 'payroll')).toHaveLength(0);
    expect(pinsToText(list)).toContain('Q: How do I reset my password?');
    savePins(list);
    expect(loadPins()).toEqual(list);
    localStorage.setItem('dualmind.pins', JSON.stringify({ v: 1, data: [{ id: 'x', answer: 'ok', mode: 'bogus' }, { id: 5 }, null] }));
    expect(loadPins()).toEqual([{ id: 'x', answer: 'ok', question: '', mode: null, source: '', pinnedAt: '' }]);
    localStorage.setItem('dualmind.pins', 'garbage');
    expect(loadPins()).toEqual([]);
  });
});
