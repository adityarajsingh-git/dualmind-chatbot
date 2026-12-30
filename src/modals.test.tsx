// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

beforeEach(() => {
  localStorage.clear()
  Element.prototype.scrollIntoView = () => {}
})
afterEach(cleanup)

async function openMode(mode: RegExp, seed?: () => void) {
  seed?.()
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
  await user.click(screen.getByRole('button', { name: mode }))
  return user
}

const recruitment = (seed?: () => void) => openMode(/Recruitment Assistant/, seed)
const employee = (seed?: () => void) => openMode(/Employee Help Desk/, seed)

async function fillApplyForm(user: ReturnType<typeof userEvent.setup>, name: string, email: string) {
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Full name/), name)
  await user.type(within(dialog).getByLabelText(/^Email/), email)
}

describe('apply to a role and My applications', () => {
  it('validates the form, submits, shows the application and blocks a duplicate', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Browse open roles/))
    const roles = screen.getByRole('dialog', { name: 'Open roles' })
    await user.click(within(roles).getAllByRole('button', { name: 'Apply' })[0])

    // empty submit shows inline errors and keeps the form open
    await user.click(screen.getByRole('button', { name: /Submit application/ }))
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('dialog', { name: /Apply for/ })).toBeTruthy()

    await fillApplyForm(user, 'Jane Doe', 'jane@example.com')
    await user.click(screen.getByRole('button', { name: /Submit application/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(screen.getByRole('log')).getByText(/Application received/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)).toHaveLength(1)

    // the same email cannot apply to the same role twice
    await user.click(screen.getByText(/Browse open roles/))
    await user.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: /Apply/ })[0])
    await fillApplyForm(user, 'Jane Doe', 'JANE@example.com')
    await user.click(screen.getByRole('button', { name: /Submit application/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/already applied/i)
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)).toHaveLength(1)
  }, 20000)

  it('lists applications with a labelled demo timeline and withdraws one after confirming', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([{
        ref: 'APP-TEST1', jobId: '1', jobTitle: 'Software Engineer', name: 'Jane Doe', email: 'jane@example.com',
        phone: '', note: '', appliedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
      }])))
    await user.click(screen.getByText(/My applications \(1\)/))
    const dialog = screen.getByRole('dialog', { name: 'My applications' })
    expect(within(dialog).getByText(/APP-TEST1/)).toBeTruthy()
    // 5 days old = last stage, and the status is labelled as demo
    expect(within(dialog).getByRole('list', { name: 'Status: Interview (demo)' })).toBeTruthy()
    expect(within(dialog).getByText(/No real review happens/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: /Withdraw/ }))
    await user.click(within(dialog).getByRole('button', { name: /^Yes/ }))
    expect(within(dialog).getByText(/no applications yet/i)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)).toHaveLength(0)
  })
})

describe('My applications demo controls', () => {
  it('advances the demo status, persists it and resets to the date-based stage', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([{
        ref: 'APP-TEST2', jobId: '1', jobTitle: 'Software Engineer', name: 'Jane Doe', email: 'jane@example.com',
        phone: '', note: '', appliedAt: new Date().toISOString(),
      }])))
    await user.click(screen.getByText(/My applications \(1\)/))
    const dialog = screen.getByRole('dialog', { name: 'My applications' })
    expect(within(dialog).getByRole('list', { name: 'Status: Submitted (demo)' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: /Advance status/ }))
    expect(within(dialog).getByRole('list', { name: 'Status: Under review (demo)' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)[0].demoStage).toBe(1)
    await user.click(within(dialog).getByRole('button', { name: /Reset status/ }))
    expect(within(dialog).getByRole('list', { name: 'Status: Submitted (demo)' })).toBeTruthy()
  })
})

describe('My applications history and note', () => {
  it('shows the status history and saves a private note on blur', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([{
        ref: 'APP-TEST3', jobId: '1', jobTitle: 'Software Engineer', name: 'Jane Doe', email: 'jane@example.com',
        phone: '', note: '', appliedAt: new Date().toISOString(),
      }])))
    await user.click(screen.getByText(/My applications \(1\)/))
    const dialog = screen.getByRole('dialog', { name: 'My applications' })
    expect(within(dialog).getAllByRole('listitem').some(li => /^Submitted ·/.test(li.textContent ?? ''))).toBe(true)
    await user.click(within(dialog).getByRole('button', { name: /Advance status/ }))
    expect(within(dialog).getByRole('list', { name: /Status history/ }).textContent).toMatch(/Under review .*\(demo\)/)
    await user.type(within(dialog).getByLabelText(/Private note/), 'Call recruiter Monday')
    await user.tab()
    expect(within(dialog).getByText(/Note saved/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)[0].privateNote).toBe('Call recruiter Monday')
  })
})

describe('My applications interview slot', () => {
  it('rejects a past time, saves a future slot, and can clear it', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([{
        ref: 'APP-TEST4', jobId: '1', jobTitle: 'Software Engineer', name: 'Jane Doe', email: 'jane@example.com',
        phone: '', note: '', appliedAt: new Date().toISOString(),
      }])))
    await user.click(screen.getByText(/My applications \(1\)/))
    const dialog = screen.getByRole('dialog', { name: 'My applications' })
    await user.click(within(dialog).getByRole('button', { name: /Set interview slot/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Save slot' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/date and time/)
    const input = within(dialog).getByLabelText(/Preferred date and time/)
    fireEvent.change(input, { target: { value: '2020-01-01T10:00' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save slot' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/future/)
    const future = new Date(Date.now() + 3 * 86_400_000)
    const p = (n: number) => String(n).padStart(2, '0')
    fireEvent.change(input, { target: { value: `${future.getFullYear()}-${p(future.getMonth() + 1)}-${p(future.getDate())}T10:30` } })
    await user.type(within(dialog).getByLabelText(/Place or link/), 'Video call')
    await user.click(within(dialog).getByRole('button', { name: 'Save slot' }))
    expect(within(dialog).getByRole('button', { name: /to calendar/ })).toBeTruthy()
    expect(within(dialog).getByText(/not sent to the employer/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)[0].interview.where).toBe('Video call')
    await user.click(within(dialog).getByRole('button', { name: /Clear interview slot/ }))
    expect(JSON.parse(localStorage.getItem('dualmind.applications')!)[0].interview).toBeUndefined()
    expect(within(dialog).getByRole('button', { name: /Set interview slot/ })).toBeTruthy()
  })
})

describe('My tickets', () => {
  const seed = () =>
    localStorage.setItem('dualmind.tickets', JSON.stringify([
      { id: 'TKT-1', mode: 'employee-help', summary: 'VPN is down', feedback: 'still broken', createdAt: new Date().toISOString(), storage: 'saved' },
      { id: 'TKT-2', mode: 'employee-help', summary: 'Payslip', feedback: '', createdAt: new Date().toISOString(), storage: 'pending' },
    ]))

  it('shows each ticket with its status; a stale pending one is shown as local, and Remove deletes it', async () => {
    const user = await employee(seed)
    await user.click(screen.getByText(/My tickets \(2\)/))
    const dialog = screen.getByRole('dialog', { name: 'My tickets' })
    expect(within(dialog).getByText('TKT-1')).toBeTruthy()
    expect(within(dialog).getByText(/VPN is down/)).toBeTruthy()
    expect(within(dialog).getByText('TKT-2')).toBeTruthy()
    expect(within(dialog).getAllByText(/saved on this device|this device/i).length).toBeGreaterThanOrEqual(1)

    await user.click(within(dialog).getAllByRole('button', { name: /Remove/ })[0])
    expect(within(dialog).queryByText('TKT-1')).toBeNull()
    expect(JSON.parse(localStorage.getItem('dualmind.tickets')!)).toHaveLength(1)
  })

  it('expands a ticket to its full text and shows a Copy ID button', async () => {
    const long = 'Cannot connect to the office VPN from home. ' + 'It times out after login. '.repeat(10) + 'END-MARK'
    const user = await employee(() => localStorage.setItem('dualmind.tickets', JSON.stringify([
      { id: 'TKT-9', mode: 'employee-help', summary: long, feedback: '', createdAt: new Date().toISOString(), storage: 'local' },
    ])))
    await user.click(screen.getByText(/My tickets \(1\)/))
    const dialog = screen.getByRole('dialog', { name: 'My tickets' })
    expect(within(dialog).queryByText(/END-MARK/)).toBeNull()
    expect(within(dialog).queryByRole('button', { name: /Copy ticket ID/ })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Details' }))
    expect(within(dialog).getByText(/END-MARK/)).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: /Copy ticket ID TKT-9/ })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Hide details' }))
    expect(within(dialog).queryByText(/END-MARK/)).toBeNull()
  })
})

describe('Exit letters', () => {
  it('drafts a resignation letter from the exit plan and asks for a name first', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Exit planner/ }))
    const plan = screen.getByRole('dialog', { name: 'Exit planner' })
    fireEvent.change(within(plan).getByLabelText(/^Resignation date/), { target: { value: '2099-02-01' } })
    await user.click(within(plan).getByRole('button', { name: 'Plan my exit' }))
    await user.click(within(plan).getByRole('button', { name: /Draft resignation letter/ }))

    const dialog = screen.getByRole('dialog', { name: 'Exit letters' })
    expect(within(dialog).getByText('Enter your name to generate the draft.')).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Your name'), 'Asha Rao')
    const letter = within(dialog).getByRole('textbox', { name: 'Resignation letter' }) as HTMLTextAreaElement
    expect(letter.value).toContain('my last working day will be 2 March 2099')
    expect(letter.value.trimEnd().endsWith('Asha Rao')).toBe(true)

    await user.click(within(dialog).getByRole('tab', { name: 'Handover note' }))
    expect((within(dialog).getByRole('textbox', { name: 'Handover note' }) as HTMLTextAreaElement).value).toContain('Handover note: Asha Rao')
  }, 20000)
})

