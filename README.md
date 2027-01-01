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

1. Open the app and pick a sample. Start with **"Bakery (fairly detailed)"**, then try **"Trap: tempts an AI to guess"**.
2. Click **Analyse request**. It usually takes under 10 seconds.
3. **1. Review**: click any highlight in the original request to see how it was read (✓ solid green = Confirmed, ? dashed amber = Unclear).
4. **2. Brief and checklist**: edit any field; edits are tagged "Edited by you". Click **Copy brief (Markdown)**.
5. **3. Questions for the client**: tick or untick questions, edit the wording, then **Copy as chat message** or **Copy as email**.

No login. BriefReady stores nothing on its server; your last session is kept in your own browser. When AI is switched on, the request text is sent to the AI provider (Google Gemini by default). On Gemini's free tier, [Google may use submitted text to improve its products, and people may review it](https://ai.google.dev/gemini-api/terms), so leave out anything confidential.

---

## How it works: the evidence lock

The AI proposes; code decides.

```
paste ──► 1. Pre-scan (code rules) ──────────────┐
      └─► 2. AI extraction (optional) ──► 3. Quote check (code)
                                                 │
                       4. Meaning checks ◄───────┘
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
| Summary check | Code | A summary that shares nothing with its quote is rejected. If it only adds something, the client's own words are used instead. |
| Meaning checks | Code | A "Confirmed" point becomes Unclear if its wording is vague, hedged ("maybe", "not sure") or negated ("no need for a blog"), or if an amount is not clearly the budget. |
| Decision map | Code | 13 decisions in `src/lib/decisionMap.ts`. Any decision with no evidence is **Missing**. |
| Brief | Code | Filled from Confirmed points only. Everything else reads **To be confirmed**. The AI never writes the brief. |
| Questions | Code | One per open decision, ranked Blocker → Scope risk → Detail, top 7 selected. Vague wording becomes a multiple-choice question. |

### When something goes wrong

| Problem | What happens |
| --- | --- |
| No AI key | The code rules do the whole analysis, and the page says so |
| AI overloaded or failing | The server retries within a 25-second limit, then uses the code rules and says so |
| No internet, server error, or no answer in 30 seconds | The same rules run in the browser, and the page says so |
| Empty or too long request, too many requests | A clear message; the text stays in the box |
| Request not in English | A warning that BriefReady reads English only, before and after the analysis |
| Blocked or damaged browser storage | The app still works; it only forgets the session |

---

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env.local   # optional: add an AI key
npm run dev                  # http://localhost:3000
npm test                     # 112 automated tests
npm run build                # production build
```

### AI settings (optional)

BriefReady uses Google Gemini through its OpenAI-compatible endpoint. Other OpenAI-compatible chat APIs should also work, but only Gemini has been tested. Set these in `.env.local` locally, or in Vercel → Project → Settings → Environment Variables:

| Variable | Example |
| --- | --- |
| `AI_API_KEY` | your key (leave empty for rules-only mode) |
| `AI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta/openai` (Gemini, default) |
| `AI_MODEL` | `gemini-3.5-flash-lite` (default) |

Other examples are in `.env.example` (Groq, OpenAI, local Ollama).

### Deploy to Vercel

1. Push this folder to a GitHub repository. `.env.local` is ignored by Git, so the key stays on your computer.
2. On vercel.com, click **Add New → Project**, import the repository and click **Deploy**. It already works, in rules-only mode.
3. To switch on AI, add the three variables above under **Settings → Environment Variables** for Production.
4. Open **Deployments** and **Redeploy** the latest one. New variables only apply to new deployments.
5. Analyse a sample. The label above the results should say **AI + code checks**.

---

## Project structure

```
src/
  app/
    page.tsx                 the single-page app
    layout.tsx               title, description and link preview
    error.tsx                friendly page if something unexpected breaks
    api/analyze/route.ts     server route: validation, rate limit, AI call, fallback
  components/
    BriefReadyApp.tsx        state, flow, readiness bar, tabs
    SourcePane.tsx           original request with clickable highlights
    ReviewPanel.tsx          Confirmed / Unclear / Missing + "Removed by the checks"
    BriefEditor.tsx          editable brief and checklist, copy as Markdown
    QuestionsPanel.tsx       ranked questions, copy as chat or email
    ui.tsx, scroll.ts        labels, copy button, scrolling
  lib/
    decisionMap.ts           the 13 decisions and their risk tiers
    rules.ts                 pre-scan: vague words, hedges, clear facts
    context.ts               reads words in context: negations, questions, is this the budget?
    pageList.ts              finds lists of pages
    ai.ts                    AI prompt, retries and OpenAI-compatible client (server only)
    schema.ts                Zod schemas for AI output and requests
    verify.ts                quote, number and summary checks (the evidence lock)
    normalize.ts             text matching that ignores case, quotes and spacing
    pipeline.ts              merge, decisions, brief, checklist, readiness
    questions.ts             question templates and ranking
    format.ts                Markdown, chat and email output
    mask.ts                  hides emails, phone numbers and links in the browser
    language.ts              warns when a request is not in English
    requestAnalysis.ts       asks the server; 30-second limit and browser fallback
    session.ts               saves the session, and checks it before use
    samples.ts               sample requests
    types.ts                 shared types
tests/
  pipeline.test.ts           evidence lock, decisions, brief and questions
  requests.ts                35 invented client requests with expected answers
  requests.test.ts           runs the rules on all of them
  ai.test.ts                 AI retries, time limit, and dishonest AI answers
  reliability.test.ts        fallbacks, saved sessions, input limits, privacy mask
```

---

## How it was tested

