import type { DecisionId, Tier } from "./decisionMap";

export type Label = "Confirmed" | "Unclear" | "Missing";
export type PointLabel = "Confirmed" | "Unclear";
export type PointSource = "rules" | "ai";

/** A point that passed the evidence lock: its quote was found in the request. */
export interface Point {
  id: string;
  decision: DecisionId;
  label: PointLabel;
  /** Exact text from the request (as it appears in the analysed text). */
  quote: string;
  /** Character positions of the quote in the analysed text, found by code. */
  start: number;
  end: number;
  /** Short restatement of what the client said. */
  value: string;
  note?: string;
  source: PointSource;
}

/** Something an AI suggested that the checks refused. Shown for transparency. */
export interface RejectedPoint {
  decision: string;
  label: string;
  quote: string;
  value: string;
  reason: string;
}

export interface DecisionStatus {
  id: DecisionId;
  title: string;
  tier: Tier;
  status: Label;
  points: Point[];
}

export type FieldOrigin = "client" | "tbc" | "user";

export interface BriefField {
  decision: DecisionId;
  title: string;
  value: string;
  origin: FieldOrigin;
  /** Quotes supporting a client value, or the vague words for an unclear one. */
  quotes: string[];
  status: Label;
}

export interface ChecklistItem {
  id: string;
  text: string;
  origin: "client" | "user";
  done: boolean;
  quote?: string;
}

export interface Question {
  id: string;
  decision: DecisionId;
  tier: Tier;
  text: string;
  options?: string[];
  quote?: string;
  included: boolean;
}

export type AnalysisMode = "ai+rules" | "rules";

export interface Analysis {
  text: string;
  mode: AnalysisMode;
  modeNote?: string;
  model?: string;
  points: Point[];
  rejected: RejectedPoint[];
  decisions: DecisionStatus[];
  brief: BriefField[];
  checklist: ChecklistItem[];
  questions: Question[];
  readiness: { settled: number; total: number; openBlockers: string[] };
  createdAt: string;
}

/** Raw candidate from the AI, before checks. */
export interface Candidate {
  decision: DecisionId;
  label: PointLabel;
  quote: string;
  value: string;
  note?: string;
}
