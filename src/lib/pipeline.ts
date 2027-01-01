// The analysis pipeline. Pure functions, used by the server route and as an
// in-browser fallback.
//
//   rules pre-scan  +  AI candidates (optional)
//        -> evidence lock (quote must exist, numbers must be in the quote)
//        -> vague and hedge checks
//        -> merge duplicates
//        -> decision map: Confirmed / Unclear / Missing
//        -> brief (from Confirmed only), checklist, questions, readiness

import { DECISIONS, type DecisionId } from "./decisionMap";
import { judgeAmount, maybeNegatedList, negated } from "./context";
import { applyHedges, extractByRules, vagueTermIn } from "./rules";
import { buildQuestions } from "./questions";
import { locateQuote, numbersSupported, summarySupport } from "./verify";
import type {
  Analysis,
  AnalysisMode,
  BriefField,
  Candidate,
  ChecklistItem,
  DecisionStatus,
  Point,
  RejectedPoint,
} from "./types";

let aiCounter = 0;

/** Turn AI candidates into verified points; refuse anything that fails a check. */
export function verifyCandidates(text: string, candidates: Candidate[]): { points: Point[]; rejected: RejectedPoint[] } {
  const points: Point[] = [];
  const rejected: RejectedPoint[] = [];
  const used: Array<[number, number]> = [];

  for (const c of candidates) {
    const loc = locateQuote(text, c.quote, used);
    if (!loc) {
      rejected.push({ ...c, reason: "Quote not found in the request" });
      continue;
    }
    const support = summarySupport(c.value, loc.text);
    if (c.label === "Confirmed" && support === "none") {
      rejected.push({ ...c, reason: "The summary does not match its quote" });
      continue;
    }
    used.push([loc.start, loc.end]);

    let value = c.value.trim();
    let note = c.note;
    if (!numbersSupported(value, loc.text)) {
      value = loc.text;
      note = "Summary replaced: it had a number that is not in the quote";
    } else if (c.label === "Confirmed" && support === "partial") {
      value = loc.text;
      note = "Client's own words used: the AI summary did not match them exactly";
    }

    let label = c.label;
    if (label === "Confirmed") {
      const vague = vagueTermIn(loc.text, c.decision);
      if (vague) {
        label = "Unclear";
        note = `Contains vague wording ("${vague}")`;
      } else if (negated(text, loc.start, loc.end) || maybeNegatedList(text, loc.start, loc.end)) {
        label = "Unclear";
        note = "The client may be saying this is not needed";
      } else if (c.decision === "budget" && judgeAmount(text, loc.start, loc.end) !== "Confirmed") {
        label = "Unclear";
        note = "An amount, but not clearly the budget";
      }
    }

    aiCounter += 1;
    points.push({
      id: `a${aiCounter}`,
      decision: c.decision,
      label,
      quote: loc.text,
      start: loc.start,
      end: loc.end,
      value,
      note,
      source: "ai",
    });
  }
  return { points: applyHedges(text, points), rejected };
}

function overlaps(a: Point, b: Point): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Merge rules and AI points. Within one decision, overlapping points collapse
 * into one: Unclear wins over Confirmed (the safer reading), otherwise the AI
 * point is kept for its richer summary. A vague point nested inside a vague
 * point of another decision ("modern" inside "modern technology") is dropped.
 */
export function mergePoints(input: Point[]): Point[] {
  // If one AI quote covers a list that the rules already split into two or
  // more pages or features, keep the separate items instead of the list.
  const points = input.filter((p) => {
    if (p.source !== "ai" || p.label !== "Confirmed" || (p.decision !== "pages" && p.decision !== "features")) return true;
    const inside = input.filter(
      (r) => r.source === "rules" && r.label === "Confirmed" && r.decision === p.decision && r.start >= p.start && r.end <= p.end,
    );
    return inside.length < 2;
  });

  const kept: Point[] = [];
  const ordered = [...points].sort((a, b) => (a.source === b.source ? 0 : a.source === "ai" ? -1 : 1));

  for (const p of ordered) {
    let skip = false;
    for (let i = 0; i < kept.length; i++) {
      const k = kept[i];
      if (k.decision === p.decision && overlaps(k, p)) {
        // Different features or pages in one AI quote are separate items.
        if (
          k.source === "ai" &&
          p.source === "ai" &&
          k.label === "Confirmed" &&
          p.label === "Confirmed" &&
          k.value.toLowerCase() !== p.value.toLowerCase() &&
          (p.decision === "features" || p.decision === "pages")
        ) {
          continue;
        }
        if (p.label === "Unclear" && k.label === "Confirmed") {
          kept[i] = { ...p, value: k.source === "ai" ? k.value : p.value };
        }
        skip = true;
        break;
      }
    }
    if (!skip) kept.push(p);
  }

  const result = kept.filter((p) => {
    if (p.label !== "Unclear") return true;
    return !kept.some(
      (o) => o !== p && o.label === "Unclear" && o.decision !== p.decision && o.start <= p.start && o.end >= p.end && o.end - o.start > p.end - p.start,
    );
  });

  return result.sort((a, b) => a.start - b.start);
}

