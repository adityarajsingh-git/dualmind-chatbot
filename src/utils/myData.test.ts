// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { buildBackup, formatBytes, parseBackup, restoreBackup, summarize, wipeAll } from './myData'

beforeEach(() => localStorage.clear())

function seed() {
  localStorage.setItem('dualmind.tickets', JSON.stringify({ v: 1, data: [{ id: 'T1' }, { id: 'T2' }] }))
  localStorage.setItem('dualmind.chat', JSON.stringify({ v: 1, data: { mode: 'employee', messages: [1, 2, 3] } }))
  localStorage.setItem('dualmind.theme', 'dark')
  localStorage.setItem('dualmind_key_gemini', 'SECRET')
  localStorage.setItem('other.app', 'keep me')
}

describe('myData', () => {
  it('summarizes only DualMind keys with item counts', () => {
    seed()
    const rows = summarize()
    expect(rows.map((r) => r.key)).not.toContain('other.app')
    expect(rows.find((r) => r.key === 'dualmind.tickets')?.count).toBe(2)
    expect(rows.find((r) => r.key === 'dualmind.chat')?.count).toBe(3)
    expect(rows.find((r) => r.key === 'dualmind.theme')?.count).toBeNull()
  })

  it('never puts API keys in a backup', () => {
    seed()
    const text = buildBackup()
    expect(text).not.toContain('SECRET')
    expect(text).not.toContain('other.app')
    expect(JSON.parse(text).data['dualmind.theme']).toBe('dark')
  })

  it('round-trips and replaces data but keeps the saved API key', () => {
    seed()
    const text = buildBackup()
    localStorage.setItem('dualmind.theme', 'light')
    localStorage.setItem('dualmind.history', '[]')
    const parsed = parseBackup(text)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(restoreBackup(parsed.entries)).toBe(true)
    expect(localStorage.getItem('dualmind.theme')).toBe('dark')
    expect(localStorage.getItem('dualmind.history')).toBeNull()
    expect(localStorage.getItem('dualmind_key_gemini')).toBe('SECRET')
  })

  it('rejects bad files and ignores foreign or secret keys', () => {
    expect(parseBackup('nope').ok).toBe(false)
    expect(parseBackup('{"app":"x","version":1,"data":{}}').ok).toBe(false)
    expect(parseBackup('{"app":"dualmind","version":9,"data":{"dualmind.theme":"dark"}}').ok).toBe(false)
    expect(parseBackup('{"app":"dualmind","version":1,"data":{"evil":"1","dualmind_key_claude":"x","dualmind.theme":5}}').ok).toBe(false)
    const ok = parseBackup('{"app":"dualmind","version":1,"data":{"evil":"1","dualmind_key_claude":"x","dualmind.theme":"dark"}}')
    expect(ok.ok && Object.keys(ok.entries)).toEqual(['dualmind.theme'])
  })

  it('wipes every DualMind key including the API key, nothing else', () => {
    seed()
    wipeAll()
    expect(summarize()).toEqual([])
    expect(localStorage.getItem('other.app')).toBe('keep me')
  })

  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
  })
})
