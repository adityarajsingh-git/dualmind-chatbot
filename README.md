<p align="center">
  <img src="./src/assets/logo.png" alt="DualMind logo" width="96" />
</p>

<h1 align="center">DualMind 🤖</h1>

<p align="center"><b>One chatbot, two minds</b> — a Recruitment Assistant and an Employee Help Desk in a single chat interface.</p>

---

**DualMind** is a dual-mode chatbot for small companies (30–100 employees). It runs fully client-side — no backend, no API keys required, clone and run. Optionally, plug in your own Claude API key to switch from the built-in rule engine to grounded AI answers (see [AI Mode](#-ai-mode-optional-bring-your-own-key)).

## ✨ Features

**🎯 Recruitment Mode**
- Answers candidate FAQs (eligibility, application process, interview steps)
- Resume upload & analysis: reads the text of PDF (via pdf.js, in the browser), DOCX (native zip reader, no library), legacy .doc (own OLE reader, main body text only) and .txt resumes; extracts skills and experience, and scores role matches
- Suggests matching roles from a job catalog and walks through a mock application flow

**🛠️ Employee Help Mode**
- IT support, HR, leave, and payroll FAQs
- Quick-action topics for the most common employee questions

**💬 Chat Experience**
- Seamless mode switching in one conversation
- Floating chat widget, typing indicator, quick-action buttons
- Clean, responsive, WhatsApp-style UI

## ⚡ AI Mode (optional, bring your own key)

By default DualMind answers from a **rule-based engine**: stopword removal, light stemming, a synonym map, and scored retrieval over a ~60-entry FAQ knowledge base. That works offline and costs nothing.

With your own Claude API key, it upgrades to a **client-side RAG pipeline**:

1. The retrieval engine pulls the top 5 relevant knowledge-base entries for your question
2. Claude answers **only from those excerpts** (with source citations), so it can't invent policies
3. Any failure — no key, bad key, rate limit, network — silently falls back to the rule engine

To enable it: open the chat → ⚙️ settings → choose a **provider** and paste your key.
Two providers are supported:

- **Google Gemini** — has a genuinely **free tier** ([get a key](https://aistudio.google.com/apikey)); best for a zero-cost setup.
- **Claude (Anthropic)** — paid, ~₹0.20–₹1 per message ([get a key](https://platform.claude.com/)); new accounts get free trial credit.

The key is stored **only in your browser's localStorage** and sent **only to the provider you chose** — no key ever appears in the code or bundle.

```
User question ──▶ FAQ retrieval (top-5) ──▶ Gemini / Claude (grounded prompt) ──▶ answer + source
                        │                          │ (no key / any error)
                        └──────────────────────────▶ rule-based engine ──▶ answer
```

## 🎫 Optional: save tickets to MongoDB

When a user isn't satisfied and a support ticket is created, DualMind can save it to
**MongoDB Atlas** via a tiny serverless function ([api/tickets.js](api/tickets.js)) — no
Atlas credentials ever touch the browser or the repo. It's fully optional: with no
database configured, tickets just show locally as before.

To enable (all free-tier):

1. Deploy this repo to **Vercel** (auto-detects Vite; the `api/` folder becomes serverless functions).
2. In Atlas → Network Access, allow `0.0.0.0/0` (serverless IPs vary).
3. In the Vercel project → Settings → Environment Variables, add
   `MONGODB_URI` = your Atlas connection string (see [.env.example](.env.example)).
4. Redeploy. Tickets now land in the `dualmind.tickets` collection.

## 🧭 Everyday flows

**Recruitment**
- **Browse open roles** — filter by department, then **Apply** on a role. The form validates name and email, blocks a second application from the same email for the same role, and gives a reference ID.
- **Save and compare roles** — tap ☆ on a role to shortlist it (filter with ★ Saved), or tick *Compare* on 2–3 roles to see experience, location, skills every role asks for, skills only one asks for, and your fit % if you analysed a resume.
- **Upload resume** — analysis ranks roles with a match score, lists skills you have and skills to build, and adds improvement tips. Eligible roles appear as **Apply:** chips, prefilled from the resume.
- **Match a job description** — paste a posting to see a match score, skills you cover, skills to build and an experience check against your analysed resume. Only skills from the open-roles catalog are detected.
- **Interview prep** — pick a role (roles you applied to come first) and get practice questions built from its requirements, plus behavioural and "ask them" questions. Tick each one when your answer is ready; progress is kept on this device.
- **Cover letter** — pick a role (applied ones first), and get a short letter built from your analysed resume: skills you hold are stated, missing ones are phrased as "building", never claimed. Edit, copy or download; nothing is stored.
- **Application checklist** — four steps (resume ready, roles shortlisted, applied, interview prep done) that tick themselves from what you already did; each open step has a button that takes you there
- **Application pipeline** — your applications grouped by stage with counts; ones with no movement for 7+ days are flagged. Each card drafts a follow-up email (status nudge, thank-you, polite withdraw) you copy into your own mail client. Stages are the same labelled demo as My applications.
- **My applications** — review or withdraw (two-step confirm). The status timeline (Submitted → Under review → Interview) is a labelled demo derived from the application date; no real review happens.

**Overview and calendar**
- **Find anything** (button above the quick actions, or `Ctrl/⌘+K`) searches help topics, pinned answers, tickets, applications (including your private notes) and saved chats at once; each hit has a button that opens the place it lives, help topics ask the question in chat.
- **My overview** gathers the next interview, leave, holiday, claims, tickets and exit date; **Add to my calendar** downloads them as one `.ics` file (holidays optional, floating times, personal reminders only).
- **Leave planner** suggests long breaks around the (sample) company holidays for 0–3 leave days, shows days off per leave day, flags overlap with your open requests and prefills **Request leave**.
- **Wins log** keeps dated achievements with an optional impact line (this device only, max 200), filters by calendar quarter and copies or downloads a self-review summary.
- **Review pack** (employee help) — builds one editable self-review document from the Wins log, probation checkpoints and completed handover tasks, filtered by quarter, with an optional goals section; copy or download as `.txt`. Nothing extra is stored.
- **Raise / promotion case** (employee help) — pick wins from the Wins log, enter current and target yearly CTC (and the role for a promotion), and get figure-specific talking points plus an editable email asking your manager for a meeting; copy or download as `.txt`. Typed figures are saved in `dualmind.raiseCase`.
- **Chat commands** — type `log a win: …`, `add expense 450 cab`, `wfh today 8 hours`, `task: send keys to Sam` or `request leave tomorrow` and the entry is saved in the matching tool with an Undo button (strict phrases only; any other question goes to the normal answer engine). Listed in the shortcuts sheet (`?`)
- **Leave calendar** — the Holiday calendar has a "My calendar" tab: a month grid with weekends, holidays and your requested leave marked
- **Today digest controls and backup nudge** — the daily "Today at a glance" message can be switched off in AI settings, and typing "what's on today" (or "my agenda") shows it on demand, with no AI call. When you have saved data and no backup in 30 days, My data shows a banner with a one-tap download and the digest adds a reminder line.
- **Handover tracker** lists what you hand over, to whom and by when (overdue / due-soon flags, progress bar, copy or download the plan; this device only, max 60 tasks) and shows in My overview.
- **Work-from-home log** records where you worked (office, home, field) and the hours per day, with a monthly summary against an optional WFH allowance and a CSV export (this device only, one entry per date, max 400 days).
- **Probation tracker** — joining date + probation months give the confirmation date, progress and checkpoints (30-day check-in, mid review, ask for feedback); also in the overview and calendar file.

**Employee help**
- **Browse help topics** — search and filter FAQs by category, expand an answer, or **Ask in chat**.
- **Leave balance calculator** — enter allotted, taken and planned days per leave type; see days left, Leave Without Pay warnings and year-end carry-forward. Nothing is sent anywhere.
- **Request leave** — pick a type and dates (weekends skipped, half day for a single date), see the days requested and a Leave Without Pay warning based on your calculator numbers, and cancel later. Overlapping requests are blocked; only sick leave can start in the past. Requests are saved on this device only and are not sent to HR.
- **Compare offers** (recruitment) — add up to 5 job offers (yearly CTC, variable share, joining date, notice period) and see estimated take-home side by side, using the deduction percentages saved in the Salary estimator. Estimates only; stored on this device (`dualmind.offers`).
- **Offer decision sheet** (inside Compare offers, from two offers) — rate each offer 1-5 on your own criteria (growth, work-life balance, learning, or add your own), set weights, and get a ranked 0-100 score; take-home is scored automatically. Stored in `dualmind.offerDecision`.
- **Salary estimator** — enter monthly gross pay and editable percentages (basic, provident fund, income tax) plus flat deductions to see an estimated take-home. It is an estimate, not a payslip; inputs stay on this device (`dualmind.payrollForm`).
- **Salary slip explainer** — paste payslip lines for a plain explanation of each component and a net-pay cross-check. Optionally save a slip under its month (`dualmind.slips`, this device only, max 12) and compare two months to see which component changed and by how much; deleting a month is one click.
- **My tickets** — tickets raised from the "No" answer, marked *sent to the support team* or *saved on this device only*.

## 💾 What is stored in your browser

- **Pinned answers** — tap "Pin" under any bot answer to keep it (question, text and source). The "Pinned answers" button lists them with search, copy, ask again, unpin and `.txt` export; pins survive New Chat.

Everything stays in `localStorage`; **New Chat** clears only the chat and the latest resume.

| Key | Content |
| --- | --- |
| `dualmind.chat` | current conversation and mode (versioned; corrupt data is reset with a notice) |
| `dualmind.theme` | light / dark |
| `dualmind.applications` | submitted applications |
| `dualmind.tickets` | raised tickets and their save status (max 50) |
| `dualmind.history` | earlier conversations kept by New Chat / mode switch (max 20, "Chat history" modal) |
| `dualmind.leaveRequests` | leave requests from Request leave (max 50) |
| `dualmind.shortlist` | roles saved in Open roles |
| `dualmind.pins` | answers pinned with "Pin" (max 50) |
| `dualmind.interviewPrep` | questions ticked as prepared, per role |
| `dualmind.lastResume` | latest analysed resume, so Apply chips survive a refresh |
| `dualmind_provider`, `dualmind_key_<provider>`, `dualmind_model_<provider>` | AI mode settings and your API key |

**My data** (AI settings → *Manage my data*) lists these keys with item counts and sizes, downloads a JSON backup (API keys are never included), restores from a backup file (replaces current data, then reloads) and deletes everything after a confirmation.

## 🧰 Tech Stack

- **React 19** + **TypeScript**
- **Vite 7** for dev/build
- **React Router 7**
- **Anthropic SDK** + **Gemini REST** for optional AI mode
- **MongoDB Atlas** + a Vercel serverless function for optional ticket storage
- Plain CSS design system (no UI framework)

## 🚀 Getting Started

```bash
git clone https://github.com/adityarajsingh-git/dualmind-chatbot.git
cd dualmind-chatbot
npm install
npm run dev        # start dev server
npm run build      # production build
```

## 📁 Project Structure

```
api/
└── tickets.js                 # optional Vercel serverless fn → MongoDB Atlas
src/
├── App.tsx                    # main app: chat UI, modes, modals
├── components/
│   ├── LandingBackground.tsx  # landing hero
│   └── Logo.tsx               # inline SVG brand mark
├── utils/
│   ├── responseEngine.ts      # scored FAQ retrieval + keyword intents (rule-based)
│   ├── llmClient.ts           # optional AI mode: Gemini/Claude client + grounded prompt
│   ├── resumeParser.ts        # resume parsing, job matching, analysis output
│   └── ticketApi.ts           # best-effort ticket save to the backend
├── data/mockData.ts           # job catalog + generic FAQ knowledge base
├── types/index.ts             # shared TypeScript types
└── assets/                    # backgrounds
```

## 🗺️ Roadmap

Shipped features and planned work are tracked in [ROADMAP.md](./ROADMAP.md).

## 📝 Notes

All names, emails, phone numbers, and company references in the mock data are fictional. Built as a learning/hackathon concept by [Adityaraj Singh](https://github.com/adityarajsingh-git).

## 📄 License

[MIT](./LICENSE)