describe('Salary slip explainer', () => {
  it('explains pasted lines, checks the totals and warns on a mismatch', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Salary slip explainer/))
    const dialog = screen.getByRole('dialog', { name: 'Salary slip explainer' })
    await user.click(within(dialog).getByRole('button', { name: 'Explain' }))
    expect(within(dialog).getByText(/found no lines ending in an amount/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Use a sample' }))
    await user.click(within(dialog).getByRole('button', { name: 'Explain' }))
    expect(within(dialog).getByText('Provident fund (PF)')).toBeTruthy()
    expect(within(dialog).getByText(/Take-home from these lines: ₹85,000/)).toBeTruthy()
    expect(within(dialog).queryByRole('alert')).toBeNull()

    fireEvent.change(within(dialog).getByLabelText('Payslip lines'), { target: { value: 'Basic 50000\nPF 6000\nNet Pay 60000' } })
    await user.click(within(dialog).getByRole('button', { name: 'Explain' }))
    expect(within(dialog).getAllByRole('alert').map(a => a.textContent).join(" ")).toMatch(/net pay is 60000/)
  })
})

describe('Salary estimator', () => {
  it('asks for gross pay, then shows deductions and take-home, and Reset clears it', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Salary estimator/))
    const dialog = screen.getByRole('dialog', { name: 'Salary estimator' })
    await user.click(within(dialog).getByRole('button', { name: 'Estimate' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/monthly gross pay/)

    await user.type(within(dialog).getByLabelText(/^Monthly gross pay/), '100000')
    await user.clear(within(dialog).getByLabelText(/^Income tax/))
    await user.type(within(dialog).getByLabelText(/^Income tax/), '10')
    await user.click(within(dialog).getByRole('button', { name: 'Estimate' }))
    // PF 4,800 + tax 10,000 + professional tax 200 -> 85,000
    expect(within(dialog).getByText(/Estimated take-home: ₹85,000/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.payrollForm')!).data.gross).toBe('100000')

    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(within(dialog).queryByText(/take-home/)).toBeNull()
    expect(localStorage.getItem('dualmind.payrollForm')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Request leave', () => {
  it('saves a request, warns about overlap, and cancels it', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Request leave/))
    const dialog = screen.getByRole('dialog', { name: 'Request leave' })
    expect(within(dialog).getByText(/No leave requests yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Save request' }))
    expect(within(dialog).getAllByRole('alert').length).toBeGreaterThan(0)

    const dates = dialog.querySelectorAll('input[type="date"]')
    fireEvent.change(dates[0], { target: { value: '2099-03-02' } }) // Monday
    fireEvent.change(dates[1], { target: { value: '2099-03-04' } })
    expect(within(dialog).getByText(/3 working days of Casual Leave/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Save request' }))
    expect(within(dialog).getByText(/Saved 3 days of Casual Leave/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.leaveRequests')!).data).toHaveLength(1)

    fireEvent.change(dates[0], { target: { value: '2099-03-04' } })
    fireEvent.change(dates[1], { target: { value: '2099-03-05' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save request' }))
    expect(within(dialog).getByText(/overlaps your request/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: /Cancel request/ }))
    expect(within(dialog).getByText('Cancelled')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.leaveRequests')!).data[0].status).toBe('cancelled')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Leave balance calculator', () => {
  it('shows days left and an LWP warning, rejects bad input, and Reset clears it', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Leave balance calculator/))
    const dialog = screen.getByRole('dialog', { name: 'Leave balance calculator' })
    const earned = within(within(dialog).getByRole('group', { name: 'Earned Leave' }))

    await user.type(earned.getByLabelText(/^Allotted/), 'abc')
    await user.click(within(dialog).getByRole('button', { name: 'Calculate' }))
    expect(within(dialog).getAllByRole('alert').length).toBeGreaterThanOrEqual(1)

    await user.clear(earned.getByLabelText(/^Allotted/))
    await user.type(earned.getByLabelText(/^Allotted/), '10')
    await user.type(earned.getByLabelText(/^Taken/), '4')
    await user.type(earned.getByLabelText(/^Planning/), '8')
    await user.click(within(dialog).getByRole('button', { name: 'Calculate' }))
    // balance 6, plan 8 -> 0 left and 2 days Leave Without Pay
    expect(within(dialog).getByText(/Earned Leave: 0 days left/)).toBeTruthy()
    expect(within(dialog).getByText(/2 days would be Leave Without Pay/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(within(dialog).queryByText(/days left/)).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks for at least one value when the form is empty', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Leave balance calculator/))
    await user.click(screen.getByRole('button', { name: 'Calculate' }))
    expect(screen.getByText(/at least one leave type/i)).toBeTruthy()
  })
})

describe('Resume upload', () => {
  it('rejects an unsupported file, then analyses a PDF and offers Apply chips that survive a remount', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Upload Resume for AI Analysis/))
    const dialog = screen.getByRole('dialog')
    const input = dialog.querySelector('input[type="file"]') as HTMLInputElement

    await userEvent.setup({ applyAccept: false }).upload(input, new File(['hi'], 'notes.txt', { type: 'text/plain' }))
    expect(within(dialog).getByRole('alert')).toBeTruthy()

    await user.upload(input, new File(['%PDF'], 'jane_doe.pdf', { type: 'application/pdf' }))
    // the analysis is delayed by a simulated 2 s parse
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 })
    expect(within(screen.getByRole('log')).getByText(/Resume Analysis Complete/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.lastResume')).toBeTruthy()

    cleanup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    const chips = screen.queryAllByRole('button', { name: /^Apply: / })
    expect(chips.length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Download resume analysis report' })).toBeTruthy()
    await user.click(chips[0])
    expect((screen.getByLabelText(/^Full name/) as HTMLInputElement).value.length).toBeGreaterThan(0)
  }, 15000)
})

describe('Chat history', () => {
  const seed = () => {
    const ts = new Date('2026-12-01T10:00:00Z').toISOString()
    localStorage.setItem('dualmind.history', JSON.stringify({ v: 1, data: [{
      mode: 'recruitment', savedAt: ts,
      messages: [
        { id: 'h1', sender: 'bot', content: 'Welcome back', timestamp: ts },
        { id: 'h2', sender: 'user', content: 'what interview rounds are there?', timestamp: ts }
      ]
    }] }))
  }

  it('archives the chat on New Chat and reopens it', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByRole('button', { name: /Employee Help Desk/ }))
    await user.type(screen.getByPlaceholderText('Type your message…'), 'hello there')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    await user.click(screen.getByTitle('Start a new conversation'))
    await user.click(screen.getByRole('button', { name: /Chat history \(1\)/ }))
    const dialog = screen.getByRole('dialog', { name: 'Chat history' })
    expect(within(dialog).getByText('hello there')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Open' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(screen.getByRole('log')).getByText('hello there')).toBeTruthy()
  })

  it('imports an exported chat, and rejects a bad file with a message', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByRole('button', { name: /Chat history \(1\)/ }))
    const dialog = screen.getByRole('dialog', { name: 'Chat history' })
    const input = within(dialog).getByLabelText('Import chat from a .json file')
    const ts = '2026-12-02T10:00:00.000Z'
    const good = JSON.stringify({ format: 'dualmind-chat', version: 1, mode: 'employee-help', name: 'Imported one', messages: [
      { id: 'i1', sender: 'bot', content: 'Hi', timestamp: ts }, { id: 'i2', sender: 'user', content: 'leave policy?', timestamp: ts }] })
    await user.upload(input, new File([good], 'chat.json', { type: 'application/json' }))
    expect(await within(dialog).findByText('Imported "Imported one".')).toBeTruthy()
    expect(within(dialog).getByText('Imported one')).toBeTruthy()
    await user.upload(input, new File(['not json'], 'bad.json', { type: 'application/json' }))
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/not valid JSON/)
  })

  it('deletes a saved chat only after confirmation, and Esc closes the modal', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByRole('button', { name: /Chat history \(1\)/ }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByText('what interview rounds are there?')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(screen.getByText(/No earlier chats/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(localStorage.getItem('dualmind.history')).toContain('"data":[]')
  })

  it('renames, pins and searches saved chats; the name survives reopening', async () => {
    seed()
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByRole('button', { name: /Chat history \(1\)/ }))
    const dialog = screen.getByRole('dialog', { name: 'Chat history' })
    await user.click(within(dialog).getByRole('button', { name: /^Rename/ }))
    await user.type(within(dialog).getByLabelText('Chat name'), 'Interview prep')
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    await user.click(within(dialog).getByRole('button', { name: /^Pin/ }))
    expect(within(dialog).getByText('Interview prep')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: /^Unpin/ })).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Search saved chats'), 'nothing like this')
    expect(within(dialog).getByText(/No saved chats match/)).toBeTruthy()
    await user.clear(within(dialog).getByLabelText('Search saved chats'))
    await user.type(within(dialog).getByLabelText('Search saved chats'), 'rounds')
    await user.click(within(dialog).getByRole('button', { name: 'Open' }))
    await user.click(screen.getByTitle('Start a new conversation'))
    await user.click(screen.getByRole('button', { name: /Chat history \(1\)/ }))
    const again = screen.getByRole('dialog', { name: 'Chat history' })
    expect(within(again).getByText('Interview prep')).toBeTruthy()
    expect(within(again).getByRole('button', { name: /^Unpin/ })).toBeTruthy()
  })
})

describe('My data modal', () => {
  const openData = async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByTitle('AI Mode Settings'))
    await user.click(screen.getByRole('button', { name: /Manage my data/ }))
    return { user, dialog: screen.getByRole('dialog', { name: 'My data' }) }
  }

  it('lists stored data, rejects a bad backup file and deletes everything after confirming', async () => {
    localStorage.setItem('dualmind.tickets', JSON.stringify([{ id: 'T1', mode: 'employee', summary: 's', feedback: '', createdAt: '2026-01-01T00:00:00Z', storage: 'local' }]))
    localStorage.setItem('dualmind_key_gemini', 'SECRET')
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, reload }, configurable: true })
    const { user, dialog } = await openData()
    expect(within(dialog).getByText(/Support tickets/)).toBeTruthy()
    expect(within(dialog).getByText(/1 item/)).toBeTruthy()

    await user.upload(within(dialog).getByLabelText('Backup file'), new File(['not json'], 'b.json', { type: 'application/json' }))
    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    expect(localStorage.getItem('dualmind.tickets')).not.toBeNull()

    await user.click(within(dialog).getByRole('button', { name: /Delete all my data/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Keep my data' }))
    expect(localStorage.getItem('dualmind.tickets')).not.toBeNull()
    await user.click(within(dialog).getByRole('button', { name: /Delete all my data/ }))
    await user.click(within(dialog).getByRole('button', { name: /Yes, delete everything/ }))
    expect(localStorage.getItem('dualmind_key_gemini')).toBeNull()
    expect(localStorage.getItem('dualmind.tickets')).toBeNull()
    expect(reload).toHaveBeenCalled()
  })

  it('offers to delete items older than 30 days and reloads on close', async () => {
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString()
    localStorage.setItem('dualmind.tickets', JSON.stringify([{ id: 'T1', mode: 'employee', summary: 's', feedback: '', createdAt: old, storage: 'local' }]))
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, reload }, configurable: true })
    const { user, dialog } = await openData()
    expect(within(dialog).getByText(/Older than 30 days: support tickets 1/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: /Delete old items \(1\)/ }))
    expect(within(dialog).getByText(/Deleted 1 old item/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.tickets')!)).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
  })

  it('restores a valid backup and reloads', async () => {
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, reload }, configurable: true })
    const { user, dialog } = await openData()
    const backup = JSON.stringify({ app: 'dualmind', version: 1, data: { 'dualmind.theme': 'dark' } })
    await user.upload(within(dialog).getByLabelText('Backup file'), new File([backup], 'b.json', { type: 'application/json' }))
    await waitFor(() => expect(reload).toHaveBeenCalled())
    expect(localStorage.getItem('dualmind.theme')).toBe('dark')
  })
})

