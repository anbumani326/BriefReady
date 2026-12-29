// Text normalisation with a map back to the original positions.
// Used by the quote check so that small differences (case, curly quotes,
// extra spaces) do not cause a real quote to be rejected.

export interface Normalized {
  norm: string;
  /** map[i] = index in the original string of norm[i] */
  map: number[];
}

const CHAR_MAP: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201B": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2212": "-",
  "\u00A0": " ",
};

export function normalizeWithMap(input: string): Normalized {
  let norm = "";
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < input.length; i++) {
    let ch = input[i];
    ch = CHAR_MAP[ch] ?? ch;
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      norm += " ";
      map.push(i);
      lastWasSpace = true;
      continue;
    }
    lastWasSpace = false;
    norm += ch.toLowerCase();
    map.push(i);
  }
  return { norm, map };
}

export function normalize(input: string): string {
  return normalizeWithMap(input).norm;
}

const EDGE = /^[\s.,;:!?"'()[\]-]+|[\s.,;:!?"'()[\]-]+$/g;

/** Normalise a quote and trim punctuation the AI may have added at the edges. */
export function normalizeQuote(quote: string): string {
  return normalize(quote).replace(EDGE, "");
}
