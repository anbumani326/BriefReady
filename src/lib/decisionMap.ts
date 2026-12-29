// The decision map: every decision a website or web-app project needs settled.
// "Missing" is computed against this list, so gaps are found by code, not guessed by an AI.
// Edit this file to add decisions or to support other project types.

export type Tier = "blocker" | "scope" | "detail";

export const DECISIONS = [
  {
    id: "project_type",
    title: "Deliverable",
    tier: "blocker",
    description: "What is being built: website, web app, landing page, online store or mobile app",
  },
  {
    id: "purpose",
    title: "Purpose and audience",
    tier: "blocker",
    description: "The client's business or goal, and who will use the product",
  },
  {
    id: "pages",
    title: "Pages",
    tier: "blocker",
    description: "Which pages or screens are needed, or how many",
  },
  {
    id: "features",
    title: "Features",
    tier: "blocker",
    description: "What users must be able to do: contact form, booking, payments, login and so on",
  },
  {
    id: "content",
    title: "Text, images and logo",
    tier: "blocker",
    description: "Who provides the written content, photos and logo",
  },
  {
    id: "deadline",
    title: "Deadline",
    tier: "blocker",
    description: "When it must be live, and whether that date is fixed",
  },
  {
    id: "acceptance",
    title: "Acceptance criteria",
    tier: "blocker",
    description: "What must work before sign-off, such as mobile support, speed or tested payments",
  },
  {
    id: "platform",
    title: "Platform and technical limits",
    tier: "scope",
    description: "Required platform, technology or existing systems, such as WordPress or current hosting",
  },
  {
    id: "budget",
    title: "Budget",
    tier: "scope",
    description: "The amount or range the client can spend",
  },
  {
    id: "revisions",
    title: "Revisions included",
    tier: "scope",
    description: "How many rounds of changes the price includes",
  },
  {
    id: "style",
    title: "Visual style",
    tier: "scope",
    description: "Look and feel, brand colours, designs or reference sites",
  },
  {
    id: "domain_hosting",
    title: "Domain and hosting",
    tier: "detail",
    description: "Whether a domain name and hosting exist or must be set up",
  },
  {
    id: "maintenance",
    title: "Maintenance after launch",
    tier: "detail",
    description: "Updates or support needed after the project goes live",
  },
] as const satisfies ReadonlyArray<{ id: string; title: string; tier: Tier; description: string }>;

export type DecisionId = (typeof DECISIONS)[number]["id"];

export const DECISION_IDS = DECISIONS.map((d) => d.id) as [DecisionId, ...DecisionId[]];

export const TIER_ORDER: Record<Tier, number> = { blocker: 0, scope: 1, detail: 2 };

export const TIER_LABEL: Record<Tier, string> = {
  blocker: "Blocker",
  scope: "Scope risk",
  detail: "Detail",
};

export function decisionById(id: DecisionId) {
  const d = DECISIONS.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown decision ${id}`);
  return d;
}

export function decisionIndex(id: DecisionId): number {
  return DECISIONS.findIndex((d) => d.id === id);
}