describe('match a job description', () => {
  it('asks for a resume first when none is analysed', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Match a job description/))
    const dialog = screen.getByRole('dialog', { name: 'Match a job description' })
    expect(within(dialog).getByText(/Upload your resume first/)).toBeTruthy()
    expect(within(dialog).queryByLabelText(/Paste the job description/)).toBeNull()
  })

  it('validates, then shows covered skills, gaps and the match score', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.lastResume', JSON.stringify({
        name: 'Jane', experience: 2, skills: ['React'], education: '', location: '', currentRole: '',
      })))
    await user.click(screen.getByText(/Match a job description/))
    const dialog = screen.getByRole('dialog', { name: 'Match a job description' })
    await user.click(within(dialog).getByRole('button', { name: 'Check match' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/longer job description/)
    await user.type(within(dialog).getByLabelText(/Paste the job description/), 'We want React and Python experience, 3 years of experience.')
    await user.click(within(dialog).getByRole('button', { name: 'Check match' }))
    expect(within(dialog).getByText(/% match/)).toBeTruthy()
    expect(within(dialog).getByText('✓ React')).toBeTruthy()
    expect(within(dialog).getByText(/short of the 3 yr asked/)).toBeTruthy()
  })
})

describe('Leave calculator memory and link', () => {
  it('remembers inputs after reopening, forgets on Reset, and the chat link sends the question', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Leave balance calculator/))
    let dialog = screen.getByRole('dialog', { name: 'Leave balance calculator' })
    await user.type(within(within(dialog).getByRole('group', { name: 'Earned Leave' })).getByLabelText(/^Allotted/), '12')
    await user.type(within(within(dialog).getByRole('group', { name: 'Earned Leave' })).getByLabelText(/^Planning/), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Calculate' }))
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))

    await user.click(screen.getByText(/Leave balance calculator/))
    dialog = screen.getByRole('dialog', { name: 'Leave balance calculator' })
    const allotted = within(within(dialog).getByRole('group', { name: 'Earned Leave' })).getByLabelText(/^Allotted/) as HTMLInputElement
    expect(allotted.value).toBe('12')
    await user.click(within(dialog).getByRole('button', { name: 'Calculate' }))
    await user.click(within(dialog).getByRole('button', { name: /Ask in chat about leave beyond balance/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getAllByText('What if I take more leave than my balance?').length).toBeGreaterThanOrEqual(1)

    await user.click(screen.getByText(/Leave balance calculator/))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect(localStorage.getItem('dualmind.leaveForm')).toBeNull()
  })
})

describe('Help topics highlight and shortcuts sheet', () => {
  it('marks searched words in topics', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Browse help topics/))
    const dialog = screen.getByRole('dialog', { name: 'Help topics' })
    await user.type(within(dialog).getByRole('searchbox'), 'password')
    expect(dialog.querySelectorAll('mark').length).toBeGreaterThanOrEqual(1)
  })

  it('opens the shortcut list with ? (not while typing) and closes it with Esc', async () => {
    const user = await employee()
    await user.type(screen.getByRole('textbox'), '?')
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
    await user.click(document.body)
    await user.keyboard('?')
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Interview prep', () => {
  it('lists applied roles first, remembers ticks and resets them', async () => {
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([
        { ref: 'APP-1', jobId: '4', jobTitle: 'Data Analyst', name: 'Jane', email: 'j@x.io', phone: '', note: '', appliedAt: new Date().toISOString() },
      ])))
    await user.click(screen.getByText(/Interview prep/))
    const dialog = screen.getByRole('dialog', { name: 'Interview prep' })
    const select = within(dialog).getByLabelText('Role') as HTMLSelectElement
    expect(select.value).toBe('4')
    expect(within(dialog).getByRole('option', { name: 'Data Analyst (applied)' })).toBeTruthy()
    expect(within(dialog).getByRole('status').textContent).toMatch(/^0 of \d+ prepared/)
    await user.click(within(dialog).getAllByRole('checkbox')[0])
    expect(within(dialog).getByRole('status').textContent).toMatch(/^1 of \d+ prepared/)
    expect(localStorage.getItem('dualmind.interviewPrep')).toContain('intro')
    await user.click(within(dialog).getByRole('button', { name: 'Reset this role' }))
    expect(within(dialog).getByRole('status').textContent).toMatch(/^0 of/)
    expect(localStorage.getItem('dualmind.interviewPrep')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Interview prep' })).toBeNull()
  })
})

describe('Interview prep notes', () => {
  it('saves answer notes per question, builds a cheat sheet and keeps notes after reset', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Interview prep/))
    const dialog = screen.getByRole('dialog', { name: 'Interview prep' })
    expect((within(dialog).getByRole('button', { name: 'Copy cheat sheet' }) as HTMLButtonElement).disabled).toBe(true)
    expect(within(dialog).getByText(/Add notes or tick a question/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: /^Add notes: Walk me through your background/ }))
    const box = within(dialog).getByLabelText(/^Your answer notes: Walk me through/) as HTMLTextAreaElement
    expect(box.placeholder).toMatch(/Situation/)
    await user.type(box, 'Five years in payments')
    expect(JSON.parse(localStorage.getItem('dualmind.interviewNotes')!).data).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: /^Edit notes: Walk me through/ })).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: 'Copy cheat sheet' }) as HTMLButtonElement).disabled).toBe(false)
    await user.click(within(dialog).getAllByRole('checkbox')[0])
    await user.click(within(dialog).getByRole('button', { name: 'Reset this role' }))
    expect(within(dialog).getByRole('status').textContent).toMatch(/^0 of/)
    expect(localStorage.getItem('dualmind.interviewNotes')).toContain('Five years in payments')
    await user.clear(box)
    expect(localStorage.getItem('dualmind.interviewNotes')).toBeNull()
  })
})

