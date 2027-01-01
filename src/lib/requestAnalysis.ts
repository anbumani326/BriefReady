// Asks the server for an analysis, and always comes back with something useful.
// If the server is slow, down or sends nonsense, the same rules run right here.

import { isAnalysis } from "./session";
import { analyzeWithRules } from "./pipeline";
import type { Analysis } from "./types";

export const MAX_CHARS = 5000;
/** A little longer than the server's own 25-second AI limit. */
export const BROWSER_TIMEOUT_MS = 30_000;

export const FALLBACK_NOTES = {
  timeout: "The server took longer than 30 seconds, so your browser ran the code rules instead. You can analyse again to retry the AI.",
  offline: "The server could not be reached, so your browser ran the code rules instead. Check your internet connection to use the AI.",
  broken: "The server had a problem, so your browser ran the code rules instead. You can analyse again to retry the AI.",
};

export type AnalysisOutcome =
  | { kind: "done"; analysis: Analysis }
  /** The user must do something: shorten the text or wait a minute. */
  | { kind: "error"; message: string }
  | { kind: "cancelled" };

export function inputProblem(text: string): string | null {
  const length = text.trim().length;
  if (length === 0) return "Paste a project request first, or try one of the samples.";
  if (length > MAX_CHARS) {
    const over = length - MAX_CHARS;
    return `This request is ${over.toLocaleString("en-US")} character${over === 1 ? "" : "s"} too long. Please shorten it to ${MAX_CHARS.toLocaleString("en-US")} or fewer.`;
  }
  return null;
}

export async function requestAnalysis(
  text: string,
  { cancel, timeoutMs = BROWSER_TIMEOUT_MS }: { cancel?: AbortSignal; timeoutMs?: number } = {},
): Promise<AnalysisOutcome> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onCancel = () => controller.abort();
  cancel?.addEventListener("abort", onCancel);

  let note = FALLBACK_NOTES.offline;
  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    note = FALLBACK_NOTES.broken;
    // The timer also covers reading the reply, which can hang too.
    const body: unknown = await res.json().catch(() => null);
    if (controller.signal.aborted) throw new Error("aborted");
    if (res.status === 400 || res.status === 429) {
      const message = (body as { error?: unknown } | null)?.error;
      return { kind: "error", message: typeof message === "string" ? message : "The request could not be analysed. Please try again." };
    }
    if (res.ok && isAnalysis(body)) return { kind: "done", analysis: body };
  } catch {
    /* handled below */
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener("abort", onCancel);
  }

  if (cancel?.aborted) return { kind: "cancelled" };
  return { kind: "done", analysis: analyzeWithRules(text, timedOut ? FALLBACK_NOTES.timeout : note) };
}
