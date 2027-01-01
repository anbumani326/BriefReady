import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { looksNotEnglish } from "@/lib/language";
import { maskText, unmask } from "@/lib/mask";
import { SAMPLES } from "@/lib/samples";
import { CASES } from "./requests";
import { analyzeWithRules } from "@/lib/pipeline";
import { FALLBACK_NOTES, inputProblem, requestAnalysis } from "@/lib/requestAnalysis";
import { loadSession, parseSaved, saveSession } from "@/lib/session";

const TEXT = "Build a modern website quickly.";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("asking the server for an analysis", () => {
  const fetchMock = vi.fn();
  /** A server that never answers, but does react to being cancelled. */
  const hang = (_url: string, init: RequestInit) =>
    new Promise((_ok, fail) => init.signal!.addEventListener("abort", () => fail(new Error("aborted"))));

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("returns the server's analysis when all is well", async () => {
    fetchMock.mockResolvedValue(json(analyzeWithRules(TEXT, "from server")));
    expect(await requestAnalysis(TEXT)).toMatchObject({ kind: "done", analysis: { modeNote: "from server" } });
  });

  it("shows the server's message when there are too many requests", async () => {
    fetchMock.mockResolvedValue(json({ error: "Too many requests." }, 429));
    expect(await requestAnalysis(TEXT)).toEqual({ kind: "error", message: "Too many requests." });
  });

  it.each([
    ["the server is unreachable", () => Promise.reject(new TypeError("Failed to fetch")), FALLBACK_NOTES.offline],
    ["the server crashes", async () => new Response("oops", { status: 500 }), FALLBACK_NOTES.broken],
    ["a login page answers instead", async () => new Response("<html>"), FALLBACK_NOTES.broken],
    ["the reply has the wrong shape", async () => json({ points: "none" }), FALLBACK_NOTES.broken],
  ])("runs the rules in the browser when %s", async (_name, behaviour, note) => {
    fetchMock.mockImplementation(behaviour);
    expect(await requestAnalysis(TEXT)).toMatchObject({ kind: "done", analysis: { mode: "rules", modeNote: note } });
  });

  it("stops waiting after 30 seconds and says so", async () => {
    fetchMock.mockImplementation(hang);
    const outcome = requestAnalysis(TEXT);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await outcome).toMatchObject({ kind: "done", analysis: { mode: "rules", modeNote: FALLBACK_NOTES.timeout } });
  });

  it("returns nothing when the user starts over", async () => {
    fetchMock.mockImplementation(hang);
    const cancel = new AbortController();
    const outcome = requestAnalysis(TEXT, { cancel: cancel.signal });
    cancel.abort();
    expect(await outcome).toEqual({ kind: "cancelled" });
  });
});

describe("input checks", () => {
  it("explains empty and over-long text", () => {
    expect(inputProblem("  \n ")).toMatch(/Paste a project request/);
    expect(inputProblem("a".repeat(5000))).toBeNull();
    expect(inputProblem("a".repeat(5250))).toMatch(/250 characters too long/);
  });
});

describe("saved session", () => {
  afterEach(() => vi.unstubAllGlobals());
  const analysis = analyzeWithRules(TEXT);
  const saved = {
    input: TEXT, hideContacts: false, analysis, maskMap: {},
    fields: analysis.brief, checklist: analysis.checklist, questions: analysis.questions,
  };

  it("comes back exactly as it was saved", () => {
    expect(parseSaved(JSON.stringify(saved))).toEqual(JSON.parse(JSON.stringify(saved)));
  });

  it.each(["not json", "null", "[]", "42"])("ignores damaged data: %s", (raw) => {
    expect(parseSaved(raw)).toBeNull();
  });

  it("keeps the text but drops a damaged analysis", () => {
    const damaged = { ...saved, analysis: { ...analysis, brief: null } };
    expect(parseSaved(JSON.stringify(damaged))).toMatchObject({ input: TEXT, analysis: null, fields: [] });
  });

  it("survives a browser that blocks storage", () => {
    const blocked = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(loadSession()).toBeNull();
    expect(saveSession(saved)).toBe(false);
  });
});

describe("privacy mask leaves money and dates alone", () => {
  it.each(["Budget 30000 - 50000", "\u20B960000-75000", "10.02.2027 - 15.03.2027"])("%s", (text) => {
    expect(maskText(text).masked).toBe(text);
  });
  it.each(["98765-43210", "+91 98765 43210", "(044) 2345 6789"])("still hides %s", (text) => {
    expect(maskText(`Call ${text}`).masked).toBe("Call [PHONE_1]");
  });
});

describe("privacy mask hides links", () => {
  it.each(["https://my-shop.example/a?b=9876543210", "www.sweetcrumbs.in", "sweetcrumbs.co.in", "myshop.wordpress.com/about"])("%s", (link) => {
    const text = `See ${link}, thanks. Mail asha@example.com`;
    const { masked, map } = maskText(text);
    expect(masked).toBe("See [LINK_1], thanks. Mail [EMAIL_1]");
    expect(unmask(masked, map)).toBe(text);
  });
  it("leaves technology names and ordinary sentences alone", () => {
    const text = "Built with ASP.NET, Node.js or Vue.js. Budget is Rs.30,000. Finish by 10.02.2027.";
    expect(maskText(text).masked).toBe(text);
  });
  it.each(["We want a website, something like www.apple.com please.", "We need a website. Our current site is sweetcrumbs.in and we own the domain."])(
    "hiding the link does not change the decisions: %s",
    (text) => {
      const statuses = (s: string) => analyzeWithRules(s).decisions.map((d) => `${d.id}: ${d.status}`);
      expect(statuses(maskText(text).masked)).toEqual(statuses(text));
    },
  );
});

it("the privacy mask changes no decision in any test request", () => {
  const statuses = (s: string) => analyzeWithRules(s).decisions.map((d) => `${d.id}: ${d.status}`);
  for (const c of CASES) expect(statuses(maskText(c.text).masked), c.name).toEqual(statuses(c.text));
});

describe("English-only warning", () => {
  it.each([
    "मुझे अपनी दुकान के लिए एक वेबसाइट चाहिए",
    "எனக்கு ஒரு வலைத்தளம் வேண்டும்",
    "Mujhe apni dukaan ke liye website chahiye, budget 30000 hai",
    "Enakku oru website venum",
    "Necesitamos una pagina web para nuestra panadería",
  ])("warns: %s", (text) => expect(looksNotEnglish(text)).toBe(true));

  it("warns on the one mostly Hindi test request, and on no English one", () => {
    const texts = [...SAMPLES.map((s) => s.text), ...CASES.map((c) => c.text), "Bakery website, 5 pages, ₹30,000", "Café Müller site con menu"];
    expect(texts.filter(looksNotEnglish)).toEqual([expect.stringMatching(/^Bhai ek website chahiye/)]);
  });
});
