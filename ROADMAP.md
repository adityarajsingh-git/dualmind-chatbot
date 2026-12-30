# DualMind — Roadmap

One small, complete increment at a time. Items are derived from README.md and the
current code; tick an item in the same commit that ships it, and add follow-ups
you discover as new unchecked entries.

## ✅ Shipped
- [x] Rule-based engine: stopwords, light stemming, synonym map, scored retrieval over the FAQ knowledge base
- [x] Recruitment mode: candidate FAQs, simulated resume upload and skill match scoring, job catalog, mock application flow
- [x] Employee help mode: IT / HR / leave / payroll FAQs with quick-action topics
- [x] Optional AI mode (Gemini or Claude, bring your own key) with client-side RAG and silent fallback
- [x] Optional ticket persistence to MongoDB Atlas via `api/tickets.js` (Vercel serverless)

## 🔨 Chat experience
- [x] Persist the conversation in `localStorage` so a page refresh keeps the chat and the active mode; "Clear chat" is the existing New Chat button (already shipped)
- [x] Show which path answered when AI mode fell back (already shipped: fallback replies carry an inline "Answer from built-in knowledge base" note)
- [x] Make source citations in AI answers expandable: tap a citation to reveal the knowledge-base excerpt it came from (AI answers only; rule-engine answers keep the plain source line)
- [x] "Was this helpful?" thumbs on each bot answer (already shipped: the satisfaction check after every answer offers the same yes/no, and "no" opens the ticket/feedback flow)
- [x] Export the current conversation as a `.txt` download (header download button)

## 🔨 Robustness
- [x] Add Vitest and unit tests for the retrieval engine: stopword removal, stemming, synonym expansion, scoring order (`npm test`)
- [x] Validate `api/tickets.js` input (required ticketId, string types, truncated lengths) and return structured error JSON with HTTP 400
- [x] Handle provider rate-limit and quota errors with a short, friendly inline message (`fallbackNote` in `llmClient.ts`)
- [x] Guard the resume upload against empty, oversized (> 5 MB) and unsupported files with an inline error in the modal (`validateResumeFile`)

## 🔨 Accessibility & polish
- [x] Keyboard support for the floating widget: Esc closes (unless a modal is open), focus moves into the chat on open (already shipped) and back to the launcher on close
- [x] `aria-live` region so screen readers announce new bot messages
- [x] Esc also closes the settings, resume-upload and feedback modals (confirmation modals stay explicit-dismiss)
- [x] Audit the widget on narrow (≤ 360 px) screens: chat is already full-screen ≤ 640 px with `100dvh`; fixed the input row shrinking and two confirmation modals that could clip on short screens (code audit only)
- [ ] Verify the widget on a real ≤ 360 px phone with the on-screen keyboard open `(owner)`
- [x] Dark theme toggle in the chat header, persisted in `localStorage` (`dualmind.theme`); implemented as a CSS filter on the chat window, modals stay light
- [x] Dark theme for modals: the card of each modal gets the same invert filter when dark is on (backdrop stays dim)
- [ ] Exact token-based dark colours (move inline colours to `--dm-*` variables)

## 🔨 Retrieval quality
- [x] "resetting", "running", "stopped" match their base form: the stemmer strips a doubled final consonant (known bug in the project notes)
- [x] Rule engine: a question with no FAQ match offers the quick-action topics instead of a bare default reply (already shipped: `DEFAULT_RESPONSE` lists the topics with example questions)
- [x] Unit tests for `generateBotResponse`: greeting, thanks, FAQ hit, topic fallback, default reply

## 🔨 Chat experience (more)
- [x] Input is capped at 1000 characters (native `maxLength`, so pasted text is trimmed) with a visible counter from 800
- [x] When the AI provider call is slow (> 10 s), the typing indicator shows a "still working…" hint
- [x] Settings modal: "Test key" button reports whether the entered key works before the first question (one tiny provider call, key need not be saved)

## 🔨 Docs
- [x] README Roadmap section links to ROADMAP.md instead of duplicating it

## 🧑‍💻 Needs the owner (agent must skip)
- [ ] Deploy to Vercel and connect MongoDB Atlas for tickets
- [ ] Add screenshots / GIF and a live demo link to README

## 🔨 Rule engine
- [x] "applied" / "tried" / "replied" match their base form ("apply", "try", "reply") in the rule engine
- [x] Rule-engine answers show a Source line that expands to the matched FAQ, like AI answers do
- [x] When nothing matches, the example questions in the default reply are tappable chips (latest reply only)

