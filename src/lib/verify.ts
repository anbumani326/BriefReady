// The evidence lock. Code, not the AI, decides whether a quote exists in the
// request and where it is. A point whose quote cannot be found never becomes
// Confirmed: it is rejected and shown in "Removed by checks".

import { normalize, normalizeWithMap, normalizeQuote } from "./normalize";

export interface Located {
  start: number;
  end: number;
  /** The exact text of the request at that position. */
  text: string;
}

/** What the privacy mask puts in place of an email, phone number or link. */
const PLACEHOLDER = /\[(?:EMAIL|PHONE|LINK)_\d+\]/g;

/**
 * A placeholder counts only as a whole. Returns the range widened to cover the
 * placeholders it touches, or null if the quote only matched a piece of one:
 * "email" inside "[EMAIL_1]" is our word, not the client's.
 */
function wholePlaceholders(source: string, q: string, start: number, end: number): [number, number] | null {
  for (const m of source.matchAll(PLACEHOLDER)) {
    const from = m.index;
    const to = from + m[0].length;
    if (from >= end || to <= start) continue;
    if (!q.includes(m[0].slice(1, -1).toLowerCase())) return null;
    start = Math.min(start, from);
    end = Math.max(end, to);
  }
  return [start, end];
}

/**
 * Find `quote` in `source`. Matching ignores case, curly quotes, dashes and
 * repeated spaces. Returns positions in the ORIGINAL source string.
 * Prefers an occurrence that is not already used by another point.
 */
export function locateQuote(source: string, quote: string, used: Array<[number, number]> = []): Located | null {
  const q = normalizeQuote(quote);
  if (q.length < 2) return null;
  const { norm, map } = normalizeWithMap(source);

  let from = 0;
  let first: Located | null = null;
  while (from <= norm.length) {
    const idx = norm.indexOf(q, from);
    if (idx === -1) break;
    from = idx + 1;
    const range = wholePlaceholders(source, q, map[idx], map[idx + q.length - 1] + 1);
    if (!range) continue;
    const [start, end] = range;
    const loc = { start, end, text: source.slice(start, end) };
    if (!first) first = loc;
    const overlapsUsed = used.some(([s, e]) => start < e && s < end);
    if (!overlapsUsed) return loc;
  }
  return first;
}

const NUMBER = /\d+(?:[.,]\d+)*/g;

/**
 * A value may only contain numbers that appear in its quote. This stops a
 * summary such as "5 pages" being written for the quote "a few pages".
 */
export function numbersSupported(value: string, quote: string): boolean {
  const qNums = new Set((quote.match(NUMBER) ?? []).map((n) => n.replace(/,/g, "")));
  const vNums = (value.match(NUMBER) ?? []).map((n) => n.replace(/,/g, ""));
  return vNums.every((n) => qNums.has(n));
}

/** Joining words a summary may add without changing what the client said. */
const GLUE = new Set(
  ("a an the and or of for to in on at with by from as is are be it its this that will must should can need needs want wants " +
    "client client's we i you our my your page pages feature features").split(" "),
);
const ENDINGS = new Set(["", "s", "es", "d", "ed", "ing", "er", "ers", "ment", "ments", "ly"]);

function words(s: string): string[] {
  return normalize(s).match(/\p{L}[\p{L}\p{M}']*/gu) ?? [];
}

/** "orders" and "ordering" count as the same word as "order". */
function sameWord(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short === long) return true;
  return short.length >= 3 && long.startsWith(short) && ENDINGS.has(long.slice(short.length));
}

const NEGATIVE = /\b(?:no|not|never|without|nor)\b|n't\b/i;

/**
 * How well a summary is backed by the words of its quote.
 * - "full": every meaningful word comes from the quote
 * - "partial": some words were added, or a "no" / "not" was dropped
 * - "none": nothing in the summary comes from the quote
 */
export function summarySupport(value: string, quote: string): "full" | "partial" | "none" {
  const quoteWords = words(quote);
  const valueWords = words(value).filter((w) => !GLUE.has(w));
  const backed = valueWords.filter((w) => quoteWords.some((q) => sameWord(w, q))).length;
  if (valueWords.length > 0 && backed === 0) return "none";
  if (backed < valueWords.length) return "partial";
  if (NEGATIVE.test(normalize(quote)) !== NEGATIVE.test(normalize(value))) return "partial";
  return "full";
}