describe('shortlist and compare roles', () => {
  it('saves roles, filters to Saved, keeps them after reopening, and compares up to 3', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Browse open roles/))
    let roles = screen.getByRole('dialog', { name: 'Open roles' })

    // empty Saved state
    await user.click(within(roles).getByRole('button', { name: /Saved \(0\)/ }))
    expect(within(roles).getByText(/No saved roles here yet/)).toBeTruthy()
    await user.click(within(roles).getByRole('button', { name: /Saved \(0\)/ }))

    const stars = within(roles).getAllByRole('button', { name: /^Save / })
    await user.click(stars[0])
    expect(stars[0].getAttribute('aria-pressed')).toBe('true')
    expect(JSON.parse(localStorage.getItem('dualmind.shortlist')!).data).toHaveLength(1)
    await user.click(within(roles).getByRole('button', { name: /Saved \(1\)/ }))
    expect(within(roles).getAllByRole('button', { name: /^Save / })).toHaveLength(1)
    await user.click(within(roles).getByRole('button', { name: /Saved \(1\)/ }))

    // compare: needs 2, caps at 3
    const boxes = within(roles).getAllByRole('checkbox')
    await user.click(boxes[0])
    expect((within(roles).getByRole('button', { name: /Compare \(1\)/ }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(boxes[1]); await user.click(boxes[2])
    expect((boxes[3] as HTMLInputElement).disabled).toBe(true)
    await user.click(within(roles).getByRole('button', { name: /Compare \(3\)/ }))
    expect(within(roles).getByRole('heading', { name: 'Compare roles' })).toBeTruthy()
    expect(within(roles).getAllByRole('group')).toHaveLength(3)
    expect(within(roles).getByText(/Upload a resume to see/)).toBeTruthy()
    await user.click(within(roles).getByRole('button', { name: /Back to roles/ }))

    // survives reopening
    await user.click(within(roles).getByRole('button', { name: 'Close' }))
    await user.click(screen.getByText(/Browse open roles/))
    roles = screen.getByRole('dialog', { name: 'Open roles' })
    expect(within(roles).getByRole('button', { name: /Saved \(1\)/ })).toBeTruthy()
  })
})

describe('Application checklist', () => {
  it('ticks steps from existing data and jumps to the right place', async () => {
    const user = await recruitment(() => {
      localStorage.setItem('dualmind.shortlist', JSON.stringify({ v: 1, data: ['1'] }))
      localStorage.setItem('dualmind.applications', JSON.stringify([
        { ref: 'APP-1', jobId: '4', jobTitle: 'Data Analyst', name: 'Jane', email: 'j@x.io', phone: '', note: '', appliedAt: new Date().toISOString() },
      ]))
    })
    await user.click(screen.getByText(/Application checklist/))
    const dialog = screen.getByRole('dialog', { name: 'Application checklist' })
    expect(within(dialog).getByRole('status').textContent).toBe('2 of 4 steps done')
    expect(within(dialog).getByText('Roles shortlisted').textContent).toContain('(done)')
    await user.click(within(dialog).getByRole('button', { name: 'Open interview prep' }))
    expect(screen.queryByRole('dialog', { name: 'Application checklist' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Interview prep' })).toBeTruthy()
  })
})

describe('holiday calendar', () => {
  it('opens from the help desk, filters by month and closes with Escape', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24) })
    try {
      const user = await employee()
      await user.click(screen.getByRole('button', { name: /Holiday calendar/ }))
      const dialog = screen.getByRole('dialog', { name: 'Holiday calendar' })
      expect(within(dialog).getAllByText('Christmas Day').length).toBe(2)
      expect(within(dialog).getAllByText('Tomorrow').length).toBe(1)
      await user.selectOptions(within(dialog).getByLabelText('Month'), 'January')
      expect(within(dialog).queryByText('Christmas Day')).toBeNull()
      expect(within(dialog).getByText('Republic Day')).toBeTruthy()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Holiday calendar' })).toBeNull()
    } finally { vi.useRealTimers() }
  })
})

describe('holiday calendar: my calendar grid', () => {
  it('shows requested leave and holidays on a month grid and steps between months', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 5) })
    try {
      const user = await employee(() => {
        localStorage.setItem('dualmind.leaveRequests', JSON.stringify({ v: 1, data: [
          { id: 'LV-1', type: 'casual', from: '2027-01-20', to: '2027-01-21', half: false, days: 2, reason: '', createdAt: '', status: 'requested' },
        ] }))
      })
      await user.click(screen.getByRole('button', { name: /Holiday calendar/ }))
      const dialog = screen.getByRole('dialog', { name: 'Holiday calendar' })
      await user.click(within(dialog).getByRole('button', { name: 'My calendar' }))
      expect(within(dialog).getByText('January 2027')).toBeTruthy()
      expect(within(dialog).getByRole('cell', { name: '2027-01-20, leave' })).toBeTruthy()
      expect(within(dialog).getByRole('cell', { name: "2027-01-26, Republic Day" })).toBeTruthy()
      expect(within(dialog).getByRole('status').textContent).toContain('2 leave days in January')
      await user.click(within(dialog).getByRole('button', { name: 'Next month' }))
      expect(within(dialog).getByText('February 2027')).toBeTruthy()
      expect(within(dialog).getByRole('status').textContent).toContain('No leave requested in February')
    } finally { vi.useRealTimers() }
  })
})

describe('quick-add from chat', () => {
  it('saves a win and an expense from chat messages and undoes the expense', async () => {
    const user = await employee()
    const box = screen.getByPlaceholderText(/Type your message/i)
    await user.type(box, 'log a win: fixed the onboarding bug{Enter}')
    expect(await screen.findByText(/Saved to your/, { exact: false }, { timeout: 3000 })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.wins')!).data[0].text).toBe('fixed the onboarding bug')
    await user.type(box, 'add expense 450 cab{Enter}')
    await waitFor(() => expect(localStorage.getItem('dualmind.claims')).not.toBeNull(), { timeout: 3000 })
    expect(JSON.parse(localStorage.getItem('dualmind.claims')!).data[0]).toMatchObject({ amount: 450, category: 'Travel' })
    const undo = screen.getAllByRole('button', { name: /Undo/ })
    await user.click(undo[undo.length - 1])
    expect(JSON.parse(localStorage.getItem('dualmind.claims')!).data).toEqual([])
    expect(screen.getByText(/Undone/)).toBeTruthy()
  })
})

describe('new joiner checklist', () => {
  it('ticks steps, remembers them, asks in chat and closes with Escape', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /New joiner checklist/ }))
    const dialog = screen.getByRole('dialog', { name: 'New joiner checklist' })
    expect(within(dialog).getByRole('status').textContent).toBe('0 of 12 done')
    await user.click(within(dialog).getByLabelText('Install the VPN and check it connects'))
    expect(within(dialog).getByRole('status').textContent).toBe('1 of 12 done')
    expect(JSON.parse(localStorage.getItem('dualmind.onboarding')!).data).toEqual(['it-vpn'])
    await user.click(within(dialog).getByRole('button', { name: 'Reset checklist' }))
    expect(localStorage.getItem('dualmind.onboarding')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: /Ask in chat: Leave policy/ }))
    expect(screen.queryByRole('dialog', { name: 'New joiner checklist' })).toBeNull()
    expect(within(screen.getByRole('log')).getByText('What is the leave policy?')).toBeTruthy()
  })
})

