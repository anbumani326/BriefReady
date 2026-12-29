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
- Question templates and ranking: `src/lib/questions.ts`
- UI: `src/components/*`

## Round 3 improvements (named in Round 2)
1. Client reply loop with change history
2. Measured accuracy: labelled test set, evaluation page, custom-trained model
3. More project types with automatic detection
