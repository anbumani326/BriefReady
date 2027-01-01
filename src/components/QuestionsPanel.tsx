"use client";

import { questionsAsChat, questionsAsEmail } from "@/lib/format";
import { unmask, type MaskMap } from "@/lib/mask";
import { MAX_QUESTIONS } from "@/lib/questions";
import type { Question } from "@/lib/types";
import { CopyButton, TierBadge } from "./ui";

export default function QuestionsPanel({
  questions,
  setQuestions,
  maskMap,
}: {
  questions: Question[];
  setQuestions: (q: Question[]) => void;
  maskMap: MaskMap;
}) {
  const um = (s: string) => unmask(s, maskMap);
  const count = questions.filter((q) => q.included).length;

  if (questions.length === 0) {
    return (
      <p className="rounded-lg bg-green-50 p-4 text-sm text-green-900">
        Every decision on the list is confirmed. No questions needed. Read the brief once more before you quote.
      </p>
    );
  }

  const update = (i: number, patch: Partial<Question>) =>
    setQuestions(questions.map((q, j) => (j === i ? { ...q, ...patch } : q)));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Questions for the client</h3>
          <p className="text-xs text-slate-500">
            Blockers first, then scope risks, then details. {count} selected (we suggest at most {MAX_QUESTIONS}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyButton getText={() => um(questionsAsChat(questions))} label="Copy as chat message" primary />
          <CopyButton getText={() => um(questionsAsEmail(questions))} label="Copy as email" />
        </div>
      </div>

      <ol className="space-y-2">
        {questions.map((q, i) => (
          <li key={q.id}>
            {i === MAX_QUESTIONS && (
              <p className="mb-2 mt-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Lower priority (not selected by default)
              </p>
            )}
            <div className={`rounded-lg border bg-white p-3 ${q.included ? "border-slate-200" : "border-dashed border-slate-400"}`}>
              <label className="mb-1.5 flex cursor-pointer flex-wrap items-center gap-2">
                <input
                  type="checkbox"
                  checked={q.included}
                  onChange={(e) => update(i, { included: e.target.checked })}
                  aria-label={`Include question ${i + 1}`}
                  className="h-6 w-6 accent-indigo-600"
                />
                <span className="text-xs font-semibold text-slate-600">#{i + 1}</span>
                <TierBadge tier={q.tier} />
                {!q.included && <span className="text-xs text-slate-600">Not included</span>}
              </label>
              <textarea
                value={um(q.text)}
                onChange={(e) => update(i, { text: e.target.value })}
                rows={2}
                aria-label={`Question ${i + 1}`}
                className="field-sizing-content min-h-14 w-full resize-y rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
              {q.options && q.options.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="text-xs text-slate-500">Choices offered:</span>
                  {q.options.map((o) => (
                    <span key={o} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                      {o}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