## 🔨 Chat experience
- [x] Copy button on each bot message ("Copied ✓" for 1.5 s, "Copy failed" if the clipboard is blocked)
- [x] Chat input has a visible character limit hint and trims pasted text over 1000 characters (same change as above)
- [x] Scroll-to-bottom button appears when the user has scrolled up in a long chat (↓ Latest pill)
- [x] Auto-scroll does not yank the view down when the user has scrolled up (their own sent message still scrolls)

## 🔨 Accessibility & polish
- [x] Focus is trapped inside open modals and returns to the trigger on close (modals also get `role="dialog"` + `aria-modal`)
- [ ] Dark theme colours move from inline hex to `--dm-*` CSS variables

## 🔨 Robustness
- [x] Unit tests for `api/_saveTicket.js` validation and `statusFor()` (via `saveTicket`, no DB needed)
- [x] Unit tests for `ticketApi.ts` failure paths (network down, non-200)

## 🔨 Recruitment
- [x] Resume analysis ranks eligible roles with a match score (%), skills you have vs skills to build, and lists the closest roles with their gaps when nothing is eligible
- [x] Browse the full job catalog from a quick action ("Browse open roles" modal with department filter, requirements, and a "check my fit" shortcut to resume upload)

## 🔨 Recruitment (next)
- [x] User can apply to a specific role from the Open roles modal: validated form (name, email, optional phone, note), duplicate-application guard, success message with a reference ID
- [x] User can review their submitted applications ("My applications" modal, persisted in `localStorage`) and withdraw one
- [x] Resume analysis offers "Apply" on each eligible role, prefilled from the resume (chips above the input; name/email/phone prefilled, held in memory so they disappear on New Chat or refresh)
- [x] Resume upload shows a progress / parsing state and a clear error if the file text cannot be read

- [x] Persist the latest resume analysis so the Apply chips survive a refresh (`dualmind.lastResume`; eligible roles re-derived on load)

## 🔨 Employee help (next)
- [x] User can browse FAQ topics by category (IT, HR, leave, payroll) from a "Browse help topics" modal with search, expand an answer, and "Ask in chat"
- [x] Leave-balance helper: "Leave balance calculator" modal; user enters allotted/taken/planned days per leave type and sees days left, LWP warning and year-end carry-forward (no backend)
- [x] Ticket creation shows a status line (sent to the support team vs saved on this device only) and a "My tickets" modal lists past tickets with that status
- [ ] Poll the backend for a ticket's real status (open / resolved) `(owner: needs an admin/status API decision)`

## 🔨 Reliability & quality (next)
- [x] Component tests (Vitest + jsdom + Testing Library) for the main flows: open/close, mode pick and switch, send message, modal + Esc, chat restore, corrupt-data notice, theme toggle (`src/App.test.tsx`)
- [x] Component tests for the apply flow, ticket flow and leave calculator modals (`src/modals.test.tsx`)
- [x] Saved chat uses a versioned schema with per-message validation and a "couldn't restore your chat" notice on corrupt data; theme and AI settings go through safe storage accessors and a stale model id falls back to the default
- [x] Split the self-contained `App.tsx` modals into `src/components/` files: Open roles, Help topics, Leave calculator, My applications, My tickets (each owns its local UI state; App keeps the open flags)
- [ ] Move the remaining modals (Apply, Chat history, Resume upload, Settings, confirmations) into `src/components/`; they share more App state, so extract the pure parts first

## 🔨 Bigger bets
- [x] Real PDF parsing for resumes with pdf.js (lazy-loaded legacy build; text PDFs are read for name, email, phone, skills and experience; scanned PDFs get a clear error; unreadable PDFs keep the filename-based demo profile)
- [x] DOCX resume parsing (word/document.xml read with a small zip reader + native `DecompressionStream`; text DOCX gives name, contact, skills, experience; empty DOCX gets a clear error)
- [x] Legacy `.doc` resume parsing: own OLE compound-file reader + Word piece table (`docText.ts`), no dependency; unreadable/encrypted files keep the demo profile, empty ones get a clear error
- [ ] Admin view to browse saved tickets (owner: needs auth decision)
- [ ] Split `App.tsx` into smaller components
- [ ] Editable knowledge base per company (owner: product decision)
- [ ] Application emails: send the confirmation through a real mail provider `(owner)`

## 🔨 AI reliability
- [x] When an AI request hangs, it times out after 30 s, falls back to the built-in answer with a clear note, and the user can press "Stop" while waiting to cancel it and get the built-in answer at once
- [x] After a fallback caused by a transient error (network, rate limit, timeout, stop, offline), the latest reply offers "Try AI again" that re-asks the same question (not after a rejected key)
- [x] When the browser is offline, the chat shows a small banner and AI mode is skipped without waiting for a failure

