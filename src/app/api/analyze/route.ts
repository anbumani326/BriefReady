import { NextResponse } from "next/server";
import { aiConfigFromEnv, extractWithAI } from "@/lib/ai";
import { analyzeWithRules, assemble } from "@/lib/pipeline";
import { AnalyzeRequestSchema } from "@/lib/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The AI may use up to 25 seconds before the rules take over.
export const maxDuration = 30;

// Best-effort rate limit: 20 requests per minute per IP (per server instance).
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  // Forget visitors who have been quiet for a minute, so the list cannot grow forever.
  if (hits.size > 500) {
    for (const [key, times] of hits) if (now - times[times.length - 1] > 60_000) hits.delete(key);
  }
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 20;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests. Please wait a minute and try again." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const text = parsed.data.text;

  const cfg = aiConfigFromEnv();
  if (!cfg) {
    return NextResponse.json(
      analyzeWithRules(text, "No AI key is set on this server, so the code rules did the whole analysis."),
    );
  }

  try {
    const ai = await extractWithAI(text, cfg);
    return NextResponse.json(
      assemble({ text, mode: "ai+rules", aiCandidates: ai.candidates, aiRejected: ai.rejected, model: ai.model }),
    );
  } catch (err) {
    console.error("AI extraction failed:", err);
    return NextResponse.json(
      analyzeWithRules(text, "The AI could not be reached just now, so the code rules did the whole analysis."),
    );
  }
}