describe('Expense claims', () => {
  it('adds a claim, totals it by month, updates status and deletes', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Expense claims/))
    const dialog = screen.getByRole('dialog', { name: 'Expense claims' })
    expect(within(dialog).getByText(/No claims yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add claim' }))
    expect(within(dialog).getAllByRole('alert').length).toBe(2)

    await user.type(within(dialog).getByLabelText(/Amount/), '1250.5')
    fireEvent.change(dialog.querySelector('input[type="date"]')!, { target: { value: '2024-05-10' } })
    await user.click(within(dialog).getByRole('button', { name: 'Add claim' }))
    expect(within(dialog).getByText(/Claim added/)).toBeTruthy()
    expect(within(dialog).getByText(/May 2024 · 1 claim/)).toBeTruthy()
    expect(within(dialog).getAllByText(/₹1,250.50/).length).toBeGreaterThan(0)

    await user.selectOptions(within(dialog).getByLabelText(/Status of Travel claim/), 'paid')
    expect(JSON.parse(localStorage.getItem('dualmind.claims')!).data[0].status).toBe('paid')
    await user.click(within(dialog).getByRole('button', { name: /Delete Travel claim/ }))
    expect(within(dialog).getByText(/No claims yet/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Compare offers', () => {
  it('adds two offers, flags the higher take-home and removes one', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Compare offers/))
    const dialog = screen.getByRole('dialog', { name: 'Compare offers' })
    expect(within(dialog).getByText(/No offers yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add offer' }))
    expect(within(dialog).getAllByRole('alert').length).toBe(2)

    await user.type(within(dialog).getByLabelText(/Offer name/), 'Acme')
    await user.type(within(dialog).getByLabelText(/Yearly CTC/), '1200000')
    await user.click(within(dialog).getByRole('button', { name: 'Add offer' }))
    expect(within(dialog).getByText(/Add a second offer/)).toBeTruthy()

    await user.type(within(dialog).getByLabelText(/Offer name/), 'Beta')
    await user.type(within(dialog).getByLabelText(/Yearly CTC/), '1200000')
    await user.clear(within(dialog).getByLabelText(/Variable pay/))
    await user.type(within(dialog).getByLabelText(/Variable pay/), '25')
    await user.click(within(dialog).getByRole('button', { name: 'Add offer' }))
    expect(within(dialog).getByText(/Highest take-home/)).toBeTruthy()
    expect(within(dialog).getByText(/less than the best/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.offers')!).data.length).toBe(2)

    await user.click(within(dialog).getByRole('button', { name: 'Remove Beta' }))
    expect(within(dialog).queryByText(/Highest take-home/)).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Offer decision sheet', () => {
  it('appears with two offers, ranks by ratings, adds a criterion and persists', async () => {
    const offers = [
      { id: 'OF-1', name: 'Acme', ctc: 1200000, variablePct: 0, joiningDate: '', noticeDays: 0 },
      { id: 'OF-2', name: 'Beta', ctc: 1200000, variablePct: 0, joiningDate: '', noticeDays: 0 },
    ]
    const user = await recruitment(() => localStorage.setItem('dualmind.offers', JSON.stringify({ v: 1, data: offers })))
    await user.click(screen.getByText(/Compare offers/))
    const dialog = screen.getByRole('dialog', { name: 'Compare offers' })
    const sheet = within(dialog).getByRole('region', { name: 'Offer decision sheet' })
    await user.selectOptions(within(sheet).getByLabelText('Growth rating for Acme'), '2')
    await user.selectOptions(within(sheet).getByLabelText('Growth rating for Beta'), '5')
    const ranking = within(sheet).getByRole('list', { name: 'Ranked offers' })
    expect(within(ranking).getAllByRole('listitem')[0].textContent).toMatch(/#1\s*Beta/)
    expect(within(ranking).getByText(/Top choice/)).toBeTruthy()

    await user.click(within(sheet).getByRole('button', { name: 'Add criterion' }))
    expect(within(sheet).getByRole('alert').textContent).toMatch(/Name the criterion/)
    await user.type(within(sheet).getByLabelText(/New criterion/), 'Commute')
    await user.click(within(sheet).getByRole('button', { name: 'Add criterion' }))
    expect(within(sheet).getByLabelText('Commute rating for Acme')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.offerDecision')!).data.criteria.length).toBe(4)
    await user.click(within(sheet).getByRole('button', { name: 'Remove criterion Commute' }))
    expect(within(sheet).queryByLabelText('Commute rating for Acme')).toBeNull()
  })

  it('is hidden with a single offer', async () => {
    const user = await recruitment(() => localStorage.setItem('dualmind.offers', JSON.stringify({ v: 1, data: [{ id: 'OF-1', name: 'Acme', ctc: 1200000, variablePct: 0, joiningDate: '', noticeDays: 0 }] })))
    await user.click(screen.getByText(/Compare offers/))
    expect(screen.queryByRole('region', { name: 'Offer decision sheet' })).toBeNull()
  })
})

describe('Exports', () => {
  it('offers: export CSV downloads and copy-as-text reports the outcome', async () => {
    const user = await recruitment(() => localStorage.setItem('dualmind.offers', JSON.stringify({ v: 1, data: [{ id: 'OF-1', name: 'Acme', ctc: 1200000, variablePct: 0, joiningDate: '', noticeDays: 0 }] })))
    const created: Blob[] = []
    URL.createObjectURL = (b: Blob | MediaSource) => { created.push(b as Blob); return 'blob:x' }
    URL.revokeObjectURL = () => {}
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await user.click(screen.getByText(/Compare offers/))
    const dialog = screen.getByRole('dialog', { name: 'Compare offers' })
    await user.click(within(dialog).getByRole('button', { name: /Export CSV/ }))
    expect(created.length).toBe(1)
    expect(await created[0].text()).toContain('Yearly CTC (INR),1200000')
    await user.click(within(dialog).getByRole('button', { name: 'Copy as text' }))
    await waitFor(() => expect(within(dialog).getByText('Copied to clipboard.')).toBeTruthy())
    expect(writeText.mock.calls[0][0]).toContain('Acme')
  })

  it('claims: export button only appears once there is a claim', async () => {
    const user = await employee(() => localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [{ id: 'CL-1', category: 'Meals', amount: 300, date: '2026-12-01', note: '', status: 'submitted', createdAt: '' }] })))
    await user.click(screen.getByText(/Expense claims/))
    const dialog = screen.getByRole('dialog', { name: 'Expense claims' })
    expect(within(dialog).getByRole('button', { name: /Export CSV/ })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Delete Meals claim on 2026-12-01' }))
    expect(within(dialog).queryByRole('button', { name: /Export CSV/ })).toBeNull()
  })
})

describe('Pinned answers', () => {
  it('pins a bot answer, lists it after New Chat style reload, searches and unpins', async () => {
    const user = await employee()
    await user.type(screen.getByRole('textbox'), 'How do I reset my password?')
    await user.click(screen.getByRole('button', { name: 'Send message' }))
    // the welcome message is also pinnable; wait for the real answer (second Pin button) and pin that
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Pin this answer' }).length).toBeGreaterThan(1), { timeout: 5000 })
    await user.click(screen.getAllByRole('button', { name: 'Pin this answer' }).at(-1)!)
    expect(screen.getAllByRole('button', { name: 'Unpin this answer' }).length).toBe(1)
    expect(JSON.parse(localStorage.getItem('dualmind.pins')!).data[0].question).toBe('How do I reset my password?')

    await user.click(screen.getByRole('button', { name: /Pinned answers \(1\)/ }))
    const dialog = screen.getByRole('dialog', { name: 'Pinned answers' })
    expect(within(dialog).getByText('How do I reset my password?')).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Search pinned answers'), 'zzzz')
    expect(within(dialog).getByText(/No pinned answer matches/)).toBeTruthy()
    await user.clear(within(dialog).getByLabelText('Search pinned answers'))
    await user.click(within(dialog).getByRole('button', { name: /Unpin answer/ }))
    expect(within(dialog).getByText(/Nothing pinned yet/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Pin this answer' }).length).toBeGreaterThan(0)
  })
})

describe('My overview', () => {
  it('shows the empty hint, then stored items, and jumps to the right modal', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /My overview/ }))
    let dialog = screen.getByRole('dialog', { name: 'My overview' })
    expect(within(dialog).getByText(/Nothing in flight yet/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()

    localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [{ id: 'c1', category: 'Travel', amount: 500, date: '2026-12-01', note: '', status: 'submitted', createdAt: '2026-12-01T00:00:00Z' }] }))
    await user.click(screen.getByRole('button', { name: /My overview/ }))
    dialog = screen.getByRole('dialog', { name: 'My overview' })
    expect(within(dialog).getByText('1 expense claim not paid yet')).toBeTruthy()
    expect(within(dialog).queryByText(/Nothing in flight yet/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Open claims' }))
    expect(screen.queryByRole('dialog', { name: 'My overview' })).toBeNull()
    expect(screen.getByRole('dialog', { name: /expense claims/i })).toBeTruthy()
  })
})

describe('Agenda export', () => {
  it('downloads one calendar file with the dated items', async () => {
    const user = await employee()
    localStorage.setItem('dualmind.leaveRequests', JSON.stringify({ v: 1, data: [{ id: 'l1', type: 'casual', from: '2099-01-11', to: '2099-01-12', half: false, days: 2, reason: '', createdAt: '2026-12-29T00:00:00Z', status: 'requested' }] }))
    let blob: Blob | null = null
    URL.createObjectURL = ((b: Blob) => { blob = b; return 'blob:x' }) as typeof URL.createObjectURL
    URL.revokeObjectURL = () => {}
    HTMLAnchorElement.prototype.click = () => {}
    await user.click(screen.getByRole('button', { name: /My overview/ }))
    const dialog = screen.getByRole('dialog', { name: 'My overview' })
    await user.click(within(dialog).getByRole('checkbox', { name: /Include company holidays/ }))
    await user.click(within(dialog).getByRole('button', { name: /Download calendar \(1 event\)/ }))
    const text = await (blob as unknown as Blob).text()
    expect(text).toContain('SUMMARY:Leave: ')
    expect(text).toContain('DTEND;VALUE=DATE:20990113')
  })
})

describe('Probation tracker', () => {
  it('validates, shows the confirmation date, remembers inputs and shows in the overview', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Probation tracker/ }))
    const dialog = screen.getByRole('dialog', { name: 'Probation tracker' })
    await user.click(within(dialog).getByRole('button', { name: 'Show my timeline' }))
    expect(within(dialog).getByText('Pick your joining date')).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText(/^Joining date/), { target: { value: '2099-01-10' } })
    await user.clear(within(dialog).getByLabelText(/^Probation \(months\)/))
    await user.type(within(dialog).getByLabelText(/^Probation \(months\)/), '20')
    await user.click(within(dialog).getByRole('button', { name: 'Show my timeline' }))
    expect(within(dialog).getByText('Enter whole months, 1 to 12')).toBeTruthy()
    await user.clear(within(dialog).getByLabelText(/^Probation \(months\)/))
    await user.type(within(dialog).getByLabelText(/^Probation \(months\)/), '3')
    await user.click(within(dialog).getByRole('button', { name: 'Show my timeline' }))
    expect(within(dialog).getByText(/Confirmation date: .*10 Apr,? 2099/)).toBeTruthy()
    expect(within(dialog).getByText(/Your probation starts/)).toBeTruthy()

    await user.click(within(dialog).getByRole('checkbox', { name: /Agree your probation goals/ }))
    await user.keyboard('{Escape}')
    expect(JSON.parse(localStorage.getItem('dualmind.probation')!).data).toEqual({ join: '2099-01-10', months: '3', done: ['goals'] })

    await user.click(screen.getByRole('button', { name: /My overview/ }))
    const ov = screen.getByRole('dialog', { name: 'My overview' })
    expect(within(ov).getByText(/Confirmation date: 10 Apr/)).toBeTruthy()
    expect(within(ov).getByRole('button', { name: /Download calendar \(\d+ events?\)/ })).toBeTruthy()
    await user.click(within(ov).getByRole('button', { name: 'Open probation tracker' }))
    expect(screen.getByRole('dialog', { name: 'Probation tracker' })).toBeTruthy()
  })
})

