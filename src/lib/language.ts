// BriefReady reads English only. This spots requests that are clearly in another
// language, so the user is warned instead of trusting a weak result.

const ENGLISH = new Set(
  "the a an is are we i you our my your need want to of for with and in on it this that have has will should must be can please by from not".split(" "),
);
/** Everyday words of other languages that are not also English words. */
const OTHER = new Set(
  (
    "mujhe mujhko hume humein chahiye chaiye hai hain karna karo banao liye aur nahi kya mera meri hamari hamara jaldi " +
    "enakku enaku vendum venum oru irukku panna naaku naku kavali undi " +
    "necesito necesitamos queremos una para con que nuestra pagina página sitio " +
    "nous voulons avons besoin une pour avec notre " +
    "wir ich brauchen eine einen und für mit unsere " +
    "preciso precisamos uma com nossa você"
  ).split(" "),
);

export const NOT_ENGLISH_NOTE =
  "This looks like it is not fully in English. BriefReady reads English only for now, so please check the result carefully or paste an English version.";

export function looksNotEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const nonLatin = letters.filter((c) => !/\p{Script=Latin}/u.test(c)).length;
  if (nonLatin >= 5 && nonLatin / letters.length > 0.2) return true;

  const words = new Set(text.toLowerCase().match(/\p{L}+/gu) ?? []);
  let other = 0;
  let english = 0;
  for (const w of words) {
    if (OTHER.has(w)) other++;
    if (ENGLISH.has(w)) english++;
  }
  return other >= 2 && other >= english;
}
