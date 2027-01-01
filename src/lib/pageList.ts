// Finds page names. "Menu", "services" or "team" are ordinary words, so they only
// count as pages when they sit in a list of pages or right before "page".

import { negated, straighten } from "./context";

export interface FoundPage {
  start: number;
  end: number;
  name: string;
}

const PAGE_NAMES: Record<string, string> = {
  homepage: "Home",
  "about us": "About",
  "contact us": "Contact",
  faq: "FAQ",
  faqs: "FAQ",
  product: "Products",
};

const KNOWN =
  /\b(home(?:page)?|about(?: us)?|contact(?: us)?|services|pricing|menu|blog|faqs?|gallery|shop|portfolio|testimonials|careers|team|products?|booking|events|login)\b/gi;
const CORE = /^(?:home(?:page)?|about(?: us)?|contact(?: us)?|faqs?)$/i;
const SEPARATOR = /\s*(?:,|&|\/|\+|;|\band\b|\n)[\s\-*•]*(?:\d+[.)]\s*)?(?:and\s+)?(?:(?:a|an|the|our)\s+)?/i;
const PAGES_INTRO = /\bpages?\b\s*(?:needed|required|should be|are|like|such as|including|include|for|[:\-(]|\n)[\s:\-*•(]*(?:\d+[.)]\s*)?(?:(?:a|an|the|our)\s+)?$/i;
/** An item with one of these words is a sentence, not a page name. */
const NOT_A_NAME = /\b(?:no|not|without|can|should|must|will|we|i|they|it|is|are|be|to|with|for|have|has|need|want|show|also|please|etc|so on|more|pages?|few|some|other)\b/i;

function title(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  return PAGE_NAMES[t.toLowerCase()] ?? t.charAt(0).toUpperCase() + t.slice(1);
}

interface Item {
  start: number;
  end: number;
}

/** If the text between two known names is only separators and short names, return those names. */
function namesBetween(text: string, from: number, to: number): Item[] | null {
  const items: Item[] = [];
  let pos = from + (text.slice(from, to).match(/^\s+pages?\b/i)?.[0].length ?? 0);
  let first = true;
  while (pos < to) {
    const sep = text.slice(pos, to).match(new RegExp(`^${SEPARATOR.source}`, "i"));
    if (!sep || sep[0].length === 0) return null;
    pos += sep[0].length;
    first = false;
    if (pos >= to) break;
    const word = text.slice(pos, to).match(/^[\p{L}][\p{L}'-]*(?: (?!and\b)[\p{L}'-]+){0,2}/iu);
    if (!word || NOT_A_NAME.test(word[0])) return null;
    items.push({ start: pos, end: pos + word[0].length });
    pos += word[0].length;
    pos += text.slice(pos, to).match(/^\s+pages?\b/i)?.[0].length ?? 0;
  }
  return first ? null : items;
}

/** Capitalised names after the last known one: "Home, About and Treatments". */
function namesAfter(text: string, from: number): Item[] {
  const items: Item[] = [];
  let pos = from;
  for (;;) {
    pos += text.slice(pos).match(/^\s+pages?\b/i)?.[0].length ?? 0;
    const sep = text.slice(pos).match(new RegExp(`^${SEPARATOR.source}`, "i"));
    if (!sep) return items;
    const at = pos + sep[0].length;
    const word = text.slice(at).match(/^\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*){0,2}(?=\s*(?:[,.;&/\n]|$|and\b|pages?\b))/u);
    if (!word || NOT_A_NAME.test(word[0])) return items;
    items.push({ start: at, end: at + word[0].length });
    pos = at + word[0].length;
  }
}

export function findPages(input: string): FoundPage[] {
  const text = straighten(input);
  const known = [...text.matchAll(KNOWN)]
    .map((m) => ({ start: m.index, end: m.index + m[0].length }))
    .filter((k) => !negated(text, k.start, k.end));

  const groups: Array<{ known: Item[]; all: Item[] }> = [];
  for (const k of known) {
    const g = groups[groups.length - 1];
    const between = g ? namesBetween(text, g.known[g.known.length - 1].end, k.start) : null;
    if (g && between) {
      g.known.push(k);
      g.all.push(...between, k);
    } else {
      groups.push({ known: [k], all: [k] });
    }
  }

  const seen = new Set<string>();
  const out: FoundPage[] = [];
  for (const g of groups) {
    const words = g.known.map((k) => text.slice(k.start, k.end));
    const core = words.filter((w) => CORE.test(w)).length;
    const saysPage = g.known.some((k) => /^\s+page\b/i.test(text.slice(k.end)) || /^homepage$/i.test(text.slice(k.start, k.end)));
    const introduced = PAGES_INTRO.test(text.slice(0, g.known[0].start));
    const listOfPages = g.known.length >= 3 && core >= 2;
    if (!saysPage && !introduced && !listOfPages) continue;
    const isList = g.known.length > 1 || introduced;
    const items = isList ? [...g.all, ...namesAfter(text, g.known[g.known.length - 1].end)] : g.all;
    for (const i of items) {
      const name = title(text.slice(i.start, i.end));
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      out.push({ ...i, name });
    }
  }
  return out;
}
