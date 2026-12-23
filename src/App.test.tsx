// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  // jsdom has no layout engine, so scrollIntoView does not exist
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

async function openChat() {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
  return user
}

describe('App main flows', () => {
  it('opens the chat on the mode picker and closes it again', async () => {
    const user = await openChat()
    expect(screen.getByText('Choose your assistance mode')).toBeTruthy()
    await user.click(screen.getByTitle('Close Chatbot'))
    expect(screen.getByRole('button', { name: 'Open HR Buddy chat' })).toBeTruthy()
  })

  it('picking a mode shows its quick actions, and Switch changes mode', async () => {
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: /Recruitment Assistant/ }))
    expect(screen.getByText(/Browse open roles/)).toBeTruthy()
    await user.click(screen.getByTitle('Switch assistant mode'))
    expect(screen.getByText(/Browse help topics/)).toBeTruthy()
    expect(screen.queryByText(/Browse open roles/)).toBeNull()
  })

  it('sends a message and gets a bot reply', async () => {
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: /Employee Help Desk/ }))
    await user.type(screen.getByPlaceholderText('Type your message…'), 'how do I reset my password?')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    const log = screen.getByRole('log')
    expect(within(log).getByText('how do I reset my password?')).toBeTruthy()
    // the reply is delayed by the typing indicator; wait until the answer repeats the topic
    await waitFor(() => expect(within(log).getAllByText(/password/i).length).toBeGreaterThan(1), { timeout: 5000 })
    expect((screen.getByPlaceholderText('Type your message…') as HTMLInputElement).value).toBe('')
  })

  it('opens and closes the help topics modal with Esc', async () => {
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: /Employee Help Desk/ }))
    await user.click(screen.getByText(/Browse help topics/))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('restores the saved chat after a remount, and shows a notice for corrupt data', async () => {
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: /Recruitment Assistant/ }))
    cleanup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    expect(screen.getByText('Recruitment & Career Support')).toBeTruthy()

    cleanup()
    localStorage.setItem('dualmind.chat', '{not json')
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    expect(screen.getByRole('status').textContent).toMatch(/restore/i)
  })

  it('toggles the dark theme and remembers it', async () => {
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(localStorage.getItem('dualmind.theme')).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeTruthy()
  })

  it('Stop cancels a hanging AI request and answers from the built-in knowledge base', async () => {
    localStorage.setItem('dualmind_provider', 'gemini')
    localStorage.setItem('dualmind_key_gemini', 'k')
    vi.stubGlobal('fetch', vi.fn((_u: string, init: { signal: AbortSignal }) =>
      new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    ))
    const user = await openChat()
    await user.click(screen.getByRole('button', { name: /Employee Help Desk/ }))
    await user.type(screen.getByPlaceholderText('Type your message…'), 'how do I reset my password?')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await user.click(await screen.findByRole('button', { name: 'Stop AI answer' }))
    await waitFor(() => expect(within(screen.getByRole('log')).getByText(/AI request stopped/)).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Stop AI answer' })).toBeNull()
    vi.unstubAllGlobals()
  })
})