## 🔨 Test coverage
- [x] Component tests for the apply-to-role, My applications, My tickets and leave calculator flows (`src/modals.test.tsx`)
- [x] Component tests for the resume upload, analysis and apply-from-resume flow (`src/modals.test.tsx`)

## 🔨 Chat experience (next)
- [x] User can search inside the current conversation and jump between matches (header search bar, n of m, Enter / Shift+Enter, Esc closes search first)
- [x] Search highlights the matched words inside the message text (`<mark>`, the active match is a stronger yellow); a query that spans a **bold** boundary is not highlighted
- [x] Pressing ↑ in an empty input recalls the previous message for editing and resending (↑ / ↓ walk the history)
- [x] User can keep several saved conversations and switch between them ("Chat history" modal: New Chat and mode switch archive the current chat, Open restores it, Delete asks first; max 20, local only)
- [x] Rename, pin and search saved conversations in the Chat history modal (name and pin survive reopening and refresh; pinned chats are exempt from the 20-chat cap, max 10 pins)
- [x] Fix flaky component test `searches the conversation…`: the delayed post-send focus stole the caret from the search bar (real race, fixed in `focusChatInput`)
- [x] Flaky leave calculator test: real race, the delayed chat-input focus stole keystrokes from modal fields (`focusChatInput` now skips when focus is inside a dialog); also fixed a stale-closure update in the leave form inputs

## 🔨 Recruitment (more)
- [x] Resume analysis adds concrete "how to improve your fit" tips for the closest role (missing skills, experience gap)
- [x] Applications show a status timeline (Submitted → Under review → Interview) driven by a local, clearly labelled demo status

## 🔨 Code health
- [ ] Split `App.tsx` (2k+ lines) into feature components (chat, modals) without behaviour change, protected by the component tests

## 🔨 Docs
- [x] README documents the apply flow, My tickets, leave calculator and help topics, plus the localStorage keys the app uses
- [x] Component test for the My applications status timeline (resume improvement tips are covered by unit tests)

## 🔨 Privacy & data (refreshed 2026-12-24)
- [x] "My data" modal (opened from AI settings): lists everything DualMind keeps in this browser with item counts and sizes, downloads a JSON backup (API keys are never included), restores from a backup file with validation, and deletes all local data after a confirmation
- [x] Data page shows which items are older than 30 days and offers "Delete old items" (tickets, applications, unpinned saved chats; reloads on close)

## 🔨 Recruitment (later)
- [x] User can paste a job description and see how their analysed resume matches it ("Match a job description" modal: score, covered skills, gaps, experience check; only catalog-vocabulary skills are detected)
- [x] Job description match recognises skills beyond the catalog: a ~60-skill built-in vocabulary (also used when reading resumes) plus short bullets under a Requirements / Skills heading (max 15 skills)
- [x] Fix leave calculator "Ask in chat about leave beyond balance" link (handler was a double arrow, click did nothing)
- [x] Application status timeline can be advanced or reset manually for demos ("Advance (demo)" / "Reset" in My applications; override stored as `demoStage`)
- [x] Interview-prep quick action: practice questions per role (applied roles first) built from the job catalog, with a persisted "prepared" checklist and progress count
- [x] Fix Open roles "Check my fit" button (handler was never called, same double-arrow bug as the leave link)

## 🔨 Employee help (later)
- [x] Leave calculator remembers the last inputs (`dualmind.leaveForm`, listed in My data); Reset forgets them
- [x] Help topics search highlights matched words in questions and answers (the Help topics modal is the policy search)

## 🔨 Quality (later)
- [x] Keyboard shortcut cheat-sheet: `?` key or header "?" button
- [x] Error boundary around the app: a render crash shows a "Something went wrong" card with Reload

## 🔨 Next up (refreshed 2026-12-24)

### Recruitment
- [x] User can shortlist roles (star in Open roles), filter to "Saved", and compare up to 3 roles side by side (experience, location, shared vs unique skills, and fit % when a resume was analysed); shortlist persists and shows in My data
- [x] User can download the resume analysis (profile, every role with score, gaps and tips) as a `.txt` report (button above the Apply chips)
- [x] Application status history: My applications shows when each demo stage was reached and lets the user add a private note per application (saved on blur, 500 chars)
- [x] "Application checklist" modal (resume ready, roles shortlisted, applied, interview prep done), derived from what the user already did, each open step has a button that jumps to the right place (`checklist.ts`, nothing extra stored)

