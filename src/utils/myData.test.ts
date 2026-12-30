// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildBackup, deleteOld, findOld, formatBytes, parseBackup, restoreBackup, summarize, wipeAll } from './myData'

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

  it('rolls back to the previous data when a write is refused mid-restore', () => {
    seed()
    const before = buildBackup()
    const realSet = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === 'dualmind.history') throw new Error('quota')
      realSet.call(this, k, v)
    })
    const ok = restoreBackup({ 'dualmind.theme': 'light', 'dualmind.history': '[]' })
    spy.mockRestore()
    expect(ok).toBe(false)
    expect(JSON.parse(buildBackup()).data).toEqual(JSON.parse(before).data)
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

  it('finds and deletes items older than 30 days, keeping pinned chats and bad dates', () => {
    const now = new Date('2026-12-24T00:00:00Z')
    const old = '2026-10-01T00:00:00Z', fresh = '2026-12-20T00:00:00Z'
    localStorage.setItem('dualmind.tickets', JSON.stringify([{ id: 'a', createdAt: old }, { id: 'b', createdAt: fresh }]))
    localStorage.setItem('dualmind.applications', JSON.stringify([{ ref: 'x', appliedAt: old }, { ref: 'y', appliedAt: 'garbage' }]))
    localStorage.setItem('dualmind.history', JSON.stringify({ v: 1, data: [{ savedAt: old }, { savedAt: old, pinned: true }, { savedAt: fresh }] }))
    expect(findOld(now).map((o) => [o.key, o.count])).toEqual([['dualmind.tickets', 1], ['dualmind.applications', 1], ['dualmind.history', 1]])
    expect(deleteOld(now)).toBe(3)
    expect(JSON.parse(localStorage.getItem('dualmind.tickets')!)).toEqual([{ id: 'b', createdAt: fresh }])
    expect(JSON.parse(localStorage.getItem('dualmind.history')!)).toEqual({ v: 1, data: [{ savedAt: old, pinned: true }, { savedAt: fresh }] })
    expect(findOld(now)).toEqual([])
  })
})

import { LAST_BACKUP_KEY, backupStatus, markBackupDone } from './myData';

describe('backup nudge', () => {
  beforeEach(() => localStorage.clear());
  const now = new Date(2027, 0, 31);
  it('is not due with no data, or only bookkeeping keys', () => {
    expect(backupStatus(now)).toEqual({ due: false, daysSince: null });
    localStorage.setItem('dualmind.theme', 'dark');
    localStorage.setItem('dualmind.chat', '{}');
    localStorage.setItem('dualmind_provider', 'gemini');
    expect(backupStatus(now).due).toBe(false);
  });
  it('is due when never backed up, then 30 days after the last backup', () => {
    localStorage.setItem('dualmind.history', '[]');
    expect(backupStatus(now).due).toBe(false); // an empty list is not data
    localStorage.setItem('dualmind.wins', '[1]');
    expect(backupStatus(now)).toEqual({ due: true, daysSince: null });
    markBackupDone(new Date(2027, 0, 10));
    expect(backupStatus(now)).toEqual({ due: false, daysSince: 21 });
    markBackupDone(new Date(2026, 11, 20));
    expect(backupStatus(now)).toEqual({ due: true, daysSince: 42 });
    localStorage.setItem(LAST_BACKUP_KEY, 'garbage');
    expect(backupStatus(now).daysSince).toBeNull();
  });
  it('keeps the backup date out of the backup file', () => {
    localStorage.setItem('dualmind.wins', '[1]');
    markBackupDone(now);
    expect(Object.keys(JSON.parse(buildBackup()).data)).toEqual(['dualmind.wins']);
  });
});
