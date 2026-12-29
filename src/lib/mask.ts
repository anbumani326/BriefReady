// Privacy mask: replaces emails and phone numbers with placeholders in the
// browser BEFORE the text is sent anywhere, and puts them back for display.

export type MaskMap = Record<string, string>;

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone numbers: 10+ digits allowing spaces, dashes, brackets and a leading +.
const PHONE = /(?<![\w])(?:\+?\d[\d\s().-]{8,}\d)(?![\w])/g;

export function maskText(text: string): { masked: string; map: MaskMap } {
  const map: MaskMap = {};
  let e = 0;
  let p = 0;
  let masked = text.replace(EMAIL, (m) => {
    e += 1;
    const key = `[EMAIL_${e}]`;
    map[key] = m;
    return key;
  });
  masked = masked.replace(PHONE, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length < 10) return m;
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
