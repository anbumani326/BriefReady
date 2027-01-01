// Rules extractor: a deterministic pre-scan that needs no AI.
// It finds clear statements (dates, amounts, named pages and features) and
// vague wording ("modern", "ASAP", "a few pages"). Every match is an exact
// slice of the request, so it always passes the evidence lock.
// It also runs alone when no AI key is set, so the core workflow never breaks.

import {
  doubtAbout,
  judgeAmount,
  judgeDate,
  judgeDuration,
  maybeNegatedList,
  negated,
  sentenceAt,
  splitSentences,
  straighten,
} from "./context";
import type { DecisionId } from "./decisionMap";
import { findPages } from "./pageList";
import type { Point, PointLabel } from "./types";

function cap(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

// ---------- Vague wording ----------

export interface VagueRule {
  re: RegExp;
  decision: DecisionId;
  note: string;
}

const SPEED_NOUN = "(?:web ?site|site|web ?app|app|pages?|store|loading|load|performance|checkout|browsing)";
const SPEED_BEFORE = `(?:\\b(?:loads?|loading|runs?|works?|opens?|responds?)|\\b(?:site|website|app|pages?|store)\\s+(?:(?:should|must|needs? to|has to)\\s+be|is))\\s+(?:very\\s+|really\\s+|super\\s+)?`;
const NOT_SPEED = `(?<!${SPEED_BEFORE})`;
const NOT_SPEED_AFTER = `(?![- ]?(?:${SPEED_NOUN}|to (?:load|open|use)|links?|enquiry|view|search)\\b)`;

export const VAGUE_RULES: VagueRule[] = [
  {
    re: /\b(modern|simple|sleek|clean|nice|beautiful|attractive|professional|premium|minimal(?:ist)?|elegant|stylish|trendy|fancy|eye[- ]catching|good[- ]looking|cool|unique|creative|catchy|aesthetic)\b/gi,
    decision: "style",
    note: "Describes a look without saying what it means",
  },
  {
    // "fast website" and "loads quickly" are about speed: see the acceptance rule below.
    re: new RegExp(
      `\\b(asap|as (?:soon|early) as possible|at the earliest|earliest|jaldi|(?<!coming )soon|urgent(?:ly)?|right away|immediately|in no time|shortly|${NOT_SPEED}(?:fast|quick|quickly)${NOT_SPEED_AFTER})\\b`,
      "gi",
    ),
    decision: "deadline",
    note: "No date given",
  },
  {
    re: /\b(next week|next month|this month|end of (?:the|this) month|in a few (?:days|weeks)|few weeks|couple of weeks)\b/gi,
    decision: "deadline",
    note: "Relative timing: confirm an exact date",
  },
  {
    re: /\b(?:before (?:that|then|this)|by then|in time for|(?:before|by|for) (?:diwali|deepavali|pongal|holi|eid|onam|navratri|dussehra|christmas|new year|the (?:festival|wedding|event|launch|opening|season)))\b/gi,
    decision: "deadline",
    note: "Tied to an event: confirm the exact date",
  },
  {
    re: /\b(?:not in (?:a|any) (?:hurry|rush)|no (?:hurry|rush|deadline)|whenever you can|take your time|(?:deadline|timeline|date) is flexible)\b/gi,
    decision: "deadline",
    note: "No date given",
  },
  {
    re: /\b(?:within|in|under|about|around)\s+\d{1,2}\s*(?:-|\u2013|to|or)\s*\d{1,2}\s+(?:days|weeks|months)\b/gi,
    decision: "deadline",
    note: "A range, not a date: confirm the latest date",
  },
  {
    re: new RegExp(`\\b(?:by|in|around|sometime in)\\s+(?:early |mid[- ]|late )?${MONTH}(?:\\s+\\d{4})?\\b(?!\\s+\\d{1,2}\\b)`, "gi"),
    decision: "deadline",
    note: "Only a month: confirm the exact date",
  },
  {
    re: /\b(cheap|affordable|low[- ]budget|low[- ]cost|reasonabl[ey](?: price[d]?)?|not (?:too )?expensive|budget[- ]friendly|minimal cost|(?:small|tight|limited|low) budget|no (?:fixed |set )?budget|(?:no|any) idea (?:about|of) (?:the )?(?:budget|cost|price))\b/gi,
    decision: "budget",
    note: "No amount given",
  },
  {
    re: /\b(?:a few|few|some|a couple of|several|usual|basic|standard|main|necessary|required|normal|all the|multiple|same|existing|current)\s+(?:more |extra |other )?(?:pages?|screens?|sections?)\b/gi,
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
    re: /\b(?:everything (?:should|must) be (?:there|included|available)|all (?:the )?facilities|fully (?:functional|featured)|like (?:any |the )?other (?:\w+ )?(?:web ?sites?|sites?|apps?|stores?))\b/gi,
    decision: "features",
    note: "Features not named",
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
    re: /\b(?:(?:don'?t|do not) (?:yet )?have|have no|no) (?:(?:a|an|any|good|our|proper) )*(?:logo|photos|images|pictures|content|text)\b/gi,
    decision: "content",
    note: "Not available: who will create it?",
  },
  {
    re: /\b(?:(?:don'?t|do not) (?:yet )?have|have no|no) (?:(?:a|an|any|our) )*(?:domain(?: name)?|hosting)\b/gi,
    decision: "domain_hosting",
    note: "Not available: should you set it up?",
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
    re: new RegExp(
      `\\b(?:(?:loads?|loading|runs?|works?|opens?|responds?)\\s+(?:very |really |super )?(?:fast|quick(?:ly)?)|(?:fast|quick)[- ]${SPEED_NOUN}|(?:fast|quick) to (?:load|open|use)|(?<=${SPEED_BEFORE})(?:fast|quick))\\b`,
      "gi",
    ),
    decision: "acceptance",
    note: "Speed without a number: how many seconds?",
  },
  {
    re: /\b(?:need|want|build|make|create|develop|an|new) app\b/gi,
    decision: "project_type",
    note: "A web app or a mobile app?",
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
  /** Reads the words around the match: Confirmed, Unclear, or null to ignore it. */
  judge?: (text: string, start: number, end: number) => PointLabel | null;
}

const NUMWORD = "(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|a)";

const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|(?:0?[1-9]|[12]\\d|3[01])[/.-](?:0?[1-9]|1[0-2])(?:[/.-]\\d{2,4})?)\\b(?!\\s*(?:%|pages?|people|days|weeks|months|products))`;

// Amounts: "₹25,000", "Rs. 50000/-", "15k", "1.5 to 2 lakh", "between ₹30,000 and ₹50,000"
const CURRENCY = "(?:₹|\\brs\\.?|\\binr|\\$|\\busd|€|£)";
const NUM = "\\d+(?:,\\d+)*(?:\\.\\d+)?";
const UNIT = "(?:\\s?(?:k|lakhs?|lacs?|l|crores?|cr)\\b)";
const AMOUNT = `(?:${CURRENCY}\\s?${NUM}${UNIT}?|\\b${NUM}${UNIT}?\\s?(?:rupees|inr|usd|dollars)\\b|\\b${NUM}\\s?(?:k|lakhs?|lacs?|crores?)\\b|(?<=\\bbudget\\b(?:\\s+(?:is|of|around|about|up ?to|max|under))*\\s*[:=-]?\\s*)\\b\\d{2,3},?\\d{3}\\b)(?:\\/-)?`;
const APPROX = "(?:(?:around|about|approx(?:imately|\\.)?|roughly|up ?to|under|below|within|max(?:imum)?(?: of)?|at most|less than|not more than|no more than)\\s+)?";
const BUDGET_RE = new RegExp(
  `(?:\\bbetween\\s+(?:${CURRENCY}\\s?|\\b)${NUM}${UNIT}?\\s+and\\s+${AMOUNT}|${APPROX}(?:(?:${CURRENCY}\\s?|\\b)${NUM}${UNIT}?\\s*(?:to|-|\u2013)\\s*)?${AMOUNT})(?:\\s?(?:per|a|\\/)\\s?(?:month|year|page|person|kg)\\b)?`,
  "gi",
);

const COLOURS = "(?:red|blue|green|yellow|orange|purple|pink|black|white|gr[ea]y|brown|gold(?:en)?|silver|maroon|navy|teal|cream|beige|violet|saffron|pastel)";
const BUSINESS =
  "(?:clinic|hospital|shop|store|restaurant|caf[eé]|bakery|hotel|resort|service|services|business|company|firm|startup|agency|studio|gym|salon|spa|school|college|institute|academy|centre|center|ngo|charity|trust|brand|boutique|showroom|farm|factory|practice|consultancy|bookstore|pharmacy|nursery|club|temple|church)";
const NOT_A_BUSINESS =
  /\b(?:domain|hosting|logo|website|site|budget|deadline|question|idea|problem|requirement|project|photos?|designer|figma|bit|little|lot|few|team of|fan)\b/i;

/** Keep the client's own "a" or "an" ("an NGO"). */
function article(match: string): string {
  return /^\S+(?:\s+(?:am|are|run|own|manage|started))?\s+an\b/i.test(match) ? "an" : "a";
}

function projectTypeValue(raw: string): string {
  const s = raw.toLowerCase();
  if (/landing/.test(s)) return "Landing page";
  if (/online|commerce/.test(s)) return "Online store";
  if (/web app/.test(s)) return "Web app";
  if (/mobile|android|ios/.test(s)) return "Mobile app";
  if (/portfolio/.test(s)) return "Portfolio website";
  return "Website";
}

const FEATURES: Array<[RegExp, string]> = [
  [/\b(?:contact|enquiry|inquiry|feedback|lead) forms?\b/gi, "Contact form"],
  [/\b(?:online |appointment |table )?bookings?(?: system)?\b|\bbook (?:an? )?(?:appointments?|tables?|slots?|sessions?)\b/gi, "Online booking"],
  [/\b(?:place |take |accept )?(?:\w+ )?orders? online\b|\bonline (?:orders?|ordering)\b/gi, "Online ordering"],
  [/\b(?:online payments?|payment gateway|(?:ticket|card|upi|secure) payments?|pay (?:online|with upi|by upi|by card|with card)|upi|razorpay|stripe|paypal|accept payments?)\b/gi, "Online payments"],
  [/\b(?:log ?in|sign[- ]?up|user accounts?|(?<!(?:company|gst|business|vehicle) )registration(?! (?:number|no|certificate)))\b/gi, "User accounts and login"],
  [/\b(?:shopping cart|(?<!(?:food|golf|tea) )cart|checkout)\b/gi, "Cart and checkout"],
  [/(?<!(?:google|bing) )\bsearch(?: bar| function| feature)?\b(?! (?:engines?|results?|rank))/gi, "Search"],
  [/\b(?:live chat|chatbot|whatsapp (?:button|chat|link|integration))\b/gi, "Chat or WhatsApp button"],
  [/\bnewsletter\b/gi, "Newsletter sign-up"],
  [/\b(?:photo |image )?gallery\b/gi, "Gallery"],
  [/\b(?:google maps?|location map|embedded map|map (?:of|showing|with))\b/gi, "Map"],
  [/\badmin (?:panel|dashboard|area)\b|\bcms\b|\bcontent management\b|\b(?:update|edit|change|manage)(?: \w+){1,3} (?:ourselves|myself|on our own)\b/gi, "Admin panel to edit content"],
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
    re: /\b(?:i|we)\s+(?:run|own|manage|started)\s+(?:a|an|our|my)\s+([a-z][a-z' -]{2,40}?)(?=[.,;!?]|\s+(?:in|called|named|and|that|with|where|which|for)\b|$)/gi,
    value: (m) => (NOT_A_BUSINESS.test(m[1]) ? null : `Client runs ${article(m[0])} ${m[1].trim()}`),
  },
  {
    // "have" and "for my" also introduce logos, domains and problems, so they need a business word.
    decision: "purpose",
    re: new RegExp(`\\b(?:(?:i|we) have (?:a|an)|for (?:my|our|a|an)|for(?= [a-z]+ [a-z]))\\s+((?:[a-z'-]+ ){0,3}?${BUSINESS})(?![\\wé])(?!\\s+(?:page|website|site|app))`, "gi"),
    value: (m) => `Client's business: ${m[1].trim()}`,
    // "for my startup" does not say what the business does
    judge: (text, start, end) =>
      /^(?:\S+\s+){1,3}(?:startup|shop|store|business|company|firm|brand|services?|agency)$/i.test(text.slice(start, end)) &&
      !/\s\S+\s+\S+\s+\S+$/.test(text.slice(start, end).replace(/^(?:i|we) have/i, "for"))
        ? "Unclear"
        : "Confirmed",
  },
  {
    decision: "purpose",
    re: /\b(?:i|we)\s+(?:sell|manufacture|teach|export)\s+([a-z][a-z' -]{2,40}?)(?=[.,;!?]|\s+(?:in|on|at|from|priced|and|that|with|where|which|for|to)\b|$)/gi,
    value: (m) => `Client's business: ${m[0].replace(/^(?:i|we)\s+/i, "").trim()}`,
  },
  {
    decision: "purpose",
    re: /\b(?:i'm|i am|we're|we are)\s+(?:a|an)\s+([a-z][a-z' -]{2,40}?)(?=[.,;!?]|\s+(?:in|called|named|and|that|with|where|which|who|for)\b|$)/gi,
    value: (m) => (NOT_A_BUSINESS.test(m[1]) ? null : `Client is ${article(m[0])} ${m[1].trim()}`),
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
      `\\b(?:(?:launch(?:ing)?|live|ready|delivered|finished|completed?|done) (?:by|on|before)|(?:no|not) later than|by|before|due(?: on| by)?|deadline(?: is)?:?)\\s+(?:the\\s+)?${DATE}`,
      "gi",
    ),
    value: (m) => cap(m[0].replace(/^deadline(?: is)?:?\s*/i, "")),
    judge: judgeDate,
  },
  {
    decision: "deadline",
    re: new RegExp(`\\b${DATE}\\s+(?:is|as) (?:the|our|my) (?:deadline|launch date)\\b`, "gi"),
    value: (m) => cap(m[0]),
  },
  // A date that may belong to something else ("we open on 5 May")
  {
    decision: "deadline",
    re: new RegExp(`\\b(?<!(?:launch|launching|live|ready|delivered|finished|completed?|done|due) )(?:on|until|till|around)\\s+(?:the\\s+)?${DATE}`, "gi"),
    value: (m) => cap(m[0]),
    note: "A date, but not clearly the deadline",
    judge: (text, start, end) => (judgeDate(text, start, end) ? "Unclear" : null),
  },
  // Deadline: a full month as the limit
  {
    decision: "deadline",
    re: new RegExp(`\\b(?:(?:live |ready |launch )?before|(?:by )?(?:the )?end of)\\s+${MONTH}(?:\\s+\\d{4})?\\b(?!\\s+\\d{1,2}\\b)`, "gi"),
    value: (m) => cap(m[0]),
    judge: judgeDate,
  },
  // Deadline: duration
  {
    decision: "deadline",
    re: new RegExp(`\\b(?:(?:within|in|under|less than)|(?:deadline|timeline|time ?frame)(?: is| of|:)?)\\s+${NUMWORD}\\s+(?:days?|weeks?|months?)\\b|\\b${NUMWORD}\\s+(?:days?|weeks?|months?)'? time\\b`, "gi"),
    value: (m) => cap(m[0]),
    note: "Counted from the start date: confirm when work starts",
    judge: judgeDuration,
  },
  // Budget
  {
    decision: "budget",
    re: BUDGET_RE,
    value: (m) => `Budget: ${m[0].trim()}`,
    judge: judgeAmount,
  },
  // Content: client provides
  {
    decision: "content",
    re: /\b(?:we|i)(?:'ll| will| can| shall)? (?:provide|send|share|give|supply|have)(?: you)?((?: (?:all|the|our|my))?(?: [a-z]+){0,3} (?:content|text|copy|photos|images|pictures|logo|menu text|product details|descriptions))\b/gi,
    value: (m) => (/\b(?:no|not)\b/i.test(m[1]) ? null : `Client provides${m[1].replace(/\s+/g, " ")}`),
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
    re: /\b(wordpress|shopify|woocommerce|magento|wix|webflow|squarespace|react(?:\.js)?|next\.?js|vue(?:\.js)?|angular|laravel|django|flutter|firebase|php|node(?:\.js)?|existing hosting|our (?:current |existing )?(?:server|hosting))\b/gi,
    // "react" is also a verb: "see how customers react"
    value: (m) => (m[0] === "react" && !/\b(?:in|using|with|on) $/.test(m.input!.slice(0, m.index)) ? null : `Platform: ${m[0]}`),
    judge: (text, start, end) => (/\b(?:from|away from|off|leave|leaving) $/i.test(text.slice(0, start)) || /^ or [A-Z]/.test(text.slice(end)) ? "Unclear" : "Confirmed"),
  },
  // Style: design files and brand
  {
    decision: "style",
    re: /\b(?:figma|adobe xd|brand (?:colou?rs?|guidelines?|kit)|logo colou?rs?)\b/gi,
    value: (m) => cap(m[0]),
  },
  {
    decision: "style",
    re: new RegExp(`\\b(?:colou?rs?|theme) (?:should be|must be|like|in|are|is)\\s+(?:(?:light|dark|bright) )?${COLOURS}(?:(?:,| and|,? &)\\s+(?:(?:light|dark|bright) )?${COLOURS})*\\b`, "gi"),
    value: (m) => cap(m[0]),
  },
  // Style: reference sites
  {
    decision: "style",
    re: /\[LINK_\d+\]|\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|in|io|co|org|net|app|dev)(?:\.in)?(?:\/[^\s,)]*)?/gi,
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
    re: /\b(?:we|i) (?:already )?(?:have|own|bought)(?: a| the| our| my)? (?:domain(?: name)?|hosting|server)\b|\bdomain(?: name)? is (?:already )?(?:bought|purchased|registered|booked)\b|\b(?:need|want|buy|set up)(?: a| the)? (?:domain(?: name)?|hosting)\b/gi,
    value: (m) => cap(m[0]),
  },
  // Maintenance
  {
    decision: "maintenance",
    // "We are a building maintenance company" is the business, not a request
    re: /\b(?:(?<!(?:building|car|vehicle|property|equipment|home|ac|machine) )maintenance(?! (?:company|business|services|contractors?|team|firm))|maintain(?: it| the site)?|ongoing support|monthly (?:updates|support)|support after (?:launch|delivery)|after-launch support|annual maintenance|amc)\b/gi,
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

/** Deliverables or platforms joined by "or" are options, not a decision. */
function markAlternatives(text: string, points: Point[]): Point[] {
  const open = new Set<string>();
  for (const a of points) {
    if (a.decision !== "project_type" && a.decision !== "platform") continue;
    for (const b of points) {
      if (a.decision === b.decision && a.end < b.start && /^\s+or\s+(?:maybe\s+)?(?:an?\s+)?$/i.test(text.slice(a.end, b.start))) {
        open.add(a.id).add(b.id);
      }
    }
  }
  return points.map((p) => (open.has(p.id) ? { ...p, label: "Unclear", note: "Two options given: which one?" } : p));
}

const CAN_BE_REFUSED = new Set<DecisionId>(["project_type", "features", "platform"]);

/** Run the rules extractor. Returns verified points (exact slices of `original`). */
export function extractByRules(original: string): Point[] {
  const text = straighten(original);
  const sentences = splitSentences(text);
  const points: Point[] = [];

  const add = (decision: DecisionId, start: number, end: number, value: string, label: PointLabel = "Confirmed", note?: string) => {
    if (label === "Confirmed" && CAN_BE_REFUSED.has(decision) && maybeNegatedList(text, start, end)) {
      label = "Unclear";
      note = "The client may be saying this is not needed";
    }
    points.push(makePoint(original, decision, label, start, end, value, note));
  };

  // Vague wording -> Unclear
  for (const rule of VAGUE_RULES) {
    for (const m of text.matchAll(rule.re)) {
      add(rule.decision, m.index, m.index + m[0].length, `Vague: "${m[0]}"`, "Unclear", rule.note);
    }
  }

  // Clear statements -> Confirmed, unless the words around them say otherwise
  for (const rule of CONFIRM_RULES) {
    const seenValues = new Set<string>();
    for (const m of text.matchAll(rule.re)) {
      const start = m.index;
      const end = start + m[0].length;
      const sentence = sentenceAt(sentences, start);
      if (rule.sentenceTest && !(sentence && rule.sentenceTest.test(sentence.text))) continue;
      if (negated(text, start, end)) continue;
      const label = rule.judge ? rule.judge(text, start, end) : "Confirmed";
      if (!label) continue;
      const value = rule.value(m);
      if (!value) continue;
      const key = value.toLowerCase();
      if (seenValues.has(key)) continue;
      seenValues.add(key);
      const note = label === "Unclear" && rule.decision === "budget" ? "An amount, but not clearly the budget" : rule.note;
      add(rule.decision, start, end, value, label, note);
    }
  }

  for (const p of findPages(text)) add("pages", p.start, p.end, `Page: ${p.name}`);

  // Features: one point per feature is enough
  for (const [re, name] of FEATURES) {
    for (const m of text.matchAll(re)) {
      if (negated(text, m.index, m.index + m[0].length)) continue;
      add("features", m.index, m.index + m[0].length, name);
      break;
    }
  }

  // Anything else the client says users must be able to do, in their own words
  for (const m of text.matchAll(USER_ACTION)) {
    const start = m.index + m[0].length - m[1].length;
    const end = start + m[1].trimEnd().length;
    const known = points.some((p) => p.decision === "features" && p.start < end && start < p.end);
    if (known || negated(text, start, end) || /\b(?:everything|anything|all)\b/i.test(m[1])) continue;
    add("features", start, end, cap(text.slice(start, end)));
  }

  return markAlternatives(text, applyHedges(text, dropGenericWebsite(points)));
}

const USER_ACTION =
  /\b(?:customers|users|visitors|clients|students|parents|patients|members|drivers|staff|buyers|guests|donors|people)\s+(?:should be able to|must be able to|should|must|need to|can)\s+((?!(?:be|have|know|feel|see how|find us|contact)\b)[a-z]+ [^.,;!?\n]{3,50}?)(?=\s+(?:and|so|because|when)\b|[.,;!?\n]|$)/gi;

/** "Portfolio website" already says "website"; do not list it twice. */
function dropGenericWebsite(points: Point[]): Point[] {
  const specific = points.some((p) => p.decision === "project_type" && (p.value === "Online store" || p.value === "Portfolio website"));
  return specific ? points.filter((p) => p.decision !== "project_type" || p.value !== "Website") : points;
}

/** A confirmed point that is hedged, asked or put off for later becomes Unclear. */
export function applyHedges(original: string, points: Point[]): Point[] {
  const text = straighten(original);
  const sentences = splitSentences(text);
  return points.map((p) => {
    if (p.label !== "Confirmed") return p;
    const doubt = doubtAbout(text, sentences, p.decision, p.start, p.end);
    return doubt ? { ...p, label: "Unclear", note: doubt } : p;
  });
}

/** Find vague terms inside a quote that belong to the given decision. */
export function vagueTermIn(quote: string, decision: DecisionId): string | null {
  for (const rule of VAGUE_RULES) {
    if (rule.decision !== decision) continue;
    const re = new RegExp(rule.re.source, "i");
    const m = straighten(quote).match(re);
    if (m) return m[0];
  }
  return null;
}
