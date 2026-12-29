// Client questions: one per decision that is not Confirmed.
// Ranked Blocker -> Scope risk -> Detail, then by decision-map order.
// Vague wording becomes a multiple-choice question where choices make sense.

import { DECISIONS, TIER_ORDER, decisionIndex, type DecisionId } from "./decisionMap";
import type { DecisionStatus, Question } from "./types";

export const MAX_QUESTIONS = 7;

interface Template {
  missing: string;
  unclear: (quote: string) => string;
  options?: string[];
}

const TEMPLATES: Record<DecisionId, Template> = {
  project_type: {
    missing: "What exactly do you need built: a website, a web app, an online store or a mobile app?",
    unclear: (q) => `You mentioned ${q}. What exactly should we build?`,
    options: ["Website", "Web app", "Online store", "Mobile app"],
  },
  purpose: {
    missing: "What is the main goal of this project, and who will use it?",
    unclear: (q) => `You mentioned ${q}. What is the main goal, and who are the users?`,
  },
  pages: {
    missing: "Which pages do you need? For example: Home, About, Services, Contact.",
    unclear: (q) => `You mentioned ${q}. How many pages exactly, and what are they called?`,
  },
  features: {
    missing: "What should visitors be able to do? For example: contact you, book, buy or sign up.",
    unclear: (q) => `You mentioned ${q}. Which specific features do you need?`,
    options: ["Contact form", "Online booking", "Online payments", "User login", "Blog"],
  },
  content: {
    missing: "Who will provide the text, images and logo?",
    unclear: (q) => `You mentioned ${q}. Who will provide the text, images and logo, and by when?`,
    options: ["We provide everything", "You create everything", "A mix (we will list what we provide)"],
  },
  deadline: {
    missing: "By what date must it be live, and is that date fixed?",
    unclear: (q) => `You said ${q}. By what exact date must it be live, and is that date fixed?`,
    options: ["Within 2 weeks", "Within a month", "A specific date: ____", "The date is flexible"],
  },
  acceptance: {
    missing: "What must work before you sign off on it? For example: works on mobile, the form sends emails, payments are tested.",
    unclear: (q) => `You mentioned ${q}. How will we both check that this is met before sign-off?`,
  },
  platform: {
    missing: "Do you need a specific platform (such as WordPress or Shopify), or must we use any existing hosting or systems?",
    unclear: (q) => `You mentioned ${q}. Do you have a specific platform or technology in mind?`,
  },
  budget: {
    missing: "What budget range do you have in mind for this project?",
    unclear: (q) => `You mentioned ${q}. What budget range should we plan for?`,
  },
  revisions: {
    missing: "How many rounds of changes should the price include?",
    unclear: (q) => `You mentioned ${q}. How many rounds of changes should the price include?`,
    options: ["1 round", "2 rounds", "3 rounds"],
  },
  style: {
    missing: "Do you have brand colours, a logo, or any websites whose look you like?",
    unclear: (q) => `You described the look as ${q}. Which of these is closest to what you want?`,
    options: [
      "Minimal, with lots of white space",
      "Bold and colourful",
      "Corporate and formal",
      "I'll share 2 or 3 sites I like",
    ],
  },
  domain_hosting: {
    missing: "Do you already have a domain name and hosting, or should we set them up?",
    unclear: (q) => `You mentioned ${q}. Do you already have a domain and hosting?`,
    options: ["We have both", "We have a domain only", "Please set up both"],
  },
  maintenance: {
    missing: "Will you need updates or support after launch?",
    unclear: (q) => `You mentioned ${q}. What support do you need after launch, and for how long?`,
  },
};

/** Choices only make sense for some decisions when the wording was vague. */
const OPTIONS_WHEN_UNCLEAR = new Set<DecisionId>(["style", "deadline", "features", "content", "revisions", "project_type"]);
const OPTIONS_WHEN_MISSING = new Set<DecisionId>(["project_type", "content", "deadline", "domain_hosting", "revisions"]);

function uniqueQuotes(quotes: string[]): string[] {
  const seen = new Set<string>();
  return quotes.filter((q) => {
    const k = q.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** ["clean", "modern", "nice"] -> "clean", "modern" and "nice" (with quote marks) */
function quoteList(quotes: string[]): string {
  const q = quotes.slice(0, 3).map((x) => `"${x}"`);
  if (q.length <= 1) return q.join("");
  return `${q.slice(0, -1).join(", ")} and ${q[q.length - 1]}`;
}

export function buildQuestions(decisions: DecisionStatus[]): Question[] {
  const open = decisions.filter((d) => d.status !== "Confirmed");
  open.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || decisionIndex(a.id) - decisionIndex(b.id));

  return open.map((d, i) => {
    const t = TEMPLATES[d.id];
    const unclearQuotes = uniqueQuotes(d.points.filter((p) => p.label === "Unclear").map((p) => p.quote.trim()));
    const isUnclear = d.status === "Unclear" && unclearQuotes.length > 0;
    const text = isUnclear ? t.unclear(quoteList(unclearQuotes)) : t.missing;
    const withOptions = isUnclear ? OPTIONS_WHEN_UNCLEAR.has(d.id) : OPTIONS_WHEN_MISSING.has(d.id);
    return {
      id: `q-${d.id}`,
      decision: d.id,
      tier: d.tier,
      text,
      options: withOptions ? t.options : undefined,
      quote: isUnclear ? unclearQuotes.join(", ") : undefined,
      included: i < MAX_QUESTIONS,
    };
  });
}

export const ALL_DECISION_COUNT = DECISIONS.length;
