// Privacy mask: replaces emails, phone numbers and links with placeholders in the
// browser BEFORE the text is sent anywhere, and puts them back for display.

export type MaskMap = Record<string, string>;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Web links, with or without http or www. Technology names such as ASP.NET are not links.
const LINK =
  /(?:\bhttps?:\/\/|\bwww\.)[^\s<>()"']+|(?<![\w.@-])(?!asp\.net\b)[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|in|io|co|org|net|app|dev)\b(?:\/[^\s<>()"']*)?/gi;
// Phone numbers: 10+ digits allowing spaces, dashes, brackets and a leading +.
const PHONE = /(?<![\w])(?:\+?\(?\d[\d \t().-]{8,}\d)(?![\w])/g;

/** "30000 - 50000" is a budget and "10.02.2027 - 15.03.2027" is a pair of dates, not a phone number. */
function looksLikeMoneyOrDates(match: string, before: string): boolean {
  return (
    /(?:₹|\$|€|£|\brs\.?|\binr|\bbudget(?: is| of|:)?)\s*$/i.test(before) ||
    /^\d*00\s*-\s*\d*00$/.test(match) ||
    /\b\d{1,2}[.-]\d{1,2}[.-]\d{4}\b/.test(match)
  );
}

export function maskText(text: string): { masked: string; map: MaskMap } {
  const map: MaskMap = {};
  let e = 0;
  let p = 0;
  let l = 0;
  let masked = text.replace(EMAIL, (m) => {
    e += 1;
    const key = `[EMAIL_${e}]`;
    map[key] = m;
    return key;
  });
  // Links before phone numbers, so a number inside a link is not cut out of it.
  masked = masked.replace(LINK, (m) => {
    const link = m.replace(/[.,;:!?]+$/, "");
    l += 1;
    const key = `[LINK_${l}]`;
    map[key] = link;
    return key + m.slice(link.length);
  });
  masked = masked.replace(PHONE, (m, offset: number, whole: string) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 10 || looksLikeMoneyOrDates(m, whole.slice(0, offset))) return m;
    p += 1;
    const key = `[PHONE_${p}]`;
    map[key] = m;
    return key;
  });
  return { masked, map };
}

export function unmask(text: string, map: MaskMap | null | undefined): string {
  if (!map) return text;
  let out = text;
  for (const [key, value] of Object.entries(map)) {
    out = out.split(key).join(value);
  }
  return out;
}

export function maskCount(map: MaskMap | null | undefined): number {
  return map ? Object.keys(map).length : 0;
}
