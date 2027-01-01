// Reading a match in context. A word such as "blog", "₹5,000" or "within 5 days"
// means different things depending on the words around it, so the rules ask
// these helpers before they call anything Confirmed. When in doubt: Unclear.

import type { PointLabel } from "./types";

export interface Sentence {
  start: number;
  end: number;
  text: string;
}

/** Phones type curly apostrophes. Same length, so positions stay valid. */
export function straighten(text: string): string {
  return text.replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, " ");
}

/** Split into sentences. The dots in "1.5 lakh", "Rs. 500" and "site.com" do not end one. */
export function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  const re = /(?:[^.!?\n]|\.(?=[a-z0-9])|(?<=\b(?:rs|approx|e\.g|i\.e))\.)+[.!?]*/gi;
  for (const m of text.matchAll(re)) {
    // The "i" flag also lets a capital follow the dot; "Wix.We need" is close enough to one sentence.
    out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  return out;
}

export function sentenceAt(sentences: Sentence[], pos: number): Sentence | undefined {
  return sentences.find((s) => pos >= s.start && pos < s.end);
}

const CLAUSE_BREAK = /[;!?\n()]|,(?!\d)|\.(?=\s|$)|\bbut\b|\band (?=(?:we|i|it|they)\b)/gi;

/** The part of the sentence around a match, cut at commas, "but" and similar. */
export function clauseAt(text: string, start: number, end: number): { before: string; after: string; whole: string } {
  let from = 0;
  let to = text.length;
  for (const m of text.matchAll(CLAUSE_BREAK)) {
    if (m.index + m[0].length <= start) from = m.index + m[0].length;
    else if (m.index >= end) {
      to = m.index;
      break;
    }
  }
  return { before: text.slice(from, start), after: text.slice(end, to), whole: text.slice(from, to) };
}

// ---------- "Not needed" ----------

