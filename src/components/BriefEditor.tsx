"use client";

import { useState } from "react";
import { briefToMarkdown } from "@/lib/format";
import { unmask, type MaskMap } from "@/lib/mask";
import type { BriefField, ChecklistItem, Question } from "@/lib/types";
import { CopyButton, LabelBadge, OriginBadge } from "./ui";

export default function BriefEditor({
  request,
  original,
  fields,
  setFields,
  checklist,
  setChecklist,
  questions,
  maskMap,
}: {
  request: string;
  original: BriefField[];
  fields: BriefField[];
  setFields: (f: BriefField[]) => void;
  checklist: ChecklistItem[];
  setChecklist: (c: ChecklistItem[]) => void;
  questions: Question[];
  maskMap: MaskMap;
}) {
  const um = (s: string) => unmask(s, maskMap);
  const [newItem, setNewItem] = useState("");

  const updateField = (i: number, value: string) => {
    const next = fields.map((f, j) => (j === i ? { ...f, value, origin: "user" as const } : f));
    setFields(next);
  };
  const revertField = (i: number) => {
    const orig = original[i];
    setFields(fields.map((f, j) => (j === i ? { ...orig } : f)));
  };

  const markdown = () =>
    um(
      briefToMarkdown({
        request,
        fields: fields.map((f) => ({ ...f, value: f.value })),
        checklist,
        questions,
      }),
    );

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Draft brief</h3>
            <p className="text-xs text-slate-500">
              Filled only from Confirmed points. Everything else says &ldquo;To be confirmed&rdquo;. Edit any line.
            </p>
          </div>
          <CopyButton getText={markdown} label="Copy brief (Markdown)" primary />
        </div>
        <ul className="space-y-3">
          {fields.map((f, i) => (
            <li key={f.decision} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <label htmlFor={`f-${f.decision}`} className="font-medium text-slate-900">
                  {f.title}
                </label>
                <LabelBadge label={f.status} />
                <OriginBadge origin={f.origin} />
                {f.origin === "user" && (
                  <button
                    type="button"
                    onClick={() => revertField(i)}
                    className="py-1 text-xs font-medium text-indigo-700 underline underline-offset-2 hover:text-indigo-900"
                  >
                    Undo my edit
                  </button>
                )}
              </div>
              <textarea
                id={`f-${f.decision}`}
                value={um(f.value)}
                onChange={(e) => updateField(i, e.target.value)}
                rows={Math.min(4, Math.max(1, Math.ceil(f.value.length / 60)))}
                className={`field-sizing-content w-full resize-y rounded-md border px-2.5 py-1.5 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none ${
                  f.value === "To be confirmed" ? "border-red-200 bg-red-50/40 italic text-red-900" : "border-slate-300"
                }`}
              />
              {f.quotes.length > 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  {f.status === "Confirmed" ? "Client said: " : "Vague wording: "}
                  {f.quotes.map((q) => `"${um(q)}"`).join(", ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-slate-900">Deliverables checklist</h3>
        <p className="mb-3 text-xs text-slate-500">Built from confirmed pages and features. Add anything agreed later.</p>
        {checklist.length === 0 && (
          <p className="mb-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
            No deliverables are confirmed yet. Ask the client the questions first.
          </p>
        )}
        <ul className="space-y-1.5">
          {checklist.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5">
              <input
                type="checkbox"
                checked={c.done}
                aria-label={`Done: ${um(c.text)}`}
                onChange={(e) => setChecklist(checklist.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))}
                className="h-6 w-6 shrink-0 accent-indigo-600"
              />
              <input
                type="text"
                value={um(c.text)}
                aria-label="Checklist item"
                onChange={(e) =>
                  setChecklist(checklist.map((x, j) => (j === i ? { ...x, text: e.target.value, origin: "user" } : x)))
                }
                className={`min-w-0 flex-1 rounded border-0 bg-transparent px-1 py-0.5 text-sm focus:ring-2 focus:ring-indigo-200 focus:outline-none ${
                  c.done ? "text-slate-500 line-through" : "text-slate-800"
                }`}
              />
              <OriginBadge origin={c.origin} />
              <button
                type="button"
                aria-label={`Remove ${um(c.text)}`}
                onClick={() => setChecklist(checklist.filter((_, j) => j !== i))}
                className="h-8 w-8 shrink-0 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const t = newItem.trim();
            if (!t) return;
            setChecklist([...checklist, { id: `u-${Date.now()}`, text: t, origin: "user", done: false }]);
            setNewItem("");
          }}
        >
          <input
            type="text"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            placeholder="Add a checklist item"
            aria-label="New checklist item"
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
          />
          <button type="submit" className="rounded-md bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700">
            Add
          </button>
        </form>
      </section>
    </div>
  );
}
