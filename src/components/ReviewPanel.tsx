"use client";

import { decisionById } from "@/lib/decisionMap";
import { unmask, type MaskMap } from "@/lib/mask";
import type { DecisionStatus, Label, Point, RejectedPoint } from "@/lib/types";
import { scrollTo } from "./scroll";
import { LabelBadge, OriginBadge, TierBadge } from "./ui";

const GROUPS: Array<{ label: Label; help: string }> = [
  { label: "Confirmed", help: "Each one quotes the client's words. A quote proves they wrote it, not that it was read correctly, so give each a quick check." },
  { label: "Unclear", help: "The client mentioned these, but vaguely. Ask before you assume." },
  { label: "Missing", help: "The client did not mention these. Every project needs them settled." },
];

export default function ReviewPanel({
  decisions,
  rejected,
  maskMap,
  activeId,
  onSelect,
}: {
  decisions: DecisionStatus[];
  rejected: RejectedPoint[];
  maskMap: MaskMap;
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const um = (s: string) => unmask(s, maskMap);

  const pointRow = (p: Point) => (
    <li key={p.id} id={`card-${p.id}`}>
      <button
        type="button"
        onClick={() => onSelect(p.id)}
        title="Show this in the original request"
        className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-left text-sm break-words hover:bg-slate-50 ${
          activeId === p.id ? "bg-indigo-50 ring-2 ring-indigo-400" : ""
        }`}
      >
        <span className="max-w-full min-w-0 text-slate-800">
          <span className="font-mono text-[13px] text-slate-700">&ldquo;{um(p.quote)}&rdquo;</span>
          {p.value && !p.value.startsWith("Vague:") && <span> → {um(p.value)}</span>}
        </span>
        <OriginBadge origin={p.source} />
        {p.note && <span className="text-xs text-slate-600">{p.note}</span>}
      </button>
    </li>
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <button
              key={g.label}
              type="button"
              aria-label={`${decisions.filter((d) => d.status === g.label).length} ${g.label}: go to this list`}
              onClick={() => scrollTo(document.getElementById(`grp-${g.label}`), "start")}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-900 ring-1 ring-slate-300 ring-inset hover:bg-slate-50"
            >
              {decisions.filter((d) => d.status === g.label).length} <LabelBadge label={g.label} />
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-600">
          <strong>Blocker</strong>: settle before work starts. <strong>Scope risk</strong>: can change the price or time.{" "}
          <strong>Detail</strong>: can wait.
        </p>
      </div>
      {GROUPS.map((g) => {
        const items = decisions.filter((d) => d.status === g.label);
        return (
          <section key={g.label} aria-labelledby={`grp-${g.label}`}>
            <h3 id={`grp-${g.label}`} className="mb-1.5 flex scroll-mt-16 items-center gap-2 text-sm font-semibold text-slate-900">
              <LabelBadge label={g.label} /> {items.length} {items.length === 1 ? "decision" : "decisions"}
            </h3>
            <p className="mb-3 text-xs text-slate-600">{g.help}</p>
            {items.length === 0 && <p className="text-sm text-slate-600">None.</p>}
            <ul className="space-y-2">
              {items.map((d) => (
                <li key={d.id} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900">{d.title}</span>
                    <TierBadge tier={d.tier} />
                  </div>
                  {d.status === "Missing" ? (
                    <p className="mt-1 text-sm text-slate-600">{decisionById(d.id).description}.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-0.5">
                      {d.points.filter((p) => d.status !== "Confirmed" || p.label === "Confirmed").map(pointRow)}
                    </ul>
                  )}
                  {d.status === "Confirmed" && d.points.some((p) => p.label === "Unclear") && (
                    <div className="mt-1.5 rounded-md bg-amber-50 px-1 py-1.5">
                      <p className="px-2 text-xs font-semibold text-amber-900">
                        <span aria-hidden>? </span>Also unclear here (not used in the brief):
                      </p>
                      <ul className="space-y-0.5">{d.points.filter((p) => p.label === "Unclear").map(pointRow)}</ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {rejected.length > 0 && (
        <details className="rounded-lg border border-slate-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
            Removed by the checks ({rejected.length})
          </summary>
          <p className="mt-2 text-xs text-slate-500">
            The AI suggested these, but they failed a check against the client&rsquo;s own words, so they were not
            allowed into the review or the brief.
          </p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {rejected.map((r, i) => (
              <li key={i} className="rounded bg-slate-50 px-2 py-1.5">
                <span className="text-slate-800">{um(r.value || r.quote)}</span>
                <span className="block text-xs text-slate-500">
                  Claimed quote: &ldquo;{um(r.quote)}&rdquo; · {r.reason}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
