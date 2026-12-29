// Rules extractor: a deterministic pre-scan that needs no AI.
// It finds clear statements (dates, amounts, named pages and features) and
// vague wording ("modern", "ASAP", "a few pages"). Every match is an exact
// slice of the request, so it always passes the evidence lock.
// It also runs alone when no AI key is set, so the core workflow never breaks.

import type { DecisionId } from "./decisionMap";
import type { Point, PointLabel } from "./types";

export interface Sentence {
  start: number;
  end: number;
  text: string;
}

export function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  const re = /[^.!?\n]+[.!?]*/g;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    out.push({ start, end: start + m[0].length, text: m[0] });
  }
  return out;
}

function sentenceAt(sentences: Sentence[], pos: number): Sentence | undefined {
  return sentences.find((s) => pos >= s.start && pos < s.end);
}

export const HEDGE =
  /\b(maybe|might|not sure|probably|perhaps|possibly|we'?ll see|we will see|tbd|not decided|undecided|thinking of|thinking about|if possible|ideally|hopefully)\b/i;

const NEGATION = /\b(no|not|don'?t|do not|doesn'?t|without|never|won'?t|no need for|skip)\b[^.,;!?]{0,20}$/i;

/** True if the words just before `start` say this is NOT wanted ("no blog"). */
export function negated(text: string, start: number): boolean {
  const before = text.slice(Math.max(0, start - 30), start);
  return NEGATION.test(before);
}

function cap(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// ---------- Vague wording ----------

export interface VagueRule {
  re: RegExp;
  decision: DecisionId;
  note: string;
}

export const VAGUE_RULES: VagueRule[] = [
  {
    re: /\b(modern|simple|sleek|clean|nice|beautiful|attractive|professional|premium|minimal(?:ist)?|elegant|stylish|trendy|fancy|eye[- ]catching|good[- ]looking|cool|unique|creative|catchy|aesthetic)\b/gi,
    decision: "style",
    note: "Describes a look without saying what it means",
  },
  {
    re: /\b(asap|as soon as possible|quickly|quick|soon|urgent(?:ly)?|right away|immediately|fast(?![- ]?load)|in no time|shortly)\b/gi,
    decision: "deadline",
    note: "No date given",
  },
  {
    re: /\b(next week|next month|this month|end of (?:the|this) month|in a few (?:days|weeks)|few weeks|couple of weeks)\b/gi,
    decision: "deadline",
    note: "Relative timing: confirm an exact date",
  },
  {
    re: /\b(cheap|affordable|low[- ]budget|low[- ]cost|reasonabl[ey](?: price[d]?)?|not (?:too )?expensive|budget[- ]friendly|minimal cost)\b/gi,
    decision: "budget",
    note: "No amount given",
  },
  {
    re: /\b(?:a few|few|some|a couple of|several|usual|basic|standard|main|necessary|required|normal|all the|multiple)\s+(?:pages?|screens?|sections?)\b/gi,
    decision: "pages",
    note: "Pages not named or counted",
  },
  {
    re: /\b(?:standard|usual|basic|common|all the|necessary|normal|typical|essential|some|important|all|cool|latest)\s+features?\b/gi,
    decision: "features",
    note: "Features not named",
  },
  {
    re: /\blike\s+(?:amazon|flipkart|airbnb|uber|facebook|instagram|zomato|swiggy|netflix|youtube|twitter|linkedin|myntra|olx)\b/gi,
    decision: "features",
    note: "Compares to a large product: which parts are needed?",
  },
  {
    re: /(?:\betc\b\.?|\band so on\b|\band more\b|\byou know what i mean\b|\beverything needed\b|\bwhatever is needed\b)/gi,
    decision: "features",
    note: "Open-ended list",
  },
  {
    re: /\b(?:figure out (?:the )?(?:content|text|images|photos)(?: later)?|(?:content|text|images|photos)\b[^.!?\n]{0,25}?\b(?:figure (?:it |that )?out|sort (?:it )?out|decide)(?: later)?|(?:content|text|images|photos) later|we(?:'ll| will) see about (?:the )?(?:content|text|images|photos))\b/gi,
    decision: "content",
    note: "Content ownership not settled",
  },
  {
    re: /\b(?:latest|modern|best|newest|advanced)\s+(?:technology|technologies|tech|stack|tools)\b/gi,
    decision: "platform",
    note: "Technology not named",
  },
  {
    re: /\b(high[- ]quality|perfect(?:ly)?|top[- ]notch|world[- ]class|best[- ]in[- ]class|works? (?:well|smoothly)|fast[- ]?loading|good performance|seo[- ]friendly|user[- ]friendly|easy to use)\b/gi,
    decision: "acceptance",
    note: "Quality goal without a measurable test",
  },
  {
    re: /\bunlimited\s+(?:revisions|changes|edits)\b/gi,
    decision: "revisions",
    note: "Open-ended revisions",
  },
];

// ---------- Clear statements ----------

type ValueFn = (m: RegExpMatchArray) => string | null;

interface ConfirmRule {
  decision: DecisionId;
  re: RegExp;
  value: ValueFn;
  note?: string;
  /** Only match inside sentences that pass this test. */
  sentenceTest?: RegExp;
  /** Skip if the words just before the match negate it ("no blog"). */
  checkNegation?: boolean;
}

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
const NUMWORD = "(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|a)";

function projectTypeValue(raw: string): string {
  const s = raw.toLowerCase();
  if (/landing/.test(s)) return "Landing page";
  if (/online|commerce/.test(s)) return "Online store";
  if (/web app/.test(s)) return "Web app";
  if (/mobile|android|ios/.test(s)) return "Mobile app";
  if (/portfolio/.test(s)) return "Portfolio website";
  return "Website";
}

const PAGE_NAMES: Record<string, string> = {
  home: "Home",
  homepage: "Home",
  about: "About",
  "about us": "About",
  contact: "Contact",
  "contact us": "Contact",
  services: "Services",
  pricing: "Pricing",
  menu: "Menu",
  blog: "Blog",
  faq: "FAQ",
  gallery: "Gallery",
  shop: "Shop",
  portfolio: "Portfolio",
  testimonials: "Testimonials",
  careers: "Careers",
  team: "Team",
  product: "Products",
  products: "Products",
  booking: "Booking",
  events: "Events",
  login: "Login",
};

const FEATURES: Array<[RegExp, string]> = [
  [/\b(?:contact|enquiry|inquiry|feedback|lead) forms?\b/gi, "Contact form"],
  [/\b(?:online |appointment |table )?bookings?(?: system)?\b|\bbook (?:an? )?(?:appointments?|tables?|slots?|sessions?)\b/gi, "Online booking"],
  [/\b(?:place |take |accept )?(?:\w+ )?orders? online\b|\bonline (?:orders?|ordering)\b/gi, "Online ordering"],
  [/\b(?:online payments?|payment gateway|pay (?:online|with upi|by upi|by card|with card)|upi|razorpay|stripe|paypal|accept payments?)\b/gi, "Online payments"],
  [/\b(?:log ?in|sign[- ]?up|user accounts?|registration)\b/gi, "User accounts and login"],
  [/\b(?:shopping cart|cart|checkout)\b/gi, "Cart and checkout"],
  [/\bsearch(?: bar| function| feature)?\b/gi, "Search"],
  [/\b(?:live chat|chatbot|whatsapp (?:button|chat|link|integration))\b/gi, "Chat or WhatsApp button"],
  [/\bnewsletter\b/gi, "Newsletter sign-up"],
  [/\b(?:photo |image )?gallery\b/gi, "Gallery"],
  [/\b(?:google maps?|location map|embedded map|map (?:of|showing|with))\b/gi, "Map"],
  [/\badmin (?:panel|dashboard|area)\b|\bcms\b|\bcontent management\b|\b(?:update|edit|change) (?:the )?(?:content|menu|prices|products) (?:ourselves|myself|themselves|on our own)\b/gi, "Admin panel to edit content"],
  [/\bblog\b/gi, "Blog"],
  [/\b(?:multilingual|multiple languages|two languages|(?:hindi|tamil|marathi|telugu|kannada|bengali|malayalam|gujarati) and english|english and (?:hindi|tamil|marathi|telugu|kannada|bengali|malayalam|gujarati))\b/gi, "Multiple languages"],
  [/\bwait ?list\b/gi, "Waitlist sign-up"],
  [/\b(?:customer )?reviews\b|\btestimonials\b/gi, "Reviews or testimonials"],
  [/\bsubscriptions?\b/gi, "Subscriptions"],
  [/\bsocial media (?:links|icons|feed)\b|\binstagram feed\b/gi, "Social media links"],
];

const CONFIRM_RULES: ConfirmRule[] = [
  // Deliverable
  {
    decision: "project_type",
    re: /\b(websites?|web ?sites?|web app(?:lication)?s?|landing page|online (?:store|shop)|e-?commerce (?:site|store|website|platform)|mobile app|android app|ios app|portfolio (?:site|website))\b/gi,
    value: (m) => projectTypeValue(m[0]),
  },
  // Purpose
  {
    decision: "purpose",
    re: /\b(?:i|we)\s+(?:run|own|have|manage|started)\s+(?:a|an|our|my)\s+([a-z][a-z' -]{2,40}?)(?=[.,;!?]|\s+(?:in|called|named|and|that|with|where|which|for)\b|$)/gi,
    value: (m) => `Client runs ${/^[aeiou]/i.test(m[1]) ? "an" : "a"} ${m[1].trim()}`,
  },
  {
    decision: "purpose",
    re: /\b(?:i'm|i am|we're|we are)\s+(?:a|an)\s+([a-z][a-z' -]{2,40}?)(?=[.,;!?]|\s+(?:in|called|named|and|that|with|where|which|who|for)\b|$)/gi,
    value: (m) => `Client is ${/^[aeiou]/i.test(m[1]) ? "an" : "a"} ${m[1].trim()}`,
  },
  {
    decision: "purpose",
    re: /\b(?:so that|so|to help|to let|to allow|where)\s+(?:our |my )?(customers|people|users|visitors|clients|students|patients|members|buyers)\s+(?:can|could|to)\s+([^.,;!?]{3,60})/gi,
    value: (m) => `Lets ${m[1]} ${m[2].trim()}`,
  },
  // Pages: counted
  {
    decision: "pages",
    re: new RegExp(`\\b(${NUMWORD}|single)[- ](?:pages?|screens?)\\b(?! of)`, "gi"),
    value: (m) => {
      const n = m[1].toLowerCase();
      if (n === "a") return null;
      const num = n === "single" || n === "one" ? "1" : n;
      return `${num} page${num === "1" ? "" : "s"}`;
    },
  },
  // Deadline: dated
  {
    decision: "deadline",
    re: new RegExp(
      `\\b(?:by|before|on|until|till|due|deadline(?: is)?:?|launch(?:ing)? on|live (?:by|on|before))\\s+(?:the\\s+)?(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?)\\b`,
      "gi",
    ),
    value: (m) => `${cap(m[0])}`,
  },
  // Deadline: duration
  {
    decision: "deadline",
    re: new RegExp(`\\b(?:within|in|under|less than)\\s+(${NUMWORD})\\s+(days?|weeks?|months?)\\b`, "gi"),
    value: (m) => `${cap(m[0])}`,
    note: "Counted from the start date: confirm when work starts",
  },
  // Budget
  {
    decision: "budget",
    re: /(?:₹|\brs\.?|\binr|\$|\busd|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|l)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakhs?)?\s?(?:rupees|inr|usd|dollars)\b/gi,
    value: (m) => `Budget: ${m[0].trim()}`,
  },
  // Content: client provides
  {
    decision: "content",
    re: /\b(?:we|i)(?:'ll| will| can| shall)? (?:provide|send|share|give|supply|have)(?: you)?((?: (?:all|the|our|my))?(?: [a-z]+){0,3} (?:content|text|copy|photos|images|pictures|logo|menu text|product details|descriptions))\b/gi,
    value: (m) => `Client provides${m[1].replace(/\s+/g, " ")}`,
  },
  // Content: builder creates
  {
    decision: "content",
    re: /\b(?:you|you'll|you will|you can|please) (?:write|create|prepare|design|make|handle)((?: the| all| our)?(?: [a-z]+){0,2} (?:content|text|copy|images|photos|logo))\b/gi,
    value: (m) => `Builder creates${m[1].replace(/\s+/g, " ")}`,
  },
  // Platform
  {
    decision: "platform",
    re: /\b(wordpress|shopify|wix|webflow|squarespace|react(?:\.js)?|next\.?js|vue(?:\.js)?|angular|laravel|django|flutter|firebase|php|node(?:\.js)?|existing hosting|our (?:current |existing )?(?:server|hosting))\b/gi,
    value: (m) => `Platform: ${m[0]}`,
    checkNegation: true,
  },
  // Style: design files and brand
  {
    decision: "style",
    re: /\b(?:figma|adobe xd|brand (?:colou?rs?|guidelines?|kit)|logo colou?rs?|(?:colou?rs?|theme) (?:should be|like|in|are)\s+[a-z]+(?: and [a-z]+)?)\b/gi,
    value: (m) => cap(m[0]),
  },
  // Style: reference sites
  {
    decision: "style",
    re: /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|in|io|co|org|net|app|dev)(?:\.in)?(?:\/[^\s,)]*)?/gi,
    value: (m) => `Reference site: ${m[0]}`,
    sentenceTest: /\b(like|similar|inspired|reference|such as|style of|look of)\b/i,
  },
  // Acceptance
  {
    decision: "acceptance",
    re: /\b(?:responsive|mobile[- ]friendly|works? (?:well )?on (?:mobile|phones?|all devices|tablets?)|mobile (?:version|support))\b/gi,
    value: () => "Works on mobile",
  },
  {
    decision: "acceptance",
    re: /\bloads? (?:in|within|under) \d+(?:\.\d+)? ?(?:s|sec|secs|seconds)\b/gi,
    value: (m) => cap(m[0]),
  },
  {
    decision: "acceptance",
    re: /\b(?:must|should|needs? to) (?:pass|support|work (?:in|on|with)|be tested|send (?:an? )?(?:email|sms|notification)s?)[^.,;!?]{0,40}/gi,
    value: (m) => cap(m[0]),
  },
  // Domain and hosting
  {
    decision: "domain_hosting",
    re: /\b(?:we|i) (?:already )?(?:have|own|bought)(?: a| the| our| my)? (?:domain(?: name)?|hosting|server)\b|\b(?:need|want|buy|set up)(?: a| the)? (?:domain(?: name)?|hosting)\b/gi,
    value: (m) => cap(m[0]),
  },
  // Maintenance
  {
    decision: "maintenance",
    re: /\b(?:maintenance|maintain(?: it| the site)?|ongoing support|monthly (?:updates|support)|support after (?:launch|delivery)|after-launch support|annual maintenance|amc)\b/gi,
    value: (m) => `Maintenance: ${m[0]}`,
  },
  // Revisions
  {
    decision: "revisions",
    re: /\b(\d|one|two|three|four|five)\s+(?:rounds? of\s+)?(?:revisions?|changes|edits|iterations)\b/gi,
    value: (m) => cap(m[0]),
  },
];

let counter = 0;
function rid(): string {
  counter += 1;
  return `r${counter}`;
}

function makePoint(
  text: string,
  decision: DecisionId,
  label: PointLabel,
  start: number,
  end: number,
  value: string,
  note?: string,
): Point {
  return {
    id: rid(),
    decision,
    label,
    quote: text.slice(start, end),
    start,
    end,
    value,
    note,
    source: "rules",
  };
}

/** Run the rules extractor. Returns verified points (exact slices of `text`). */
export function extractByRules(text: string): Point[] {
  const sentences = splitSentences(text);
  const points: Point[] = [];

  // Vague wording -> Unclear
  for (const rule of VAGUE_RULES) {
    for (const m of text.matchAll(rule.re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      points.push(makePoint(text, rule.decision, "Unclear", start, end, `Vague: "${m[0]}"`, rule.note));
    }
  }

  // Clear statements -> Confirmed (or Unclear when hedged)
  for (const rule of CONFIRM_RULES) {
    const seenValues = new Set<string>();
    for (const m of text.matchAll(rule.re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      const sentence = sentenceAt(sentences, start);
      if (rule.sentenceTest && !(sentence && rule.sentenceTest.test(sentence.text))) continue;
      if ((rule.checkNegation ?? true) && negated(text, start)) continue;
      const value = rule.value(m);
      if (!value) continue;
      const key = value.toLowerCase();
      if (seenValues.has(key)) continue;
      seenValues.add(key);
      points.push(makePoint(text, rule.decision, "Confirmed", start, end, value, rule.note));
    }
  }

  // Named pages, only inside sentences that talk about pages
  const pageRe = /\b(home(?:page)?|about(?: us)?|contact(?: us)?|services|pricing|menu|blog|faq|gallery|shop|portfolio|testimonials|careers|team|products?|booking|events|login)\b/gi;
  const seenPages = new Set<string>();
  for (const s of sentences) {
    if (!/\bpages?\b/i.test(s.text)) continue;
    for (const m of s.text.matchAll(pageRe)) {
      const start = s.start + (m.index ?? 0);
      const end = start + m[0].length;
      const name = PAGE_NAMES[m[0].toLowerCase()] ?? cap(m[0]);
      if (seenPages.has(name)) continue;
      if (negated(text, start)) continue;
      seenPages.add(name);
      points.push(makePoint(text, "pages", "Confirmed", start, end, `Page: ${name}`));
    }
  }

  // Features
  for (const [re, name] of FEATURES) {
    for (const m of text.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (negated(text, start)) continue;
      points.push(makePoint(text, "features", "Confirmed", start, end, name));
      break; // one point per feature is enough
    }
  }

  return applyHedges(text, points);
}

/** A confirmed point inside a hedged sentence ("maybe", "not sure") becomes Unclear. */
export function applyHedges(text: string, points: Point[]): Point[] {
  const sentences = splitSentences(text);
  return points.map((p) => {
    if (p.label !== "Confirmed") return p;
    const s = sentenceAt(sentences, p.start);
    const hedge = s?.text.match(HEDGE);
    if (!hedge) return p;
    return { ...p, label: "Unclear", note: `Hedged wording ("${hedge[0]}")` };
  });
}

/** Find vague terms inside a quote that belong to the given decision. */
export function vagueTermIn(quote: string, decision: DecisionId): string | null {
  for (const rule of VAGUE_RULES) {
    if (rule.decision !== decision) continue;
    const re = new RegExp(rule.re.source, "i");
    const m = quote.match(re);
    if (m) return m[0];
  }
  return null;
}
