# BriefReady: notes for Claude Code

Next.js 15 + TypeScript app for the CodePulse hackathon (solo: Anbumani M).

## Commands
- `npm run dev` – local server on http://localhost:3000
- `npm test` – Vitest unit tests (keep them passing)
- `npm run build` – production build (must pass before deploying)

## The one rule that must never break
Nothing reaches the brief unless it is Confirmed, and nothing is Confirmed unless code found its quote in the request.
- Quote checks: `src/lib/verify.ts`
- Merge, decisions, brief: `src/lib/pipeline.ts`
- The AI only proposes candidates (`src/lib/ai.ts`); never let AI text bypass `verifyCandidates`.

## Where things live
- Decisions and risk tiers: `src/lib/decisionMap.ts`
- Rules pre-scan (vague words, hedges, clear facts): `src/lib/rules.ts`
- Reading words in context (negations, questions, is this amount the budget?): `src/lib/context.ts`
- Page lists: `src/lib/pageList.ts`
- Realistic invented requests with expected answers: `tests/requests.ts`
- Question templates and ranking: `src/lib/questions.ts`
- Asking the server, the 30-second limit and browser fallback: `src/lib/requestAnalysis.ts`
- Saved session (checked before use): `src/lib/session.ts`
- UI: `src/components/*`
- Title, icons and link preview: `src/app/layout.tsx` and the image files beside it

## Round 3 improvements (named in Round 2)
1. Client reply loop with change history
2. Measured accuracy: labelled test set, evaluation page, custom-trained model
3. More project types with automatic detection
