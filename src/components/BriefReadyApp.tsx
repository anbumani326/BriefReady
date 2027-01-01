"use client";

import { useEffect, useRef, useState } from "react";
import { looksNotEnglish, NOT_ENGLISH_NOTE } from "@/lib/language";
import { maskCount, maskText, unmask, type MaskMap } from "@/lib/mask";
import { inputProblem, MAX_CHARS, requestAnalysis } from "@/lib/requestAnalysis";
import { SAMPLES } from "@/lib/samples";
import { loadSession, saveSession } from "@/lib/session";
import type { Analysis, BriefField, ChecklistItem, Question } from "@/lib/types";
import BriefEditor from "./BriefEditor";
import QuestionsPanel from "./QuestionsPanel";
import ReviewPanel from "./ReviewPanel";
import SourcePane from "./SourcePane";
import { scrollTo } from "./scroll";

type Tab = "review" | "brief" | "questions";
/** After this long, tell the user it is still working and what happens next. */
const SLOW_AFTER_MS = 10_000;

export default function BriefReadyApp() {
  const [input, setInput] = useState("");
  const [hideContacts, setHideContacts] = useState(true);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [maskMap, setMaskMap] = useState<MaskMap>({});
  const [fields, setFields] = useState<BriefField[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [tab, setTab] = useState<Tab>("review");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editing, setEditing] = useState(true);
  const [restored, setRestored] = useState(false);
  const running = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Restore the last session from this browser only.
  useEffect(() => {
    const s = loadSession();
    if (s) {
      setInput(s.input);
      setHideContacts(s.hideContacts);
      if (s.analysis) {
        setAnalysis(s.analysis);
        setMaskMap(s.maskMap);
        setFields(s.fields);
        setChecklist(s.checklist);
        setQuestions(s.questions);
        setEditing(false);
      }
    }
    setRestored(true);
  }, []);

  // Save only after restoring, so an empty page never overwrites the last session.
  useEffect(() => {
    if (restored) saveSession({ input, hideContacts, analysis, maskMap, fields, checklist, questions });
  }, [restored, input, hideContacts, analysis, maskMap, fields, checklist, questions]);

  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading]);

  async function analyse() {
    if (loading) return;
    const problem = inputProblem(input);
    setError(problem);
    if (problem) {
      inputRef.current?.focus();
      return;
    }

    const text = input.trim();
    const { masked, map } = hideContacts ? maskText(text) : { masked: text, map: {} };
    const run = new AbortController();
    running.current = run;
    setLoading(true);
    const outcome = await requestAnalysis(masked, { cancel: run.signal });
    if (outcome.kind === "cancelled") return;
    setLoading(false);
    if (outcome.kind === "error") {
      setError(outcome.message);
      return;
    }

    const result = outcome.analysis;
    setAnalysis(result);
    setMaskMap(map);
    setFields(result.brief);
    setChecklist(result.checklist);
    setQuestions(result.questions);
    setActiveId(null);
    setTab("review");
    setEditing(false);
    // On a phone the results sit below the request, so bring them into view.
    setTimeout(() => {
      const results = resultsRef.current;
      if (!results) return;
      results.focus({ preventScroll: true });
      const { top } = results.getBoundingClientRect();
      if (top < 0 || top > window.innerHeight / 3) scrollTo(results, "start");
    }, 50);
  }

  /** Change view and make sure its top is on screen, not hidden above. */
  function openTab(next: Tab, focusTab = false) {
    setTab(next);
    setTimeout(() => {
      if (focusTab) document.getElementById(`tab-${next}`)?.focus({ preventScroll: true });
      const panel = panelRef.current;
      const bar = panel?.previousElementSibling;
      if (panel && bar && panel.getBoundingClientRect().top < bar.getBoundingClientRect().bottom - 1) {
        scrollTo(panel, "start");
      }
    }, 0);
  }

  function onTabKey(e: React.KeyboardEvent) {
    const at = tabs.findIndex((t) => t.id === tab);
    const to =
      e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    openTab(tabs[(to + tabs.length) % tabs.length].id, true);
  }

  function selectPoint(id: string, from: "source" | "card") {
    setActiveId(id);
    if (from === "source") {
      setTab("review");
      setTimeout(() => {
        const el = document.getElementById(`card-${id}`);
        scrollTo(el, "center");
        el?.querySelector("button")?.focus({ preventScroll: true });
        el?.classList.add("flash");
        setTimeout(() => el?.classList.remove("flash"), 1200);
      }, 50);
    } else {
      const el = document.querySelector<HTMLElement>(`[data-pids~="${id}"]`);
      scrollTo(el, "center");
      el?.focus({ preventScroll: true });
    }
  }

  function startOver() {
    if (edited && !window.confirm("Start a new request? This clears the current brief, including your edits.")) return;
    running.current?.abort();
    setLoading(false);
    setAnalysis(null);
    setInput("");
    openInput();
  }

  function openInput() {
    setEditing(true);
    setError(null);
    setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      scrollTo(inputRef.current, "center");
    }, 50);
  }

  /** Leave the editor without analysing: the current result stays as it was. */
  function cancelEditing() {
    if (!analysis) return;
    running.current?.abort();
    setLoading(false);
    setInput(unmask(analysis.text, maskMap));
    setError(null);
    setEditing(false);
  }

  const length = input.trim().length;
  const tooLong = length > MAX_CHARS;
  const hidden = maskCount(maskMap);
  const edited =
    analysis !== null &&
    JSON.stringify([fields, checklist, questions]) !== JSON.stringify([analysis.brief, analysis.checklist, analysis.questions]);

  // The "more" words are left out on phones so all three tabs fit.
  const tabs: Array<{ id: Tab; label: string; more?: string; count?: number }> = [
    { id: "review", label: "1. Review" },
    { id: "brief", label: "2. Brief", more: " and checklist" },
    { id: "questions", label: "3. Questions", more: " for the client", count: questions.filter((q) => q.included).length },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Brief<span className="text-indigo-600">Ready</span>
          </h1>
          <p className="text-sm text-slate-600">
            Paste a client&rsquo;s project request. Get a brief that separates what they said from what they didn&rsquo;t.
          </p>
          {!analysis && (
            <a href="#how-it-works" className="inline-block py-1 text-sm font-semibold text-indigo-700 underline lg:hidden">
              How it works
            </a>
          )}
        </div>
        {analysis && (
          <button
            type="button"
            onClick={startOver}
            className="shrink-0 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-300 hover:bg-slate-50"
          >
            New request
          </button>
        )}
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* LEFT: input or the highlighted original */}
        <section aria-label="Client request" className="lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
            {editing || !analysis ? (
              <>
                <div className="mb-4">
                  <p id="samples-label" className="mb-2 text-sm font-semibold text-slate-900">
                    New here? Pick a sample, then press Analyse:
                  </p>
                  <div role="group" aria-labelledby="samples-label" className="flex flex-wrap gap-2">
                    {SAMPLES.map((s) => {
                      const chosen = input === s.text;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={chosen}
                          onClick={() => {
                            setInput(s.text);
                            setError(null);
                          }}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${
                            chosen
                              ? "bg-indigo-700 text-white ring-indigo-700"
                              : "bg-indigo-50 text-indigo-800 ring-indigo-200 hover:bg-indigo-100"
                          }`}
                        >
                          {chosen && <span aria-hidden>✓ </span>}
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label htmlFor="request" className="mb-2 block text-sm font-semibold text-slate-900">
                  Or paste your client&rsquo;s message
                </label>
                <textarea
                  ref={inputRef}
                  id="request"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  rows={6}
                  aria-describedby="request-length"
                  aria-invalid={tooLong}
                  placeholder="For example: Build a modern website quickly."
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-[15px] leading-relaxed placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                />
                <div
                  id="request-length"
                  className={`mt-1 text-right text-xs ${tooLong ? "font-semibold text-red-700" : "text-slate-500"}`}
                >
                  {length.toLocaleString("en-US")} / {MAX_CHARS.toLocaleString("en-US")}
                  {tooLong && " (too long)"}
                </div>

                <label className="mt-2 flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={hideContacts}
                    onChange={(e) => setHideContacts(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-indigo-600"
                  />
                  <span>
                    Hide emails, phone numbers and links before analysis
                    <span className="block text-xs text-slate-500">They are replaced in your browser and put back on screen.</span>
                  </span>
                </label>

                {looksNotEnglish(input) && (
                  <p role="status" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <span aria-hidden>⚠ </span>
                    {NOT_ENGLISH_NOTE}
                  </p>
                )}

                {error && (
                  <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
                    {error}
                  </p>
                )}

                {edited && (
                  <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <span aria-hidden>⚠ </span>Analysing again replaces the edits you made to the brief, checklist and questions.
                  </p>
                )}

                <button
                  type="button"
                  onClick={analyse}
                  aria-disabled={loading}
                  className={`mt-4 w-full rounded-lg px-4 py-3 text-base font-semibold text-white shadow-sm ${
                    loading ? "cursor-wait bg-indigo-500" : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  {loading ? "Analysing…" : "Analyse request"}
                </button>
                {analysis && (
                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="mt-2 w-full rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 ring-inset hover:bg-slate-50"
                  >
                    Cancel and keep the current result
                  </button>
                )}
                <p role="status" className={loading ? "mt-2 text-xs text-slate-700" : "sr-only"}>
                  {loading &&
                    (slow
                      ? "Still working. If the AI does not answer within 30 seconds, the code rules will finish the job."
                      : "This usually takes under 10 seconds.")}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  When AI is switched on, the text is sent to an AI provider (Google Gemini by default), which may keep or
                  review it. Leave out anything confidential. BriefReady does not store it. Your last session is kept in this browser only.
                </p>
              </>
            ) : (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">Original request</h2>
                  <button
                    type="button"
                    onClick={openInput}
                    className="py-1 text-sm font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
                  >
                    Edit and re-analyse
                  </button>
                </div>
                <p className="mb-2 text-xs text-slate-600">Click any highlight to see how it was read.</p>
                <SourcePane
                  text={analysis.text}
                  points={analysis.points}
                  maskMap={maskMap}
                  activeId={activeId}
                  onSelect={(id) => selectPoint(id, "source")}
                />
                {hidden > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    {hidden === 1 ? "1 private detail was" : `${hidden} private details were`} hidden before analysis.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* RIGHT: results */}
        <section ref={resultsRef} aria-label="Results" tabIndex={-1} className="scroll-mt-4 outline-none">
          {!analysis ? (
            <HowItWorks />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <Readiness analysis={analysis} />
              <ModeNote analysis={analysis} />
              {looksNotEnglish(analysis.text) && (
                <p className="border-b border-slate-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                  <span aria-hidden>⚠ </span>
                  {NOT_ENGLISH_NOTE}
                </p>
              )}
              <div role="tablist" aria-label="Result views" onKeyDown={onTabKey}
                className="sticky top-0 z-10 flex border-b border-slate-200 bg-white px-1 sm:gap-1 sm:px-3"
              >
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    id={`tab-${t.id}`}
                    aria-controls="result-panel"
                    role="tab"
                    type="button"
                    aria-selected={tab === t.id}
                    onClick={() => openTab(t.id)}
                    className={`-mb-px border-b-2 px-2.5 py-3 sm:px-3 text-sm font-semibold whitespace-nowrap ${
                      tab === t.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                    {t.more && <span className="hidden sm:inline">{t.more}</span>}
                    {t.count !== undefined && (
                      <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-700">{t.count}</span>
                    )}
                  </button>
                ))}
              </div>
              <div
                ref={panelRef}
                id="result-panel"
                role="tabpanel"
                aria-labelledby={`tab-${tab}`}
                className="scroll-mt-12 p-3 sm:p-4"
              >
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
                <span className="text-sm text-slate-600">
                  {tab === "questions" ? "Last step: copy the questions and send them to your client." : "Next step:"}
                </span>
                {tab === "review" && <NextButton onClick={() => openTab("brief", true)}>Check and edit the brief →</NextButton>}
                {tab === "brief" && <NextButton onClick={() => openTab("questions", true)}>Questions for the client →</NextButton>}
                {tab === "questions" && <NextButton onClick={() => openTab("review", true)}>← Back to the review</NextButton>}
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
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-800 ring-1 ring-indigo-200 ring-inset hover:bg-indigo-100"
    >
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
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-400"
        role="progressbar"
        aria-valuenow={settled}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label="Blocking decisions settled"
      >
        <div className={`h-full ${ready ? "bg-green-600" : "bg-amber-600"}`} style={{ width: `${pct}%` }} />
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
      {analysis.modeNote && <span role="status">{analysis.modeNote}</span>}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    ["Paste", "Pick a sample or paste the client's message, then press Analyse request."],
    ["Review", "See what is Confirmed, Unclear and Missing. Every point quotes the client's words."],
    ["Brief", "Edit the draft brief and deliverables checklist. Gaps stay as \"To be confirmed\"."],
    ["Ask", "Copy a short, ranked list of questions as a chat message or an email."],
  ];
  return (
    <div id="how-it-works" className="scroll-mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-4 sm:p-6">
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