describe('Exit planner', () => {
  it('validates, plans the last working day, remembers inputs and shows in the overview', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Exit planner/ }))
    const dialog = screen.getByRole('dialog', { name: 'Exit planner' })
    await user.click(within(dialog).getByRole('button', { name: 'Plan my exit' }))
    expect(within(dialog).getByText('Pick the date you resign (or plan to)')).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText(/^Resignation date/), { target: { value: '2099-02-01' } })
    await user.click(within(dialog).getByRole('button', { name: 'Plan my exit' }))
    expect(within(dialog).getByText(/Last working day: .*2 Mar,? 2099/)).toBeTruthy()
    expect(within(dialog).getByText(/fill in the/)).toBeTruthy()

    await user.type(within(dialog).getByLabelText(/^Days you will serve/), '99')
    expect(within(dialog).queryByText(/Last working day:/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Plan my exit' }))
    expect(within(dialog).getByText('Enter whole days, 0 to 30')).toBeTruthy()
    await user.clear(within(dialog).getByLabelText(/^Days you will serve/))

    await user.click(within(dialog).getByRole('checkbox', { name: /Write a handover document/ }))
    await user.keyboard('{Escape}')
    expect(JSON.parse(localStorage.getItem('dualmind.exitPlan')!).data).toEqual({ resign: '2099-02-01', notice: '30', serve: '', done: ['handover'] })

    await user.click(screen.getByRole('button', { name: /My overview/ }))
    const ov = screen.getByRole('dialog', { name: 'My overview' })
    expect(within(ov).getByText(/Last working day: 2 Mar/)).toBeTruthy()
    await user.click(within(ov).getByRole('button', { name: 'Open exit planner' }))
    expect(screen.getByRole('dialog', { name: 'Exit planner' })).toBeTruthy()
  })
})

describe('Application pipeline', () => {
  it('groups applications by stage, flags stale ones and copies a follow-up draft', async () => {
    const old = new Date(Date.now() - 20 * 86_400_000).toISOString()
    const user = await recruitment(() =>
      localStorage.setItem('dualmind.applications', JSON.stringify([
        { ref: 'APP-OLD', jobId: 'x', jobTitle: 'Data Analyst', name: 'Jane Doe', email: 'jane@example.com', phone: '', note: '', appliedAt: old, demoStage: 1 },
        { ref: 'APP-NEW', jobId: 'y', jobTitle: 'Designer', name: 'Jane Doe', email: 'jane@example.com', phone: '', note: '', appliedAt: new Date().toISOString() },
      ]))
    )
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(screen.getByText(/Application pipeline/))
    const dialog = screen.getByRole('dialog', { name: 'Application pipeline' })
    expect(within(dialog).getByRole('region', { name: 'Submitted (1)' })).toBeTruthy()
    expect(within(dialog).getByRole('region', { name: 'Under review (1)' })).toBeTruthy()
    expect(within(dialog).getByText(/1 application has had no movement/)).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: /Status nudge for Data Analyst/ }))
    const draft = within(dialog).getByRole('textbox', { name: 'Email draft' }) as HTMLTextAreaElement
    expect(draft.value).toContain('Subject: Following up – Data Analyst application')
    await user.click(within(dialog).getByRole('button', { name: 'Copy draft' }))
    expect(writeText).toHaveBeenCalledWith(draft.value)
    expect(within(dialog).getByText('Copied to clipboard.')).toBeTruthy()
  }, 20000)
})