- **112 automated tests** (`npm test`). They include 35 invented client requests, each with an expected reading, and AI answers that are wrong on purpose: an invented quote, an invented summary on a real quote, a dropped "not".
- **On requests the rules had not seen:** when they were first run on a second set of 8 new requests, they read 37 of 38 decisions as expected and wrongly confirmed none. An earlier set of 12 gave 58 of 64, with 2 wrongly confirmed. Those mistakes were then fixed and the requests joined the tests.
- **Real Chrome checks** at 375, 768 and 1400 px: layout, text contrast (at least 4.5 to 1), the whole journey by keyboard, and every failure in the table above.
- **Live Gemini runs** on the four samples, checking that every quote is really in the request.

**Limits.** A found quote proves the client wrote the words, not that they were read correctly, so every output is a draft. The test requests are invented and were written during the build, with the same AI assistant that wrote the rules, so this is not an independent accuracy score. Measuring that properly is a Round 3 improvement. BriefReady reads English website requests; the rules can miss unusual wording, and then the safe result is Unclear or Missing.

---

## Round 2 submission notes

### Completed features

1. Paste a request (up to 5,000 characters) or load one of 4 samples
2. Hybrid analysis: code rules plus Gemini extraction
3. Evidence lock: code finds every quote in the request; AI points that fail are rejected and listed under "Removed by the checks"
4. Number and summary checks: the AI cannot add numbers or facts that are not in the quote
5. Words read in context: vague, hedged and negated wording, questions, and amounts that are not the budget are not Confirmed
6. 13 decisions with Blocker, Scope risk and Detail tiers; Missing is found by code
7. Original request with clickable highlights, linked both ways to the review
8. Review grouped into Confirmed, Unclear and Missing, with counts, quotes and source tags
9. Editable brief built only from Confirmed points, with "To be confirmed" for the rest, "Edited by you" tags and undo
10. Editable deliverables checklist: tick, edit, remove and add items
11. Ranked client questions (top 7 selected), editable, with multiple-choice options
12. Copy the brief as Markdown and the questions as a chat message or an email; if the browser blocks copying, the text is shown to copy by hand
13. Ready-to-start bar: how many of the 7 blocking decisions are settled
14. Privacy mask: emails, phone numbers and links are hidden in the browser before analysis and restored on screen
15. Works without an AI key, and falls back to the rules if the AI, server or internet fails
16. Time limits, AI retries, input validation and a basic rate limit
17. Session saved in the browser only, with a warning before your edits are replaced
18. Phone, tablet and desktop layouts, full keyboard use, and labels that never rely on colour alone
19. 112 automated tests

### Technology

- **App:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, Zod 4
- **AI:** Google Gemini (`gemini-3.5-flash-lite`) through its OpenAI-compatible endpoint, with the code rules as fallback
- **Tests:** Vitest
- **Hosting:** Vercel

No database, no login, no third-party integrations beyond the AI provider.

### Changes from the Round 1 plan

| Plan | Now | Why |
| --- | --- | --- |
| 6 blocking decisions | 7: "Deliverable" added | A request that does not say what to build cannot start |
| Three named improvements: client reply loop, "Vague words become choices" and "Ready-to-start check" | The last two are delivered. The reply loop is the first Round 3 improvement, and two new ones join it | The two were small once the decision map existed; the reply loop needs change history to be done well |
| AI provider to be chosen after a test on 10 trap requests | Gemini (`gemini-3.5-flash-lite`), chosen after live trials on the four samples and a few tricky requests | It usually answered within seconds in our trials, with an occasional "overloaded" error that the retries and rules cover; `gemini-3.8-flash` was overloaded far more often. The provider can be changed without changing code |
| AI does extraction | Code rules also extract, and run alone when no AI is available | The core workflow must never break during judging |
| Test set of 30 requests, 20 of them real | 35 invented requests, including trap requests | No real client requests were collected, so accuracy on real ones is not measured yet |
| Survey results in Round 2 | No responses by the Round 1 deadline, so there are no numbers to report | Only numbers actually collected are reported |
| A close quote match is shown as "needs review" | A quote that is not found is rejected and listed under "Removed by the checks" | Stricter, and easier to understand |
| Every label can be changed | Every line of the brief can be edited and is tagged "Edited by you"; the original label stays | The label records what the client said, so it should not change with the builder's edit |
| "Modern" offers three example sites | It offers described styles, or the client can share sites they like | Example sites would be our own suggestion and can go out of date |
| Decision map and vague words in JSON files | TypeScript files (`decisionMap.ts`, `rules.ts`) | Mistakes are caught when the app is built |
| All code written by Anbumani M | Most code generated by Claude under my direction | Disclosed below |

### Three major improvements for Round 3

1. **Client reply loop with change history.** Paste the client's answer; BriefReady re-analyses it against the open questions, moves points from Missing or Unclear to Confirmed with the reply quoted as new evidence, keeps every earlier value, and shows a timeline of what changed and who said it.
2. **Measured accuracy with a custom-trained model.** A labelled test set of at least 50 requests (including trap requests), an evaluation page reporting invented-fact rate and missing-decision recall, and a small model trained for this task (using Adaption credits or open-source fine-tuning), compared against the general model.
3. **More project types with automatic detection.** Separate decision maps, vague-word lists and question sets for web apps, mobile apps, online stores and design or branding work, chosen automatically from the request and switchable by the user.

### Disclosure

This project was built during the CodePulse build window with significant help from an AI assistant (Claude, by Anthropic). Claude generated most of the code, tests and documentation under my direction. The app itself uses Google Gemini to suggest points. All sample and test requests are invented. Open-source libraries are used under their licences.