const NEGATIVE =
  /\b(?:no need (?:for|of)|no|not|don'?t|do not|doesn'?t|without|never|won'?t|skip|avoid|nor|neither)\b(?!\s+(?:later than|more than|less than|exceed|only|just|sure|forget|hesitate))/gi;
/** Words after a "no" that start a new, positive wish. */
const NEW_WISH = /\b(?:so|because|need|want|please|must|should|just|only|instead|then|add|include)\b/i;
const NOT_NEEDED_AFTER =
  /^[^.,;!?]{0,30}?(?:\b(?:is|are|was)?\s*(?:not|never)|\b(?:isn|aren)'?t)\s+(?:really\s+|yet\s+)?(?:needed|need|required|necessary|wanted|important)\b/i;

/** True if the words around a match say this is NOT wanted ("no blog", "blog is not needed"). */
export function negated(input: string, start: number, end = start): boolean {
  const text = straighten(input);
  const { before } = clauseAt(text, start, end);
  const last = [...before.matchAll(NEGATIVE)].pop();
  if (last) {
    const rest = before.slice(last.index + last[0].length).replace(/^\s*(?:need|want|require|like|have|include|add|use)\b/i, "");
    if (rest.length <= 60 && !NEW_WISH.test(rest)) return true;
  }
  const after = text.slice(end).match(NOT_NEEDED_AFTER);
  return !!after && !/\bbut\b/i.test(after[0]);
}

const LIST_AFTER_NO =
  /\b(?:no|without|(?:don'?t|do not) (?:need|want))\s+((?:[\w-]+ ){0,3}[\w-]+(?:,\s*(?:[\w-]+ ){0,3}[\w-]+)*,?\s*(?:(?:or|and|nor|a|an|any)\s+)*)$/i;

/** "No blog, login or payments": the "no" may cover the whole list. */
export function maybeNegatedList(input: string, start: number, end: number): boolean {
  const text = straighten(input);
  const before = text.slice(Math.max(0, start - 120), start).split(/[.;!?\n]/).pop() ?? "";
  const m = before.match(LIST_AFTER_NO);
  if (!m || !m[1].includes(",") || NEW_WISH.test(m[1]) || /\b(?:but|we|i|is|are|with|can)\b/i.test(m[1])) return false;
  return !/^\s+(?:is|are)\s+(?:a\s+)?(?:must|needed|required|important)/i.test(text.slice(end));
}

// ---------- Is this amount the budget? ----------

const ADVANCE = /\b(?:advance|deposit|up-?front|up front|token amount)\b/i;
const PAST_PAYMENT = /\b(?:charged|paid|spent|lost|last (?:developer|agency|time|year)|previous(?:ly)?|earlier)\b/i;
const CUSTOMERS_PAY = /\b(?:customers?|donors?|users?|students?|members?|people|clients?|guests?|buyers?)\s+(?:\w+\s+){0,2}(?:pay|spend|donate)\b/i;
const BUDGET_WORDS =
  /\bbudget\b(?!\s+(?:hotels?|rooms?|phones?|stays?|friendly|travel|products?))|\b(?:spend|invest|afford|willing to pay)\b|\b(?:i|we) (?:can|could|will|would) (?:only )?pay\b|\b(?:cost|price) (?:should|must|has to)\b/i;
const PRICE_WORDS =
  /\b(?:priced?|prices|pricing|costs?|sell|sells|selling|sold|ship|ships|shipping|deliver|delivery|fees?|plans?|memberships?|starting|starts|salary|turnover|revenue|sales|orders?|worth|discounts?|off|donat\w*|tickets?|rent|products?|items?|courses?|rooms?|each)\b|\bper\b|\/(?:month|year|kg|person)/i;
const PROJECT_WORDS = /\b(?:website|site|web ?app|app|landing page|store|project|ours)\b/i;
const LIMIT = /^(?:under|below|within|up ?to|max|less than|at most|not more than|no more than)/i;
const COUNTED_THINGS = /^\s+(?:followers|customers|users|products|people|students|members|visitors|subscribers|orders|views)\b/i;

/** Confirmed only when the words around an amount say it is the client's budget. */
export function judgeAmount(input: string, start: number, end: number): PointLabel | null {
  const text = straighten(input);
  const amount = text.slice(start, end);
  const { whole, before } = clauseAt(text, start, end);
  const sentence = sentenceAt(splitSentences(text), start)?.text ?? whole;
  if (COUNTED_THINGS.test(text.slice(end))) return null;
  if (ADVANCE.test(whole)) return "Unclear";
  if (PAST_PAYMENT.test(whole) || CUSTOMERS_PAY.test(whole)) return null;
  if (BUDGET_WORDS.test(whole)) return "Confirmed";
  if (PRICE_WORDS.test(whole)) return null;
  if (BUDGET_WORDS.test(sentence)) return "Confirmed";
  if (PROJECT_WORDS.test(whole) && (LIMIT.test(amount) || /\bfor\s+$/i.test(before))) return "Confirmed";
  return /₹|\$|€|£|\brs\b|\binr\b|\busd\b|rupees|dollars/i.test(amount) ? "Unclear" : null;
}

// ---------- Is this date the deadline? ----------

const PAST_EVENT = /\b(?:founded|established|started|since|born|registered|opened|launched in|incorporated)\b/i;
const CLIENT_SENDS = /\b(?:i|we)(?:'ll| will| can| shall)? (?:send|share|provide|give|supply|pay)\b/i;

export function judgeDate(input: string, start: number, end: number): PointLabel | null {
  const { whole } = clauseAt(straighten(input), start, end);
  if (PAST_EVENT.test(whole)) return null;
  return CLIENT_SENDS.test(whole) ? "Unclear" : "Confirmed";
}

const SHOP_POLICY =
  /\b(?:ship|ships|shipping|shipped|refunds?|returns?|exchange|repl(?:y|ies)|respond|cancel|cancellation|dispatch|trial|warranty)\b|\b(?:we|i)\b[^.!?]{0,40}\bdeliver\b(?![^.!?]*\b(?:website|site|app|project)\b)/i;

/** "Refunds within 7 days" is a shop policy, not the project deadline. */
export function judgeDuration(input: string, start: number, end: number): PointLabel | null {
  const text = straighten(input);
  const { whole } = clauseAt(text, start, end);
  if (SHOP_POLICY.test(whole)) return null;
  const sentence = sentenceAt(splitSentences(text), start)?.text ?? whole;
  if (/\bdelivery\b/i.test(whole) && SHOP_POLICY.test(sentence)) return null;
  return judgeDate(text, start, end);
}

// ---------- Hedges, questions and "for later" ----------

export const HEDGE =
  /\b(maybe|might|not sure|unsure|probably|perhaps|possibly|we'?ll see|we will see|tbd|undecided|not (?:yet )?(?:decided|fixed|final|finali[sz]ed|confirmed)|thinking of|thinking about|i think|i guess|could be|may (?:need|want|be|add|also)|tentative(?:ly)?|if possible|ideally|hopefully)\b/i;
const FOR_LATER = /\b(?:later(?! than)|can wait|in (?:the )?future|(?:phase|stage) (?:2|two|ii)|(?:second|next) phase|eventually|someday|down the line|optional(?:ly)?|(?:nice|good) to have|if (?:needed|required|time permits))\b/i;
const AS_IS_NOW = /\b(?:currently|right now|at present|at the moment|(?:current|existing|old|previous) (?:web ?)?(?:site|website|app|store|shop))\b/i;

/** "Can you build a website?" is a polite request. "Can you do it in 2 weeks?" asks if it is possible. */
const POLITE_REQUEST =
  /\b(?:can|could|would|will) you (?:please |kindly |also |help (?:me|us) )?(?:to )?(?:build|make|create|design|develop|redesign|do|set up|add|write)\b|\b(?:i|we)(?:'d like| would like| need| want|'m looking for| am looking for|'re looking for| are looking for)\b/i;

/** Why a clear-looking statement is not settled, or null if it is. */
export function doubtAbout(text: string, sentences: Sentence[], decision: string, start: number, end: number): string | null {
  const s = sentenceAt(sentences, start);
  const hedge = s?.text.match(HEDGE);
  if (hedge) return `Hedged wording ("${hedge[0]}")`;
  if (s && /\?\s*$/.test(s.text)) {
    const asksIfPossible = decision === "deadline" || decision === "budget";
    if (asksIfPossible || !POLITE_REQUEST.test(s.text)) return "Asked as a question, not decided";
  }
  const { whole } = clauseAt(text, start, end);
  const later = whole.match(FOR_LATER);
  if (later) return `Not needed now, or optional ("${later[0]}")`;
  if ((decision === "platform" || decision === "features") && AS_IS_NOW.test(whole)) {
    return "Describes what exists now: confirm if the new project needs it";
  }
  return null;
}