describe('Weekly goal and interview readiness (pipeline)', () => {
  const seedApp = () => localStorage.setItem('dualmind.applications', JSON.stringify([
    { ref: 'APP-R1', jobId: '1', jobTitle: 'Software Engineer', name: 'Jane Doe', email: 'jane@example.com', phone: '', note: '', appliedAt: new Date().toISOString(),
      interview: { start: '2099-03-02T10:00', minutes: 30, where: 'Video' } },
  ]))

  it('sets, validates and clears a weekly goal', async () => {
    const user = await recruitment(seedApp)
    await user.click(screen.getByText(/Application pipeline/))
    const dialog = screen.getByRole('dialog', { name: 'Application pipeline' })
    await user.type(within(dialog).getByLabelText(/Applications to send each week/), '0')
    await user.click(within(dialog).getByRole('button', { name: 'Save goal' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/whole number from 1 to 50/)

    await user.clear(within(dialog).getByLabelText(/Applications to send each week/))
    await user.type(within(dialog).getByLabelText(/Applications to send each week/), '1')
    await user.click(within(dialog).getByRole('button', { name: 'Save goal' }))
    expect(within(dialog).getByText(/1 of 1 applications this week · goal met/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.searchGoal')).toBe('1')

    await user.click(within(dialog).getByRole('button', { name: 'Clear goal' }))
    expect(localStorage.getItem('dualmind.searchGoal')).toBeNull()
    expect(within(dialog).getByLabelText(/Applications to send each week/)).toBeTruthy()
  }, 20000)

  it('shows readiness for an upcoming interview and opens the next step', async () => {
    const user = await recruitment(seedApp)
    await user.click(screen.getByText(/Application pipeline/))
    const dialog = screen.getByRole('dialog', { name: 'Application pipeline' })
    const card = within(dialog).getByRole('region', { name: 'Interview readiness' })
    expect(within(card).getByText(/0% ready/)).toBeTruthy()
    expect(within(card).getByText(/No referee has agreed yet/)).toBeTruthy()
    await user.click(within(card).getByRole('button', { name: 'Practise questions for Software Engineer' }))
    expect(screen.getByRole('dialog', { name: /Interview prep/i })).toBeTruthy()
  }, 20000)
})

describe('Today digest', () => {
  it('adds a once-a-day summary after the welcome when something is in flight', async () => {
    await employee(() => localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [
      { id: 'CL-D', category: 'Travel', amount: 900, date: '2026-12-02', note: '', status: 'submitted', createdAt: '' },
    ] })))
    expect(screen.getByText(/Today at a glance/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.digestDay')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  }, 20000)

  it('stays quiet when nothing is in flight', async () => {
    await employee()
    expect(screen.queryByText(/Today at a glance/)).toBeNull()
  }, 20000)
})

describe('Today digest on demand and switch', () => {
  const claim = () => localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [
    { id: 'CL-D', category: 'Travel', amount: 900, date: '2026-12-02', note: '', status: 'submitted', createdAt: '' },
  ] }))

  it('answers "what\'s on today" in chat even after the daily message was shown', async () => {
    const user = await employee(() => { claim(); localStorage.setItem('dualmind.digestDay', new Date().toISOString().slice(0, 10)) })
    expect(screen.queryByText(/Today at a glance/)).toBeNull()
    await user.type(screen.getByPlaceholderText(/Type your message/i), "what's on today?{Enter}")
    expect(await screen.findByText(/Today at a glance/, undefined, { timeout: 3000 })).toBeTruthy()
  }, 20000)

  it('the Settings switch turns the daily message off and back on', async () => {
    const user = userEvent.setup()
    localStorage.setItem('dualmind.digestOff', '1')
    claim()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByTitle('AI Mode Settings'))
    const box = screen.getByLabelText(/Show the daily/) as HTMLInputElement
    expect(box.checked).toBe(false)
    await user.click(box)
    expect(localStorage.getItem('dualmind.digestOff')).toBeNull()
    await user.click(box)
    expect(localStorage.getItem('dualmind.digestOff')).toBe('1')
  }, 20000)
})

describe('Backup nudge', () => {
  it('shows a banner when there is data and no recent backup, and clears it after downloading', async () => {
    localStorage.setItem('dualmind.wins', JSON.stringify({ v: 1, data: [{ id: 'a', date: '2026-02-10', text: 'Led it', impact: '' }] }))
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Open HR Buddy chat' }))
    await user.click(screen.getByTitle('AI Mode Settings'))
    await user.click(screen.getByRole('button', { name: /Manage my data/ }))
    const dialog = screen.getByRole('dialog', { name: 'My data' })
    expect(within(dialog).getByText(/not downloaded a backup yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Download backup now' }))
    expect(within(dialog).queryByText(/not downloaded a backup yet/)).toBeNull()
    expect(within(dialog).getByText(/Backup downloaded/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.lastBackup')).toMatch(/^\d{4}-/)
  }, 20000)
})

describe('Find anything', () => {
  it('searches across stored data, jumps to the owning modal and opens with Ctrl+K', async () => {
    const user = await recruitment(() => {
      localStorage.setItem('dualmind.applications', JSON.stringify([
        { ref: 'APP-F1', jobId: 'x', jobTitle: 'Data Analyst', name: 'Jane Doe', email: 'jane@example.com', phone: '', note: '', appliedAt: new Date().toISOString() },
      ]))
    })
    await user.click(screen.getByText(/Find anything/))
    const dialog = screen.getByRole('dialog', { name: 'Find anything' })
    expect(within(dialog).getByText(/Type at least 2 letters/)).toBeTruthy()

    await user.type(within(dialog).getByRole('searchbox', { name: 'Search everything' }), 'zzzzqq')
    expect(within(dialog).getByText(/Nothing found/)).toBeTruthy()

    await user.clear(within(dialog).getByRole('searchbox'))
    await user.type(within(dialog).getByRole('searchbox'), 'analyst')
    expect(within(dialog).getByRole('region', { name: 'Applications' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: /Open My applications: Data Analyst/ }))
    expect(screen.getByRole('dialog', { name: 'My applications' })).toBeTruthy()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Find anything' })).toBeTruthy()
  }, 20000)

  it('finds saved expense claims and holidays and opens their modals', async () => {
    const user = await recruitment(() => {
      localStorage.setItem('dualmind.claims', JSON.stringify({ v: 1, data: [
        { id: 'CL-Z', category: 'Travel', amount: 1250, date: '2026-12-02', note: 'Airport cab', status: 'submitted', createdAt: '' },
      ] }))
    })
    await user.click(screen.getByText(/Find anything/))
    const dialog = screen.getByRole('dialog', { name: 'Find anything' })
    await user.type(within(dialog).getByRole('searchbox'), 'airport')
    expect(within(dialog).getByRole('region', { name: 'Expense claims' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: /Open Expense claims/ }))
    expect(screen.getByRole('dialog', { name: /Expense claims/ })).toBeTruthy()
  }, 20000)
})

describe('Salary slip comparison', () => {
  it('saves two months, compares them, and remembers them after reopening', async () => {
    const user = await employee()
    await user.click(screen.getByText(/Salary slip explainer/))
    let dialog = screen.getByRole('dialog', { name: 'Salary slip explainer' })
    expect(within(dialog).getByText(/Save two months of slips/)).toBeTruthy()
    const saveMonth = async (text: string, month: string) => {
      fireEvent.change(within(dialog).getByLabelText('Payslip lines'), { target: { value: text } })
      await user.click(within(dialog).getByRole('button', { name: 'Explain' }))
      await user.click(within(dialog).getByRole('button', { name: 'Save this slip' }))
      expect(within(dialog).getByText('Pick the slip’s month first.')).toBeTruthy()
      fireEvent.change(within(dialog).getByLabelText('Slip month'), { target: { value: month } })
      await user.click(within(dialog).getByRole('button', { name: 'Save this slip' }))
    }
    await saveMonth('Earnings\nBasic 50000\nDeductions\nTDS 8800', '2026-10')
    expect(within(dialog).getByText(/Save one more month to compare/)).toBeTruthy()
    await saveMonth('Earnings\nBasic 50000\nBonus 5000\nDeductions\nTDS 10000', '2026-11')
    const region = within(dialog).getByRole('region', { name: 'Slip comparison' })
    expect(region.textContent).toMatch(/rose by ₹3,800/)
    expect(region.textContent).toMatch(/Bonus \/ variable pay is new this month/)
    expect(region.textContent).toMatch(/Income tax \(TDS\) went up by ₹1,200/)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await user.click(screen.getByText(/Salary slip explainer/))
    dialog = screen.getByRole('dialog', { name: 'Salary slip explainer' })
    expect(within(dialog).getByRole('region', { name: 'Slip comparison' })).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Delete October 2026 slip' }))
    expect(within(dialog).getByText(/Save one more month to compare/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.slips')).toContain('2026-11')
  })
})

describe('Cover letter', () => {
  it('drafts a letter from the saved resume, lists applied roles first and shows validation', async () => {
    const user = await recruitment(() => {
      localStorage.setItem('dualmind.lastResume', JSON.stringify({ name: 'Jane Doe', experience: 3, skills: ['SQL', 'Excel'], education: '', location: '', currentRole: 'Analyst' }))
      localStorage.setItem('dualmind.applications', JSON.stringify([
        { ref: 'APP-1', jobId: '4', jobTitle: 'Data Analyst', name: 'Jane', email: 'j@x.io', phone: '', note: '', appliedAt: new Date().toISOString() },
      ]))
    })
    await user.click(screen.getByText(/Cover letter/))
    const dialog = screen.getByRole('dialog', { name: 'Cover letter' })
    expect((within(dialog).getByLabelText('Role') as HTMLSelectElement).value).toBe('4')
    const letter = () => (within(dialog).getByLabelText('Cover letter text') as HTMLTextAreaElement).value
    expect(letter()).toContain('Jane Doe')
    expect(letter()).toContain('Data Analyst')
    await user.type(within(dialog).getByLabelText(/^Company/), 'Acme')
    expect(letter()).toContain('at Acme')
    await user.clear(within(dialog).getByLabelText('Your name'))
    expect(within(dialog).queryByLabelText('Cover letter text')).toBeNull()
    expect(within(dialog).getByText('Enter your name to generate the draft.')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Cover letter' })).toBeNull()
  })

  it('stays generic and offers a resume upload when none was analysed', async () => {
    const user = await recruitment()
    await user.click(screen.getByText(/Cover letter/))
    const dialog = screen.getByRole('dialog', { name: 'Cover letter' })
    expect(within(dialog).getByText(/No resume analysed yet/)).toBeTruthy()
    await user.type(within(dialog).getByLabelText('Your name'), 'Sam')
    expect((within(dialog).getByLabelText('Cover letter text') as HTMLTextAreaElement).value).not.toContain('I already work')
  })
})

describe('Leave planner', () => {
  it('suggests bridge days and prefills Request leave', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30) })
    try {
      const user = await employee()
      await user.click(screen.getByRole('button', { name: /Leave planner/ }))
      const planner = screen.getByRole('dialog', { name: 'Leave planner' })
      expect(within(planner).getAllByText(/Republic Day/).length).toBeGreaterThan(0)
      await user.selectOptions(within(planner).getByLabelText('Leave days I can spare'), 'None (holidays only)')
      expect(within(planner).queryByText(/Republic Day/)).toBeNull()
      expect(within(planner).getAllByText('No leave needed').length).toBeGreaterThan(0)
      await user.selectOptions(within(planner).getByLabelText('Leave days I can spare'), 'Up to 1 day')
      await user.click(within(planner).getByRole('button', { name: /Request leave for Mon,? 25 Jan/ }))
      const req = screen.getByRole('dialog', { name: 'Request leave' })
      expect((within(req).getByLabelText('From') as HTMLInputElement).value).toBe('2027-01-25')
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('button', { name: /Request leave/ }))
      expect((within(screen.getByRole('dialog', { name: 'Request leave' })).getByLabelText('From') as HTMLInputElement).value).toBe('')
    } finally { vi.useRealTimers() }
  })
})

describe('Wins log', () => {
  it('validates, saves, filters by quarter, builds a summary and deletes', async () => {
    localStorage.setItem('dualmind.wins', JSON.stringify({ v: 1, data: [{ id: 'o', date: '2026-02-10', text: 'Old win', impact: '' }] }))
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Wins log/ }))
    const dialog = screen.getByRole('dialog', { name: 'Wins log' })
    await user.click(within(dialog).getByRole('button', { name: 'Add win' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Describe what you did/)
    await user.type(within(dialog).getByLabelText(/^What did you do/), 'Led the migration')
    await user.type(within(dialog).getByLabelText(/Impact/), 'Saved two days a month')
    await user.click(within(dialog).getByRole('button', { name: 'Add win' }))
    expect(within(dialog).getByText('Win saved.')).toBeTruthy()
    expect(within(dialog).getByText('Led the migration')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.wins')!).data).toHaveLength(2)
    await user.selectOptions(within(dialog).getByLabelText('Period'), '2026 Q1')
    expect(within(dialog).queryByText('Led the migration')).toBeNull()
    expect(within(dialog).getByText('Old win')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Delete win: Old win' }))
    expect(within(dialog).queryByText('Old win')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Wins log' })).toBeNull()
  })

  it('shows an empty state', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Wins log/ }))
    expect(within(screen.getByRole('dialog', { name: 'Wins log' })).getByText(/No wins yet/)).toBeTruthy()
  })
})

describe('Handover tracker', () => {
  it('validates, adds, completes, deletes and shows an empty state', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Handover tracker/ }))
    const dialog = screen.getByRole('dialog', { name: 'Handover tracker' })
    expect(within(dialog).getByText(/No handover tasks yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add task' }))
    expect(within(dialog).getAllByRole('alert')).toHaveLength(2)
    await user.type(within(dialog).getByLabelText(/^Task/), 'Document releases')
    await user.type(within(dialog).getByLabelText(/Handing over to/), 'Asha')
    await user.click(within(dialog).getByRole('button', { name: 'Add task' }))
    expect(within(dialog).getByText('Task added.')).toBeTruthy()
    expect(within(dialog).getByText('0 of 1 done')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.handover')!).data).toHaveLength(1)
    await user.click(within(dialog).getByRole('checkbox', { name: 'Mark done: Document releases' }))
    expect(within(dialog).getByText('1 of 1 done')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Delete task: Document releases' }))
    expect(within(dialog).getByText(/No handover tasks yet/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.handover')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Handover tracker' })).toBeNull()
  })
})

