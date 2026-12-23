import { describe, expect, it } from 'vitest'
import type { Message } from '../types'
import { findMatches, isRetryable, recall, sentHistory, splitByQuery, stepIndex } from './chatTools'

const msg = (id: string, sender: 'user' | 'bot', content: string, extra: Partial<Message> = {}): Message =>
  ({ id, sender, content, timestamp: new Date(), ...extra })

const chat = [
  msg('1', 'bot', 'Welcome!'),
  msg('2', 'user', 'How do I reset my Password?'),
  msg('3', 'bot', 'Open Settings and choose password reset.'),
  msg('4', 'bot', 'Are you satisfied with this password answer?', { isSatisfactionCheck: true }),
  msg('5', 'user', 'thanks'),
]

describe('findMatches', () => {
  it('matches case-insensitively in order and skips satisfaction prompts', () => {
    expect(findMatches(chat, 'PASSWORD')).toEqual(['2', '3'])
  })
  it('returns nothing for blank or unknown queries', () => {
    expect(findMatches(chat, '   ')).toEqual([])
    expect(findMatches(chat, 'zzz')).toEqual([])
  })
})

describe('stepIndex', () => {
  it('wraps both ways and is safe with no matches', () => {
    expect(stepIndex(0, 3, 1)).toBe(1)
    expect(stepIndex(2, 3, 1)).toBe(0)
    expect(stepIndex(0, 3, -1)).toBe(2)
    expect(stepIndex(0, 0, 1)).toBe(0)
  })
})

describe('recall', () => {
  const h = sentHistory(chat)
  it('lists sent messages newest first', () => {
    expect(h).toEqual(['thanks', 'How do I reset my Password?'])
  })
  it('walks up through history and stops at the oldest', () => {
    expect(recall(h, -1, 'up')).toEqual({ index: 0, text: 'thanks' })
    expect(recall(h, 0, 'up')).toEqual({ index: 1, text: 'How do I reset my Password?' })
    expect(recall(h, 1, 'up')).toEqual({ index: 1, text: 'How do I reset my Password?' })
  })
  it('walks back down to an empty input and ignores down when not recalling', () => {
    expect(recall(h, 1, 'down')).toEqual({ index: 0, text: 'thanks' })
    expect(recall(h, 0, 'down')).toEqual({ index: -1, text: '' })
    expect(recall(h, -1, 'down')).toBeNull()
  })
  it('does nothing with no history', () => {
    expect(recall([], -1, 'up')).toBeNull()
  })
})

describe('isRetryable', () => {
  it('retries transient failures but not a rejected key or a success', () => {
    expect(isRetryable({ content: null, error: 'timeout' })).toBe(true)
    expect(isRetryable({ content: null, error: 'rate_limit' })).toBe(true)
    expect(isRetryable({ content: null, error: 'offline' })).toBe(true)
    expect(isRetryable({ content: null, error: 'auth' })).toBe(false)
    expect(isRetryable({ content: 'hi' })).toBe(false)
  })
})

describe('splitByQuery', () => {
  it('flags every case-insensitive occurrence and keeps the original casing', () => {
    expect(splitByQuery('Leave and LEAVE policy', 'leave')).toEqual([
      { text: 'Leave', match: true },
      { text: ' and ', match: false },
      { text: 'LEAVE', match: true },
      { text: ' policy', match: false },
    ])
  })
  it('returns the text untouched for an empty or missing query', () => {
    expect(splitByQuery('hello', '  ')).toEqual([{ text: 'hello', match: false }])
    expect(splitByQuery('hello', 'xyz')).toEqual([{ text: 'hello', match: false }])
  })
})
