// Keeps the last session in this browser only. Storage can be blocked (private
// browsing), full, or hold damaged data. None of that may break the app.

import { DECISION_IDS } from "./decisionMap";
import type { MaskMap } from "./mask";
import type { Analysis, BriefField, ChecklistItem, Question } from "./types";

export const STORAGE_KEY = "briefready:v1";

export interface Saved {
  input: string;
  hideContacts: boolean;
  analysis: Analysis | null;
  maskMap: MaskMap;
  fields: BriefField[];
  checklist: ChecklistItem[];
  questions: Question[];
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const LABELS = ["Confirmed", "Unclear", "Missing"];
const TIERS = ["blocker", "scope", "detail"];

const hasStrings = (v: unknown, keys: string[]): v is Rec => isRec(v) && keys.every((k) => typeof v[k] === "string");
const listOf = (v: unknown, check: (item: unknown) => boolean): boolean => Array.isArray(v) && v.every(check);
const isDecision = (v: unknown) => (DECISION_IDS as string[]).includes(v as string);
const isString = (v: unknown) => typeof v === "string";

const isPoint = (p: unknown) =>
  hasStrings(p, ["id", "quote", "value"]) &&
  isDecision(p.decision) &&
  (p.label === "Confirmed" || p.label === "Unclear") &&
  (p.source === "rules" || p.source === "ai") &&
  typeof p.start === "number" &&
  typeof p.end === "number";
const isField = (f: unknown) =>
  hasStrings(f, ["title", "value"]) &&
  isDecision(f.decision) &&
  LABELS.includes(f.status as string) &&
  ["client", "tbc", "user"].includes(f.origin as string) &&
  listOf(f.quotes, isString);
const isChecklistItem = (c: unknown) => hasStrings(c, ["id", "text"]) && ["client", "user"].includes(c.origin as string) && typeof c.done === "boolean";
const isQuestion = (q: unknown) =>
  hasStrings(q, ["id", "text"]) &&
  isDecision(q.decision) &&
  TIERS.includes(q.tier as string) &&
  typeof q.included === "boolean" &&
  (q.options === undefined || listOf(q.options, isString));

/** True if this has everything the screen needs to draw a result. */
export function isAnalysis(v: unknown): v is Analysis {
  if (!hasStrings(v, ["text", "mode"])) return false;
  const r = v.readiness;
  return (
    listOf(v.points, isPoint) &&
    listOf(v.rejected, (x) => hasStrings(x, ["quote", "value", "reason"])) &&
    listOf(
      v.decisions,
      (d) => hasStrings(d, ["title"]) && isDecision(d.id) && TIERS.includes(d.tier as string) && LABELS.includes(d.status as string) && listOf(d.points, isPoint),
    ) &&
    listOf(v.brief, isField) &&
    listOf(v.checklist, isChecklistItem) &&
    listOf(v.questions, isQuestion) &&
    isRec(r) &&
    typeof r.settled === "number" &&
    typeof r.total === "number" &&
    listOf(r.openBlockers, isString)
  );
}

export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  let s: unknown;
  try {
    s = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRec(s)) return null;
  const analysis = isAnalysis(s.analysis) ? s.analysis : null;
  const brief = analysis?.brief ?? [];
  return {
    input: typeof s.input === "string" ? s.input : "",
    hideContacts: typeof s.hideContacts === "boolean" ? s.hideContacts : true,
    analysis,
    maskMap: isRec(s.maskMap) && Object.values(s.maskMap).every(isString) ? (s.maskMap as MaskMap) : {},
    fields: listOf(s.fields, isField) && (s.fields as unknown[]).length === brief.length ? (s.fields as BriefField[]) : brief,
    checklist: listOf(s.checklist, isChecklistItem) ? (s.checklist as ChecklistItem[]) : (analysis?.checklist ?? []),
    questions: listOf(s.questions, isQuestion) ? (s.questions as Question[]) : (analysis?.questions ?? []),
  };
}

export function loadSession(): Saved | null {
  try {
    return parseSaved(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null; // storage is blocked: start fresh
  }
}

/** Returns false if the browser would not save. */
export function saveSession(s: Saved): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}