describe('Work-from-home log', () => {
  it('validates, logs, summarises against the allowance and deletes', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Work-from-home log/ }))
    const dialog = screen.getByRole('dialog', { name: 'Work-from-home log' })
    expect(within(dialog).getByText(/No days logged yet/)).toBeTruthy()
    await user.clear(within(dialog).getByLabelText(/^Hours worked/))
    await user.click(within(dialog).getByRole('button', { name: 'Log day' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/Enter the hours/)
    await user.type(within(dialog).getByLabelText(/^Hours worked/), '7.5')
    await user.selectOptions(within(dialog).getByLabelText('Where did you work?'), 'wfh')
    await user.type(within(dialog).getByLabelText(/WFH allowance/), '0')
    await user.click(within(dialog).getByRole('button', { name: 'Log day' }))
    expect(within(dialog).getByText('Day logged.')).toBeTruthy()
    expect(within(dialog).getByText(/1 day · 7.5 h/)).toBeTruthy()
    await user.clear(within(dialog).getByLabelText(/WFH allowance/))
    await user.type(within(dialog).getByLabelText(/WFH allowance/), '1')
    expect(within(dialog).getByText(/WFH 1 of 1/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Log day' }))
    expect(within(dialog).getByText('Day updated.')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.workLog')!).data.days).toHaveLength(1)
    await user.click(within(dialog).getByRole('button', { name: /^Delete 20/ }))
    expect(within(dialog).getByText(/No days logged yet/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Work-from-home log' })).toBeNull()
  })
})

describe('Negotiation helper', () => {
  const seedOffer = () => localStorage.setItem('dualmind.offers', JSON.stringify({ v: 1, data: [{ id: 'o1', name: 'Acme', ctc: 1200000, variablePct: 0, joiningDate: '', noticeDays: 30 }] }))

  it('shows an empty state that leads to Compare offers', async () => {
    const user = await recruitment()
    await user.click(screen.getByRole('button', { name: /Negotiation helper/ }))
    const dialog = screen.getByRole('dialog', { name: 'Negotiation helper' })
    expect(within(dialog).getByText(/No saved offers yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add an offer' }))
    expect(screen.getByRole('dialog', { name: 'Compare offers' })).toBeTruthy()
  })

  it('validates figures, drafts the email, keeps edits until a figure changes, and saves', async () => {
    const user = await recruitment(seedOffer)
    await user.click(screen.getByRole('button', { name: /Negotiation helper/ }))
    const dialog = screen.getByRole('dialog', { name: 'Negotiation helper' })
    const email = () => within(dialog).getByLabelText('Counter-offer email') as HTMLTextAreaElement
    expect(email().value).toMatch(/₹13,80,000/)
    const target = within(dialog).getByLabelText(/^My target CTC/)
    await user.clear(target)
    await user.type(target, '1100000')
    expect(within(dialog).getByRole('alert').textContent).toMatch(/more than the offer/)
    expect(within(dialog).queryByLabelText('Counter-offer email')).toBeNull()
    await user.clear(target)
    await user.type(target, '1400000')
    expect(email().value).toMatch(/₹14,00,000/)
    await user.type(within(dialog).getByLabelText(/^Your name/), 'Asha')
    expect(email().value.trim().endsWith('Asha')).toBe(true)
    await user.type(email(), ' EXTRA')
    expect(email().value).toMatch(/EXTRA$/)
    await user.type(within(dialog).getByLabelText(/^Current CTC/), '1000000')
    expect(email().value).not.toMatch(/EXTRA/)
    expect(within(dialog).getByText('+40%')).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.negotiation')!).data.o1.target).toBe('1400000')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Negotiation helper' })).toBeNull()
  })
})

describe('Referees', () => {
  const seedApp = () => localStorage.setItem('dualmind.applications', JSON.stringify([
    { ref: 'APP-1', jobId: '4', jobTitle: 'Data Analyst', name: 'Jane', email: 'j@x.io', phone: '', note: '', appliedAt: new Date().toISOString() },
  ]))

  it('shows an empty state, validates, adds, changes status, drafts a request and removes', async () => {
    const user = await recruitment(seedApp)
    await user.click(screen.getByRole('button', { name: /Referees/ }))
    const dialog = screen.getByRole('dialog', { name: 'Referees' })
    expect(within(dialog).getByText(/No referees yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Add referee' }))
    expect(within(dialog).getAllByRole('alert')).toHaveLength(2)
    await user.type(within(dialog).getByLabelText(/^Name/), 'Meera Rao')
    await user.type(within(dialog).getByLabelText(/^How they know/), 'Former manager at Acme')
    await user.selectOptions(within(dialog).getByLabelText('For application'), 'Data Analyst')
    await user.click(within(dialog).getByRole('button', { name: 'Add referee' }))
    expect(within(dialog).getByText('Added Meera Rao.')).toBeTruthy()
    expect(within(dialog).getByText(/0 agreed · 0 waiting · 1 to ask/)).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: 'Copy agreed referees' }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(within(dialog).getByRole('button', { name: 'Draft request' }))
    const req = within(dialog).getByLabelText('Request to Meera Rao') as HTMLTextAreaElement
    expect(req.value).toMatch(/Dear Meera,[\s\S]*the Data Analyst role[\s\S]*Jane/)
    await user.selectOptions(within(dialog).getByLabelText('Status for Meera Rao'), 'Agreed')
    expect(within(dialog).getByText(/1 agreed · 0 waiting · 0 to ask/)).toBeTruthy()
    expect(JSON.parse(localStorage.getItem('dualmind.referees')!).data[0].status).toBe('agreed')
    expect((within(dialog).getByRole('button', { name: 'Copy agreed referees' }) as HTMLButtonElement).disabled).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Remove Meera Rao' }))
    expect(within(dialog).getByText(/No referees yet/)).toBeTruthy()
    expect(localStorage.getItem('dualmind.referees')).toBeNull()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Referees' })).toBeNull()
  })
})

describe('Review pack', () => {
  it('builds a pack from wins and handover, switches sections off and edits text', async () => {
    localStorage.setItem('dualmind.wins', JSON.stringify({ v: 1, data: [{ id: 'a', date: '2026-02-10', text: 'Led the migration', impact: '' }, { id: 'b', date: '2026-11-10', text: 'Cut costs', impact: '' }] }))
    localStorage.setItem('dualmind.handover', JSON.stringify({ v: 1, data: [{ id: 'h', title: 'Write docs', owner: 'Ravi', due: '', done: true }] }))
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Review pack/ }))
    const dialog = screen.getByRole('dialog', { name: 'Review pack' })
    const box = () => within(dialog).getByLabelText('Review pack text') as HTMLTextAreaElement
    expect(box().value).toMatch(/Led the migration/)
    expect(box().value).toMatch(/Write docs \(handed to Ravi\)/)
    expect((within(dialog).getByLabelText(/Probation checkpoints/) as HTMLInputElement).disabled).toBe(true)

    await user.selectOptions(within(dialog).getByLabelText('Period'), '2026 Q4')
    expect(box().value).not.toMatch(/Led the migration/)
    expect(box().value).toMatch(/Cut costs/)
    await user.click(within(dialog).getByLabelText(/Completed handover tasks/))
    expect(box().value).not.toMatch(/Write docs/)
    await user.type(within(dialog).getByLabelText(/Goals for the next period/), 'Lead a team')
    expect(box().value).toMatch(/GOALS FOR THE NEXT PERIOD\nLead a team/)
    await user.type(box(), '!!')
    expect(within(dialog).getByRole('button', { name: 'Discard edits' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Review pack' })).toBeNull()
  })

  it('shows an empty state with a link to the Wins log', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Review pack/ }))
    const dialog = screen.getByRole('dialog', { name: 'Review pack' })
    expect(within(dialog).getByText(/Nothing to put in the pack yet/)).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Open Wins log' }))
    expect(screen.getByRole('dialog', { name: 'Wins log' })).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Review pack' })).toBeNull()
  })
})

describe('Raise case', () => {
  it('stays empty until figures are valid, then builds the sheet from picked wins', async () => {
    localStorage.setItem('dualmind.wins', JSON.stringify({ v: 1, data: [{ id: 'a', date: '2026-11-10', text: 'Cut costs', impact: 'saved 3 lakh' }, { id: 'b', date: '2026-10-10', text: 'Mentored joiners', impact: '' }] }))
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Raise \/ promotion case/ }))
    const dialog = screen.getByRole('dialog', { name: 'Raise case' })
    expect(within(dialog).getByText(/Enter your current and target yearly CTC/)).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/Current yearly CTC/), '1000000')
    await user.type(within(dialog).getByLabelText(/Yearly CTC you ask for/), '1200000')
    const box = () => within(dialog).getByLabelText('Case sheet text') as HTMLTextAreaElement
    expect(box().value).toMatch(/20% more/)
    expect(box().value).toMatch(/Cut costs \(impact: saved 3 lakh\)/)
    await user.click(within(dialog).getByLabelText(/Mentored joiners/))
    expect(box().value).not.toMatch(/Mentored joiners/)
    await user.click(within(dialog).getByLabelText('Promotion'))
    expect(within(dialog).getByText(/Enter your current and target yearly CTC and the role you want/)).toBeTruthy()
    await user.type(within(dialog).getByLabelText(/Role you ask for/), 'Lead')
    expect(box().value).toMatch(/move to Lead/)
    expect(JSON.parse(localStorage.getItem('dualmind.raiseCase')!).data.target).toBe('1200000')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Raise case' })).toBeNull()
  })

  it('points to the Wins log when it is empty', async () => {
    const user = await employee()
    await user.click(screen.getByRole('button', { name: /Raise \/ promotion case/ }))
    const dialog = screen.getByRole('dialog', { name: 'Raise case' })
    await user.click(within(dialog).getByRole('button', { name: 'Open Wins log' }))
    expect(screen.getByRole('dialog', { name: 'Wins log' })).toBeTruthy()
  })
})
