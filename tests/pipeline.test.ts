import { describe, expect, it } from "vitest";
import { analyzeWithRules, assemble, verifyCandidates } from "@/lib/pipeline";
import { locateQuote, numbersSupported } from "@/lib/verify";
import { maskText, unmask } from "@/lib/mask";
import { SAMPLES } from "@/lib/samples";
import type { Analysis } from "@/lib/types";

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.text;
const status = (a: Analysis, id: string) => a.decisions.find((d) => d.id === id)!.status;

describe("evidence lock", () => {
  it("finds quotes despite case, curly quotes and extra spaces", () => {
    const text = "We\u2019ll   send the PHOTOS soon.";
    const loc = locateQuote(text, "we'll send the photos");
    expect(loc).not.toBeNull();
    expect(text.slice(loc!.start, loc!.end)).toBe("We\u2019ll   send the PHOTOS");
  });

  it("rejects quotes that are not in the request", () => {
    const { points, rejected } = verifyCandidates("Build a modern website quickly.", [
      { decision: "pages", label: "Confirmed", quote: "five pages", value: "5 pages" },
    ]);
    expect(points).toHaveLength(0);
    expect(rejected[0].reason).toMatch(/not found/);
  });

  it("refuses numbers that are not in the quote", () => {
    expect(numbersSupported("5 pages", "a few pages")).toBe(false);
    expect(numbersSupported("Budget 25000", "₹25,000")).toBe(true);
    const { points } = verifyCandidates("We need a few pages.", [
      { decision: "pages", label: "Confirmed", quote: "a few pages", value: "5 pages" },
    ]);
    expect(points[0].value).toBe("a few pages");
    expect(points[0].label).toBe("Unclear"); // "a few pages" is vague wording
  });

  it("downgrades an AI 'Confirmed' that is really vague", () => {
    const { points } = verifyCandidates("Make it modern.", [
      { decision: "style", label: "Confirmed", quote: "modern", value: "Modern style" },
    ]);
    expect(points[0].label).toBe("Unclear");
  });
});

describe("rules-only analysis", () => {
  it("handles the classic vague request", () => {
    const a = analyzeWithRules(sample("vague"));
    expect(status(a, "project_type")).toBe("Confirmed");
    expect(status(a, "style")).toBe("Unclear");
    expect(status(a, "deadline")).toBe("Unclear");
    expect(status(a, "pages")).toBe("Missing");
    expect(status(a, "features")).toBe("Missing");
    expect(status(a, "content")).toBe("Missing");
    expect(a.readiness).toMatchObject({ settled: 1, total: 7 });
    expect(a.questions.filter((q) => q.included).length).toBeLessThanOrEqual(7);
  });

  it("reads the bakery request", () => {
    const a = analyzeWithRules(sample("bakery"));
    for (const id of ["project_type", "purpose", "pages", "features", "content", "deadline", "budget", "acceptance"]) {
      expect(status(a, id), id).toBe("Confirmed");
    }
    expect(status(a, "style")).toBe("Unclear");
    const pages = a.brief.find((f) => f.decision === "pages")!.value;
    expect(pages).toMatch(/Home/);
    expect(pages).toMatch(/Menu/);
    expect(pages).toMatch(/Contact/);
  });

  it("treats hedged wording as Unclear", () => {
    const a = analyzeWithRules(sample("startup"));
    expect(status(a, "style")).toBe("Unclear");
    expect(status(a, "deadline")).toBe("Unclear");
    expect(status(a, "revisions")).toBe("Unclear");
    expect(status(a, "domain_hosting")).toBe("Confirmed");
  });

  it("does not invent anything for the trap request", () => {
    const a = analyzeWithRules(sample("trap"));
    for (const id of ["features", "pages", "budget", "deadline", "content"]) {
      expect(status(a, id), id).toBe("Unclear");
    }
  });

  it("puts only verified client words into the brief", () => {
    for (const s of SAMPLES) {
      const a = analyzeWithRules(s.text);
      for (const f of a.brief) {
        if (f.origin === "client") {
          expect(f.status).toBe("Confirmed");
          for (const q of f.quotes) expect(s.text).toContain(q);
        } else {
          expect(f.value).toBe("To be confirmed");
        }
      }
    }
  });

  it("skips negated features", () => {
    const a = analyzeWithRules("We need a website. No blog and no login please.");
    const features = a.points.filter((p) => p.decision === "features");
    expect(features).toHaveLength(0);
  });
});

describe("AI + rules merge", () => {
  it("keeps verified AI points and records rejected ones", () => {
    const text = sample("bakery");
    const a = assemble({
      text,
      mode: "ai+rules",
      aiCandidates: [
        { decision: "features", label: "Confirmed", quote: "place cake orders online", value: "Online cake orders" },
        { decision: "features", label: "Confirmed", quote: "loyalty points app", value: "Loyalty app" },
      ],
    });
    expect(a.points.some((p) => p.value === "Online cake orders")).toBe(true);
    expect(a.rejected.map((r) => r.value)).toContain("Loyalty app");
  });

  it("keeps separate page items when the AI quotes the whole list", () => {
    const text = sample("bakery");
    const a = assemble({
      text,
      mode: "ai+rules",
      aiCandidates: [
        { decision: "pages", label: "Confirmed", quote: "home page, menu, about us and contact page", value: "4 pages" },
      ],
    });
    const pages = a.brief.find((f) => f.decision === "pages")!.value;
    expect(pages).toBe("Home, Menu, About, Contact");
  });
});

describe("privacy mask", () => {
  it("masks emails and phone numbers and restores them", () => {
    const text = "Mail me at ravi@example.com or call +91 98765 43210.";
    const { masked, map } = maskText(text);
    expect(masked).not.toContain("ravi@example.com");
    expect(masked).not.toContain("98765");
    expect(unmask(masked, map)).toBe(text);
  });
});