### Employee help
- [x] Ticket detail view in My tickets: "Details" expands the full text and offers Copy ID (single-ticket removal already existed)
- [x] Payroll helper: "Salary estimator" modal with editable deduction percentages and flat deductions, take-home per month and year, labelled as an estimate, inputs remembered (`dualmind.payrollForm`)

### Reliability & accessibility
- [ ] Move the remaining modals (Apply, Chat history, Resume upload, Settings, confirmations) into `src/components/`
- [x] Respect `prefers-reduced-motion` and add visible focus rings on all custom buttons (global `:focus-visible` outline and a reduced-motion media query in `index.css`)
- [x] Atomic restore in My data: the previous data is snapshotted and put back if any `setItem` fails

## 🔨 Next up (refreshed again 2026-12-24)

### Employee help
- [x] "Request leave" modal: pick type, dates (weekends skipped) and optional half day, see days requested and balance warning from the leave calculator numbers, overlap guard, list and cancel requests (local only, clearly labelled as not sent to HR)
- [x] Company holiday calendar modal: upcoming holidays with a month filter and "days until", used by leave requests to skip holidays (sample list in `holidays.ts`)
- [x] New-joiner onboarding checklist for employees (IT setup, HR forms, policies read), persisted in `dualmind.onboarding`, with "Ask" in chat per step
- [x] Reimbursement claim tracker: "Expense claims" modal to log claims (category, amount, date, note), totals per month with pending amount, manual status (submitted / approved / paid / rejected), delete; local only (`claims.ts`, `dualmind.claims`)

### Recruitment
- [x] Offer comparison: "Compare offers" modal (up to 5 offers: CTC, variable %, joining date, notice) with a side-by-side take-home table using the salary estimator's saved percentages, best offer flagged (`offers.ts`, `dualmind.offers`)
- [x] Interview scheduler: pick a preferred slot (date/time, duration, place or link) on an application card in My applications, with an `.ics` calendar download; local reminder only (`interviewIcs` in `applications.ts`)

### Chat
- [x] Export / import a single saved conversation from Chat history (`.json`): per-chat Export button, "Import chat" with friendly errors for bad files (`exportEntryJson` / `importEntry` in `history.ts`)
- [x] "Pin" on each bot answer (replaces message reactions): pinned answers keep the question, text and source, survive New Chat, and are reviewed in a "Pinned answers" modal with search, copy, ask again, unpin and `.txt` export (`pins.ts`, `dualmind.pins`, max 50)

- [ ] Holiday list is a sample: let the owner replace it per company without editing code `(owner: product decision)`

### Code health
- [ ] Dark theme colours move from inline hex to `--dm-*` variables (duplicate of earlier entry)
- [ ] Move remaining modals into `src/components/` (duplicate of earlier entry)
- [x] Exports: "Export CSV" on Expense claims and on the offer comparison table, plus "Copy as text" for offers (`exportFile.ts`, formula-safe CSV with UTF-8 BOM)

## 🔨 Next up (refreshed 2026-12-30)

### Cross-tool
- [x] "My overview" modal: one place that shows the next interview, upcoming leave, next holiday, unpaid claims, tickets and onboarding progress, each row jumping to its modal
- [x] "Last working day" planner for employees: notice period, last working day (skipping weekends and holidays), leave encashment and notice-buyout estimate from the saved leave and salary inputs, and an exit checklist
- [x] Agenda export: "Add to my calendar" in My overview downloads one `.ics` with upcoming interviews, requested leave, last working day and (optional) holidays (`agenda.ts`)
- [x] Global "Find anything" search across help topics, pinned answers, tickets, applications and saved chats (quick-action button or Ctrl/⌘+K; `findAnything.ts`)
- [x] Find anything also covers expense claims, leave requests and holidays

### Employee help
- [x] Probation tracker for employees: joining date and months give the confirmation date, a progress bar, 30-day / mid / feedback checkpoints and a checklist; shows in My overview and the calendar download (`probation.ts`, `dualmind.probation`)
- [x] Salary-slip explainer: paste the slip lines and get a plain explanation of each component, totals cross-checked against the stated net pay (`slipExplainer.ts`, nothing stored)

### Recruitment
- [x] Candidate pipeline board: "Application pipeline" modal groups applications by stage with counts and flags ones with no movement for 7+ days (`pipeline.ts`)
- [x] Follow-up email drafts (status nudge, thank-you, polite withdraw) per application, copied to the clipboard from the pipeline modal