export function buildDecisions(points: Point[]): DecisionStatus[] {
  return DECISIONS.map((d) => {
    const ps = points.filter((p) => p.decision === d.id);
    const status = ps.some((p) => p.label === "Confirmed") ? "Confirmed" : ps.length ? "Unclear" : "Missing";
    return { id: d.id, title: d.title, tier: d.tier, status, points: ps };
  });
}

function uniq(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((v) => {
    const k = v.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** "law firm" -> "Law firm", but leave "iOS" alone. */
function startWithCapital(s: string): string {
  return /^[a-z](?![A-Z])/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** The brief is built by code from Confirmed points only. */
export function buildBrief(decisions: DecisionStatus[]): BriefField[] {
  return decisions.map((d) => {
    const confirmed = d.points.filter((p) => p.label === "Confirmed");
    if (confirmed.length) {
      const values = uniq(confirmed.map((p) => p.value.replace(/^(Page|Budget|Platform|Maintenance|Feature|Client's business):\s*/i, "")).map(startWithCapital));
      return {
        decision: d.id,
        title: d.title,
        value: values.join(d.id === "pages" || d.id === "features" ? ", " : "; "),
        origin: "client",
        quotes: uniq(confirmed.map((p) => p.quote)),
        status: "Confirmed",
      };
    }
    return {
      decision: d.id,
      title: d.title,
      value: "To be confirmed",
      origin: "tbc",
      quotes: uniq(d.points.map((p) => p.quote)),
      status: d.status,
    };
  });
}

const CHECKLIST_DECISIONS: DecisionId[] = ["project_type", "pages", "features", "acceptance"];

export function buildChecklist(decisions: DecisionStatus[]): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  for (const id of CHECKLIST_DECISIONS) {
    const d = decisions.find((x) => x.id === id);
    if (!d) continue;
    const seen = new Set<string>();
    for (const p of d.points) {
      if (p.label !== "Confirmed") continue;
      const prefix = id === "project_type" ? "Deliver: " : id === "features" ? "Feature: " : id === "acceptance" ? "Check: " : "";
      const text = `${prefix}${p.value}`;
      if (seen.has(text.toLowerCase())) continue;
      seen.add(text.toLowerCase());
      items.push({ id: `c-${p.id}`, text, origin: "client", done: false, quote: p.quote });
    }
  }
  return items;
}

export interface AssembleInput {
  text: string;
  aiCandidates?: Candidate[] | null;
  aiRejected?: RejectedPoint[];
  mode: AnalysisMode;
  modeNote?: string;
  model?: string;
}

export function assemble(input: AssembleInput): Analysis {
  const { text } = input;
  const rulePoints = extractByRules(text);
  const ai = input.aiCandidates ? verifyCandidates(text, input.aiCandidates) : { points: [], rejected: [] };
  const points = mergePoints([...rulePoints, ...ai.points]);
  const decisions = buildDecisions(points);
  const blockers = decisions.filter((d) => d.tier === "blocker");

  return {
    text,
    mode: input.mode,
    modeNote: input.modeNote,
    model: input.model,
    points,
    rejected: [...(input.aiRejected ?? []), ...ai.rejected],
    decisions,
    brief: buildBrief(decisions),
    checklist: buildChecklist(decisions),
    questions: buildQuestions(decisions),
    readiness: {
      settled: blockers.filter((d) => d.status === "Confirmed").length,
      total: blockers.length,
      openBlockers: blockers.filter((d) => d.status !== "Confirmed").map((d) => d.title),
    },
    createdAt: new Date().toISOString(),
  };
}

/** Rules-only analysis: works with no AI key and no network. */
export function analyzeWithRules(text: string, modeNote?: string): Analysis {
  return assemble({ text, mode: "rules", modeNote });
}
