import { describe, expect, it } from "vitest";
import type { DecisionId } from "@/lib/decisionMap";
import { analyzeWithRules } from "@/lib/pipeline";
import { CASES } from "./requests";

describe("realistic client requests (rules only)", () => {
  it.each(CASES)("$name", ({ text, expected, briefHas = {}, briefLacks = {} }) => {
    const a = analyzeWithRules(text);
    const got = Object.fromEntries(
      a.decisions.filter((d) => d.id in expected).map((d) => [d.id, d.status]),
    );
    expect(got).toEqual(expected);

    const brief = (id: string) => a.brief.find((f) => f.decision === (id as DecisionId))!.value;
    for (const [id, re] of Object.entries(briefHas)) expect(brief(id), id).toMatch(re);
    for (const [id, re] of Object.entries(briefLacks)) expect(brief(id), id).not.toMatch(re);

    // The main rule: every confirmed line quotes words that are really there.
    for (const f of a.brief) {
      if (f.status === "Confirmed") {
        expect(f.quotes.length).toBeGreaterThan(0);
        for (const q of f.quotes) expect(text).toContain(q);
      } else {
        expect(f.value).toBe("To be confirmed");
      }
    }
  });
});

describe("words that only look like a decision", () => {
  const status = (text: string, id: DecisionId) => analyzeWithRules(text).decisions.find((d) => d.id === id)!.status;

  it.each<[string, DecisionId, string]>([
    ["We have a tight budget.", "purpose", "Missing"],
    ["We have no photos.", "content", "Unclear"],
    ["We don\u2019t need a blog.", "features", "Missing"],
    ["A website, budget Rs. 50,000 maybe.", "budget", "Unclear"],
    ["We are a building maintenance company.", "maintenance", "Missing"],
    ["We want to see how customers react.", "platform", "Missing"],
    ["Should it be a mobile app or a website?", "project_type", "Unclear"],
    ["We need a website or a mobile app.", "project_type", "Unclear"],
    ["No blog, login or gallery.", "features", "Unclear"],
    ["We need a website. A newsletter is optional.", "features", "Unclear"],
    ["Need a website for my startup.", "purpose", "Unclear"],
    ["We need a website for my pet shop.", "purpose", "Confirmed"],
    ["Launch no later than 10 June.", "deadline", "Confirmed"],
  ])("%s -> %s is %s", (text, id, expected) => {
    expect(status(text, id)).toBe(expected);
  });

  it("stays fast on long, repetitive text", () => {
    const inputs = ["no x, y z, ", "1,", "\u20B91,000 ", "home, about, ", "a-", "home\n"].map((s) => s.repeat(5000 / s.length));
    const started = performance.now();
    for (const text of inputs) analyzeWithRules(text);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