### Recruitment (follow-ups)
- [x] Cover letter drafter: pick a role, get an editable letter from the analysed resume (honest about skill gaps), copy or download `.txt` (`coverLetter.ts`)

### Employee help (follow-ups)
- [x] Exit letters: from the Exit planner, draft a resignation letter (dates from the plan) and a handover note skeleton, editable, copy or download `.txt` (`exitLetters.ts`)
- [x] Salary-slip explainer: explicitly save a slip per month (local, max 12, listed in My data) and compare two months, biggest change first (`slipHistory.ts`)

### Code health
- [ ] Move the remaining modals (Apply, Chat history, Resume upload, Settings) into `src/components/`

## 🔨 Next up (refreshed 2026-12-30, round 2)

### Employee help
- [x] Leave planner: from the holiday list, suggest the best breaks (long weekends and bridge days) for 0–3 leave days, show days off per leave day, flag ones that overlap an existing request, and prefill "Request leave" with the chosen dates
- [x] Wins log for review time: user logs achievements by date with an optional impact line, filters by quarter, and gets a copyable self-review summary (`dualmind.wins`)
- [x] Notice-period handover tracker: handover tasks with owner and due date, overdue / due-soon flags, progress, copy or download, shown in My overview (`handover.ts`)
- [x] Working-hours / WFH day log with a monthly summary, optional WFH allowance warning and CSV export (`workLog.ts`)

### Recruitment
- [x] Interview practice notes: per-question answer notes with a STAR prompt, "ready" ticks, copy or download a cheat sheet of notes and ready questions (`interviewPrep.ts`, `dualmind.interviewNotes`)
- [x] Salary negotiation helper: pick a saved offer, set target / floor / current CTC, see take-home and uplift per figure, talking points, and an editable counter-offer email (`negotiation.ts`, `dualmind.negotiation`)
- [x] Reference tracker: "Referees" modal with status (to ask / asked / agreed / declined), optional application link, polite request draft and copy of agreed referees (`referees.ts`, `dualmind.referees`)

### Chat
- [x] "Today" digest as the first message after choosing a mode: the top rows of My overview, shown at most once a day and only when something is in flight (`digest.ts`, `dualmind.digestDay`)

### Code health
- [ ] Move the remaining modals (Apply, Chat history, Resume upload, Settings) into `src/components/`

### Follow-ups (2026-12-30)
- [x] Find anything also searches referees, wins, handover tasks and interview notes

## 🔨 Next up (refreshed 2026-12-30, round 3)

### Recruitment
- [x] Interview readiness card in the pipeline modal: per upcoming interview, a score from practice questions ticked, answer notes written and an agreed referee, with a next-step button per gap (`readiness.ts`). Cover letters are not stored, so they are not part of the score
- [x] Job search goals: weekly application target with progress bar and week streak in the pipeline modal (`searchGoal.ts`, `dualmind.searchGoal`)
- [x] Offer decision sheet: weigh saved offers on user-chosen criteria (growth, commute, WFH, learning) with weights, and show a ranked table next to the take-home comparison (`offerDecision.ts`, `dualmind.offerDecision`; take-home is a built-in auto-scored criterion)

### Employee help
- [x] Review pack: one download that gathers the wins summary, probation checkpoints and completed handover tasks into a self-review document for appraisal time (`reviewPack.ts`, "Review pack" quick action; nothing new stored)
- [x] Raise and promotion case builder: pick wins, add the current and target CTC, get an editable talking-points sheet and an email to the manager (`raiseCase.ts`, `dualmind.raiseCase`)
- [x] Holiday-adjusted leave calendar: "My calendar" tab in the Holiday calendar modal shows a Monday-first month grid with weekends, holidays and requested leave marked, month stepping and a leave-day count (`leaveCalendar.ts`)

### Chat
- [x] Settings switch to turn the "Today" digest off (`dualmind.digestOff`), plus asking "what's on today" in chat returns the digest on demand (`isTodayQuery`, `digestOnDemand`)
- [x] Quick-add from chat: "log a win: ..." or "add expense 450 cab" creates the entry in the matching tool and confirms with an undo (`quickAdd.ts`; undo lives in memory for the open chat only)
- [x] Quick-add also for WFH days, handover tasks and leave ("wfh today 8 hours", "task: send keys to Sam", "request leave tomorrow"), listed under Chat commands in the shortcuts sheet

### Data
- [x] Backup nudge: if the user has local data and has not exported a backup in 30 days, My data shows a banner with a one-tap download; the Today digest carries the same reminder (`backupStatus`, `dualmind.lastBackup`, kept out of backup files)
