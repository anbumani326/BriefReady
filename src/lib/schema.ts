import { z } from "zod";
import { DECISION_IDS } from "./decisionMap";

/** One candidate point as the AI must return it. Checked item by item. */
export const CandidateSchema = z.object({
  decision: z.enum(DECISION_IDS),
  label: z.enum(["Confirmed", "Unclear"]),
  quote: z.string().min(1).max(400),
  value: z.string().min(1).max(200),
  note: z.string().max(240).nullish(),
});

export const AiResponseSchema = z.object({
  points: z.array(z.unknown()).max(60),
});

export const AnalyzeRequestSchema = z.object({
  text: z.string().min(1, "Paste a project request first.").max(5000, "Please keep the request under 5,000 characters."),
});
