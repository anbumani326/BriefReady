/** Scroll to an element, without animation for people who ask for less motion. */
export function scrollTo(el: Element | null | undefined, block: ScrollLogicalPosition) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block });
}
