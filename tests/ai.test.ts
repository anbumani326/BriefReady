import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractWithAI } from "@/lib/ai";
import { assemble } from "@/lib/pipeline";
import type { Candidate } from "@/lib/types";

const cfg = { apiKey: "test-key-123", baseUrl: "https://ai.example/v1", model: "test-model", timeoutMs: 25_000 };
const GOOD = '{"points":[{"decision":"style","label":"Unclear","quote":"modern","value":"modern"}]}';
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

/** Run the promise and the fake clock together. */
async function settle<T>(p: Promise<T>): Promise<T | Error> {
  const caught = p.catch((e: Error) => e);
  await vi.runAllTimersAsync();
  return caught;
}

describe("AI request", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks for low reasoning effort and sends no temperature", async () => {
    fetchMock.mockResolvedValueOnce(reply(GOOD));
    await settle(extractWithAI("Make it modern", cfg));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.reasoning_effort).toBe("low");
    expect(body).not.toHaveProperty("temperature");
  });

  it("tries once more when the provider is overloaded", async () => {
    fetchMock.mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(reply(GOOD));
    expect(await settle(extractWithAI("Make it modern", cfg))).toMatchObject({ model: "test-model" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps asking an overloaded provider, but only 4 times", async () => {
    const busy = () => new Response("busy", { status: 503 });
    fetchMock.mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(reply(GOOD));
    expect(await settle(extractWithAI("Make it modern", cfg))).toMatchObject({ model: "test-model" });
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => busy());
    expect(await settle(extractWithAI("Make it modern", cfg))).toBeInstanceOf(Error);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("stays within 25 seconds when an overloaded provider is also slow", async () => {
    fetchMock.mockImplementation(
      (_url, init: RequestInit) =>
        new Promise((ok, fail) => {
          setTimeout(() => ok(new Response("busy", { status: 503 })), 7_000);
          init.signal!.addEventListener("abort", () => fail(new Error("aborted")));
        }),
    );
    const start = Date.now();
    let gaveUpAfter = Infinity;
    const run = extractWithAI("Make it modern", cfg).finally(() => (gaveUpAfter = Date.now() - start));
    expect(await settle(run)).toBeInstanceOf(Error);
    expect(gaveUpAfter).toBeLessThanOrEqual(25_000);
  });

  it("keeps the readable points when the second reply is also broken", async () => {
    const broken = '{"points":[{"decision":"style","label":"Unclear","quote":"modern","value":"modern"},{"decision":"deadline",oops}]}';
    fetchMock.mockImplementation(async () => reply(broken));
    const r = await settle(extractWithAI("Make it modern", cfg));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((r as { candidates: unknown[] }).candidates).toHaveLength(1);
  });

  it("does not retry a refused request, and never puts the key in the error", async () => {
    fetchMock.mockResolvedValueOnce(new Response("bad key test-key-123", { status: 401 }));
    const err = (await settle(extractWithAI("Make it modern", cfg))) as Error;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(err.message).toContain("401");
    expect(err.message).not.toContain("test-key-123");
  });

  it("gives up after 25 seconds in total, not 25 per try", async () => {
    fetchMock.mockImplementation(
      (_url, init: RequestInit) =>
        new Promise((_ok, fail) => init.signal!.addEventListener("abort", () => fail(new Error("aborted")))),
    );
    const start = Date.now();
    expect(await settle(extractWithAI("Make it modern", cfg))).toBeInstanceOf(Error);
    expect(Date.now() - start).toBeLessThanOrEqual(25_000);
  });
});

describe("dishonest AI answers never reach the brief", () => {
  const run = (text: string, c: Candidate) => {
    const a = assemble({ text, mode: "ai+rules", aiCandidates: [c] });
    return { a, value: a.brief.find((f) => f.decision === c.decision)!.value };
  };

  it("keeps a hidden link whole, so it can be shown again", () => {
    const { a } = run("Make it look like [LINK_1].", { decision: "style", label: "Confirmed", quote: "look like [LINK_1]", value: "Look like [LINK_1]" });
    expect(a.points.filter((p) => p.source === "ai").map((p) => p.quote)).toEqual(["look like [LINK_1]"]);
  });

  it("does not accept a piece of our own placeholder as the client's words", () => {
    const { a, value } = run("We need a website. Write to [EMAIL_1].", { decision: "features", label: "Confirmed", quote: "Email", value: "Email" });
    expect(a.rejected).toHaveLength(1);
    expect(value).toBe("To be confirmed");
  });

  it("rejects an invented quote", () => {
    const { a, value } = run("We need a website.", { decision: "features", label: "Confirmed", quote: "loyalty app", value: "Loyalty app" });
    expect(a.rejected).toHaveLength(1);
    expect(value).toBe("To be confirmed");
  });

  it("rejects an invented summary attached to a real quote", () => {
    const { a, value } = run("We need a website.", { decision: "features", label: "Confirmed", quote: "We need a website", value: "Loyalty app with live chat" });
    expect(a.rejected[0].reason).toMatch(/does not match/);
    expect(value).toBe("To be confirmed");
  });

  it("uses the client's own words when the summary adds something", () => {
    const { value } = run("Please add a contact form.", { decision: "features", label: "Confirmed", quote: "contact form", value: "Contact form with CAPTCHA" });
    expect(value.toLowerCase()).toBe("contact form");
  });

  it("does not confirm something the client said they do not need", () => {
    const { value } = run("We need a website. No need for a blog.", { decision: "features", label: "Confirmed", quote: "blog", value: "Blog" });
    expect(value).toBe("To be confirmed");
  });

  it("does not let a summary drop the word 'not'", () => {
    const { value } = run("We do not have a logo.", { decision: "content", label: "Confirmed", quote: "We do not have a logo", value: "Client has a logo" });
    expect(value).not.toBe("Client has a logo");
  });
});
