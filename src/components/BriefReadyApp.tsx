"use client";

import { useEffect, useRef, useState } from "react";
import { maskCount, maskText, type MaskMap } from "@/lib/mask";
import { analyzeWithRules } from "@/lib/pipeline";
import { SAMPLES } from "@/lib/samples";
import type { Analysis, BriefField, ChecklistItem, Question } from "@/lib/types";
import BriefEditor from "./BriefEditor";
import QuestionsPanel from "./QuestionsPanel";
import ReviewPanel from "./ReviewPanel";
import SourcePane from "./SourcePane";

type Tab = "review" | "brief" | "questions";
const STORAGE_KEY = "briefready:v1";
const MAX_CHARS = 5000;

interface Saved {
  input: string;
  hideContacts: boolean;
  analysis: Analysis | null;
  maskMap: MaskMap;
  fields: BriefField[];
  checklist: ChecklistItem[];
  questions: Question[];
}

export default function BriefReadyApp() {
  const [input, setInput] = useState("");
  const [hideContacts, setHideContacts] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [maskMap, setMaskMap] = useState<MaskMap>({});
  const [fields, setFields] = useState<BriefField[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [tab, setTab] = useState<Tab>("review");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editing, setEditing] = useState(true);
  const loaded = useRef(false);

  // Restore the last session from this browser only.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Saved;
        setInput(s.input ?? "");
        setHideContacts(s.hideContacts ?? true);
        if (s.analysis) {
          setAnalysis(s.analysis);
          setMaskMap(s.maskMap ?? {});
          setFields(s.fields ?? s.analysis.brief);
          setChecklist(s.checklist ?? s.analysis.checklist);
          setQuestions(s.questions ?? s.analysis.questions);
          setEditing(false);
        }
      }
    } catch {
      /* storage unavailable: start fresh */
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      const s: Saved = { input, hideContacts, analysis, maskMap, fields, checklist, questions };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  }, [input, hideContacts, analysis, maskMap, fields, checklist, questions]);

  async function analyse() {
    const text = input.trim();
    if (!text) {
      setError("Paste a project request first, or try one of the samples.");
      return;
    }
    if (text.length > MAX_CHARS) {
      setError(`Please keep the request under ${MAX_CHARS.toLocaleString()} characters.`);
      return;
    }
    setError(null);
    setLoading(true);
    const { masked, map } = hideContacts ? maskText(text) : { masked: text, map: {} };

    let result: Analysis;
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: masked }),
      });
      if (res.status === 400 || res.status === 429) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "The request could not be analysed.");
        setLoading(false);
        return;
      }
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      result = (await res.json()) as Analysis;
    } catch {
      result = analyzeWithRules(masked, "The server could not be reached, so your browser ran the code rules alone.");
    }

    setAnalysis(result);
    setMaskMap(map);
    setFields(result.brief);
    setChecklist(result.checklist);
    setQuestions(result.questions);
    setActiveId(null);
    setTab("review");
    setEditing(false);
    setLoading(false);
  }

  function selectPoint(id: string, from: "source" | "card") {
    setActiveId(id);
    if (from === "source") {
      setTab("review");
      setTimeout(() => {
        const el = document.getElementById(`card-${id}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.classList.add("flash");
        setTimeout(() => el?.classList.remove("flash"), 1200);
      }, 50);
    } else {
      const el = document.querySelector(`[data-pids~="${id}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function startOver() {
    setAnalysis(null);
    setInput("");
    setEditing(true);
    setError(null);
  }

  const tabs: Array<{ id: Tab; label: string; count?: number }> = analysis
    ? [
        { id: "review", label: "1. Review" },
        { id: "brief", label: "2. Brief and checklist" },
        { id: "questions", label: "3. Client questions", count: questions.filter((q) => q.included).length },
      ]
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Brief<span className="text-indigo-600">Ready</span>
          </h1>
          <p className="text-sm text-slate-600">
            Paste a client&rsquo;s project request. Get a brief that separates what they said from what they didn&rsquo;t.
          </p>
        </div>
        {analysis && (
          <button
            type="button"
            onClick={startOver}
            className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50"
          >
            New request
          </button>
        )}
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* LEFT: input or the highlighted original */}
        <section aria-label="Client request" className="lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            {editing || !analysis ? (
              <>
                <label htmlFor="request" className="mb-1 block text-sm font-semibold text-slate-900">
                  Client&rsquo;s request
                </label>
                <p className="mb-2 text-xs text-slate-500">Paste the message exactly as the client sent it.</p>
                <textarea
                  id="request"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  rows={9}
                  maxLength={MAX_CHARS}
                  placeholder="For example: Build a modern website quickly."
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-[15px] leading-relaxed focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                />
                <div className="mt-1 text-right text-xs text-slate-400">
                  {input.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                </div>

                <div className="mt-2">
                  <p className="mb-1.5 text-xs font-medium text-slate-600">Or try a sample:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setInput(s.text);
                          setError(null);
                        }}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-800"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={hideContacts}
                    onChange={(e) => setHideContacts(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-indigo-600"
                  />
                  <span>
                    Hide emails and phone numbers before analysis
                    <span className="block text-xs text-slate-500">They are replaced in your browser and put back on screen.</span>
                  </span>
                </label>

                {error && (
                  <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={analyse}
                  disabled={loading}
                  className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-70"
                >
                  {loading ? "Analysing… (usually under 20 seconds)" : "Analyse request"}
                </button>
                <p className="mt-2 text-xs text-slate-500">
                  The text is sent to an AI service for analysis and is not stored by BriefReady. Your last session is kept in
                  this browser only.
                </p>
              </>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">Original request</h2>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="text-xs font-semibold text-indigo-700 hover:underline"
                  >
                    Edit and re-analyse
                  </button>
                </div>
                <SourcePane
                  text={analysis.text}
                  points={analysis.points}
                  maskMap={maskMap}
                  activeId={activeId}
                  onSelect={(id) => selectPoint(id, "source")}
                />
                {maskCount(maskMap) > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    {maskCount(maskMap)} contact detail(s) were hidden before analysis.
                  </p>
                )}
                <p className="mt-3 text-xs text-slate-500">Click a highlight to see how it was read.</p>
              </>
            )}
          </div>
        </section>

        {/* RIGHT: results */}
        <section aria-label="Results">
          {!analysis ? (
            <HowItWorks />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <Readiness analysis={analysis} />
              <ModeNote analysis={analysis} />
              <div role="tablist" aria-label="Result views" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    role="tab"
                    type="button"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id)}
                    className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold whitespace-nowrap ${
                      tab === t.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {t.label}
                    {t.count !== undefined && (
                      <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{t.count}</span>
                    )}
                  </button>
                ))}
              </div>
              <div role="tabpanel" className="p-4">
                {tab === "review" && (
                  <ReviewPanel
                    decisions={analysis.decisions}
                    rejected={analysis.rejected}
                    maskMap={maskMap}
                    activeId={activeId}
                    onSelect={(id) => selectPoint(id, "card")}
                  />
                )}
                {tab === "brief" && (
                  <BriefEditor
                    request={analysis.text}
                    original={analysis.brief}
                    fields={fields}
                    setFields={setFields}
                    checklist={checklist}
                    setChecklist={setChecklist}
                    questions={questions}
                    maskMap={maskMap}
                  />
                )}
                {tab === "questions" && <QuestionsPanel questions={questions} setQuestions={setQuestions} maskMap={maskMap} />}
              </div>
              <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 px-4 py-3">
                <span className="text-xs text-slate-500">Next step:</span>
                {tab === "review" && <NextButton onClick={() => setTab("brief")}>Check and edit the brief →</NextButton>}
                {tab === "brief" && <NextButton onClick={() => setTab("questions")}>Copy questions for the client →</NextButton>}
                {tab === "questions" && <NextButton onClick={() => setTab("review")}>← Back to the review</NextButton>}
              </div>
            </div>
          )}
        </section>
      </div>

      <footer className="mt-10 border-t border-slate-200 pt-4 text-xs text-slate-500">
        BriefReady · CodePulse hackathon · Built by Anbumani M. An AI suggests points; code checks every quote against your text
        before anything is marked Confirmed. Always review the draft before sending it to a client.
      </footer>
    </div>
  );
}

function NextButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-sm font-semibold text-indigo-700 hover:underline">
      {children}
    </button>
  );
}

function Readiness({ analysis }: { analysis: Analysis }) {
  const { settled, total, openBlockers } = analysis.readiness;
  const ready = settled === total;
  const pct = Math.round((settled / total) * 100);
  return (
    <div className={`rounded-t-xl px-4 py-3 ${ready ? "bg-green-50" : "bg-amber-50"}`}>
      <p className="text-sm font-semibold text-slate-900">
        Ready to start?{" "}
        <span className={ready ? "text-green-800" : "text-amber-900"}>
          {ready ? "Yes" : "Not yet"}: {settled} of {total} blocking decisions settled
        </span>
      </p>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white"
        role="progressbar"
        aria-valuenow={settled}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label="Blocking decisions settled"
      >
        <div className={`h-full ${ready ? "bg-green-600" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
      </div>
      {!ready && <p className="mt-2 text-xs text-slate-700">Still open: {openBlockers.join(", ")}.</p>}
      {ready && <p className="mt-2 text-xs text-slate-700">Check the scope risks in the review before you quote.</p>}
    </div>
  );
}

function ModeNote({ analysis }: { analysis: Analysis }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2 text-xs text-slate-600">
      <span
        className={`rounded px-1.5 py-0.5 font-semibold ${analysis.mode === "ai+rules" ? "bg-sky-100 text-sky-800" : "bg-slate-200 text-slate-800"}`}
      >
        {analysis.mode === "ai+rules" ? `AI + code checks${analysis.model ? ` (${analysis.model})` : ""}` : "Code rules only"}
      </span>
      {analysis.modeNote && <span>{analysis.modeNote}</span>}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    ["Paste", "Paste the client's message, or try a sample."],
    ["Review", "See what is Confirmed, Unclear and Missing. Every point quotes the client's words."],
    ["Brief", "Edit the draft brief and deliverables checklist. Gaps stay as \"To be confirmed\"."],
    ["Ask", "Copy a short, ranked list of questions as a chat message or an email."],
  ];
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6">
      <h2 className="text-base font-semibold text-slate-900">How it works</h2>
      <ol className="mt-4 space-y-3">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
              {i + 1}
            </span>
            <span className="text-sm text-slate-700">
              <span className="font-semibold text-slate-900">{t}.</span> {d}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">Why you can trust it</p>
        <p className="mt-1">
          An AI may suggest points, but code decides. A point is Confirmed only if its quote is found in the request, and the
          brief is built only from Confirmed points. Missing items come from a fixed list of decisions every website project
          needs, not from the AI&rsquo;s imagination.
        </p>
      </div>
    </div>
  );
}
