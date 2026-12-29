# BriefReady

**Paste a vague client request. Get a draft brief that never presents a guess as a fact.**

Built by **Anbumani M** (solo) for the **CodePulse** hackathon, Round 2.

BriefReady reads a project request such as *"Build a modern website quickly"* and separates:

- ✓ **Confirmed**: what the client clearly said, with their exact words quoted
- ? **Unclear**: vague or hedged wording such as "modern", "ASAP", "a few pages", "maybe"
- ✗ **Missing**: decisions every website project needs that the client never mentioned

It then drafts an editable **brief** (filled only from Confirmed points), a **deliverables checklist**, and a short, ranked list of **client questions** you can copy as a chat message or an email.

---

## Try it in 30 seconds

1. Open the app and click a sample, for example **"The classic vague one"** or **"Trap: tempts an AI to guess"**.
2. Click **Analyse request**.
3. **Review**: click any green or amber highlight in the original request to see how it was read.
4. **Brief and checklist**: edit any field; edits are tagged "Edited by you". Click **Copy brief (Markdown)**.
5. **Client questions**: tick or untick questions, edit the wording, then **Copy as chat message** or **Copy as email**.

No login. Nothing is stored on the server. Your last session is kept in your own browser.

---

## How it works: the evidence lock

The AI proposes; code decides.

```
paste ──► 1. Pre-scan (code rules) ──────────────┐
      └─► 2. AI extraction (optional) ──► 3. Quote check (code)
                                                 │
                       4. Vague + hedge checks ◄─┘
                       5. Merge duplicates
                       6. Decision map: Confirmed / Unclear / Missing
                       7. Brief (Confirmed only) + checklist + ranked questions
```

| Step | Who | What it does |
| --- | --- | --- |
| Pre-scan | Code | Regex rules find clear facts (dates, ₹ amounts, named pages, features) and vague words. Works with no AI at all. |
| AI extraction | AI | Returns candidate points as JSON: decision, label, **exact quote**, short value. |
| Quote check | Code | Finds every quote in the request (ignoring case, curly quotes and spacing) and records its position. **Not found = rejected**, shown under "Removed by the checks". |
| Number check | Code | A summary may only contain numbers that are in its quote ("a few pages" can never become "5 pages"). |
| Vague and hedge checks | Code | A "Confirmed" point containing vague wording, or inside a hedged sentence ("maybe", "not sure"), becomes Unclear. |
| Decision map | Code | 13 decisions in `src/lib/decisionMap.ts`. Any decision with no evidence is **Missing**. |
| Brief | Code | Filled from Confirmed points only. Everything else reads **To be confirmed**. The AI never writes the brief. |
| Questions | Code | One per open decision, ranked Blocker → Scope risk → Detail, top 7 selected. Vague wording becomes a multiple-choice question. |

If the AI key is missing or the AI fails, the app falls back to the code rules and says so on screen. If the server cannot be reached, the same rules run in the browser. **The core workflow never breaks.**

---

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local   # optional: add an AI key
npm run dev                  # http://localhost:3000
npm test                     # 13 tests for the checks and the rules
npm run build                # production build
```

### AI settings (optional)

Any OpenAI-compatible chat API works. Set these in `.env.local` locally, or in Vercel → Project → Settings → Environment Variables:

| Variable | Example |
| --- | --- |
| `AI_API_KEY` | your key (leave empty for rules-only mode) |
| `AI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` (Gemini, default) |
| `AI_MODEL` | `gemini-2.5-flash` |

Other examples are in `.env.example` (Groq, OpenAI, local Ollama).

### Deploy to Vercel

1. Push this folder to a GitHub repository.
2. On vercel.com, click **Add New → Project** and import the repository.
3. Add the AI variables above (optional) and click **Deploy**.

---

## Project structure

```
src/
  app/
    page.tsx                 the single-page app
    api/analyze/route.ts     server route: validation, rate limit, AI call, fallback
  components/
    BriefReadyApp.tsx        state, flow, readiness bar, tabs
    SourcePane.tsx           original request with clickable highlights
    ReviewPanel.tsx          Confirmed / Unclear / Missing + "Removed by the checks"
    BriefEditor.tsx          editable brief and checklist, copy as Markdown
    QuestionsPanel.tsx       ranked questions, copy as chat or email
  lib/
    decisionMap.ts           the 13 decisions and their risk tiers
    rules.ts                 pre-scan: vague words, hedges, clear facts
    ai.ts                    AI prompt and OpenAI-compatible client (server only)
    schema.ts                Zod schemas for AI output and requests
    verify.ts                quote locating and number check (the evidence lock)
    pipeline.ts              merge, decisions, brief, checklist, readiness
    questions.ts             question templates and ranking
    format.ts                Markdown, chat and email output
    mask.ts                  hides emails and phone numbers in the browser
    samples.ts               sample requests
