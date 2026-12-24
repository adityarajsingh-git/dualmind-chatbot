import { beforeEach, describe, expect, it } from 'vitest'
import { ONBOARDING_KEY, loadOnboarding, onboardingProgress, saveOnboarding, toggleStep } from './onboarding'

// minimal in-memory localStorage for the node environment
beforeEach(() => {
  const store = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  } as Storage
})

describe('onboarding', () => {
  it('toggles a step on and off', () => {
    expect(toggleStep([], 'it-vpn')).toEqual(['it-vpn'])
    expect(toggleStep(['it-vpn'], 'it-vpn')).toEqual([])
  })
  it('counts only known steps', () => {
    expect(onboardingProgress(['it-vpn', 'gone']).done).toBe(1)
    expect(onboardingProgress([]).total).toBe(12)
  })
  it('round-trips, drops unknown ids and clears the key when empty', () => {
    saveOnboarding(['it-vpn', 'hr-bank'])
    expect(loadOnboarding()).toEqual(['it-vpn', 'hr-bank'])
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify({ v: 1, data: ['it-vpn', 'old-step', 5] }))
    expect(loadOnboarding()).toEqual(['it-vpn'])
    saveOnboarding([])
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull()
  })
  it('resets corrupt data', () => {
    localStorage.setItem(ONBOARDING_KEY, '{nope')
    expect(loadOnboarding()).toEqual([])
    expect(localStorage.getItem(ONBOARDING_KEY)).toBeNull()
  })
})