tests/pipeline.test.ts       unit tests
```

---

## Round 2 submission notes

### Completed features

1. Paste a request (up to 5,000 characters) or load one of 4 sample requests
2. Hybrid analysis: code rules pre-scan plus optional AI extraction
3. Evidence lock: every point's quote is located in the request by code; unverifiable AI points are rejected and listed
4. Number check: summaries cannot add numbers that are not in the quote
5. Vague-word and hedge detection that downgrades Confirmed to Unclear
6. Decision map of 13 decisions with Blocker / Scope risk / Detail tiers; Missing found by code
7. Original request shown with clickable highlights (green Confirmed, amber Unclear), linked both ways to the review
8. Review grouped into Confirmed, Unclear and Missing, each with quotes and source tags ("Found by code rules" / "Found by AI, checked by code")
9. Editable brief built only from Confirmed points, with "To be confirmed" for the rest and "Edited by you" tags plus undo
10. Editable deliverables checklist: tick, edit, remove and add items
11. Ranked client questions (top 7 selected), editable, with multiple-choice options for vague wording
12. Copy brief as Markdown; copy questions as a chat message or an email
13. Ready-to-start bar: how many of the 7 blocking decisions are settled
14. Privacy mask: emails and phone numbers hidden in the browser before analysis and restored on screen
15. Works without an AI key, and falls back automatically if the AI or server fails
16. Session saved in the browser only; nothing stored on the server
17. Input validation, length limit and a basic rate limit on the server
18. 13 automated tests

### Technology

Next.js 15 (App Router) with React 19 and TypeScript · Tailwind CSS 4 · Zod 4 · any OpenAI-compatible LLM API (default Gemini) · Vitest · Vercel hosting. No database, no login, no third-party integrations.

### Changes from the Round 1 plan

| Plan | Now | Why |
| --- | --- | --- |
| 6 blocking decisions | 7: "Deliverable" added | A request that does not say what to build cannot start |
| "Vague words become choices" and "Ready-to-start check" were Round 3 improvements | Both delivered early in Round 2 | They turned out to be small once the decision map existed |
| AI provider to be chosen | Any OpenAI-compatible API, configured by environment variables | Lets judges and users run it with a free provider, or with no AI at all |
| AI does extraction | Code rules also extract, and run alone when no AI is available | The core workflow must never break during judging |
| Survey results in Round 2 | Survey had no responses | Replaced by measurable tests on sample and trap requests |

### Three major improvements for Round 3

1. **Client reply loop with change history.** Paste the client's answer; BriefReady re-analyses it against the open questions, moves points from Missing or Unclear to Confirmed with the reply quoted as new evidence, keeps every earlier value, and shows a timeline of what changed and who said it.
2. **Measured accuracy with a custom-trained model.** A labelled test set of at least 50 requests (including trap requests), an evaluation page reporting invented-fact rate and missing-decision recall, and a small model trained for this task (using Adaption credits or open-source fine-tuning), compared against the general model.
3. **More project types with automatic detection.** Separate decision maps, vague-word lists and question sets for web apps, mobile apps, online stores and design or branding work, chosen automatically from the request and switchable by the user.

### Disclosure

This project was built during the CodePulse build window with significant help from an AI assistant (Claude, by Anthropic), which generated much of the initial code under my direction. All sample requests are invented. Open-source libraries are used under their licences.
