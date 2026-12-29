"use client";

import { decisionById } from "@/lib/decisionMap";
import { unmask, type MaskMap } from "@/lib/mask";
import type { DecisionStatus, Label, RejectedPoint } from "@/lib/types";
import { LabelBadge, OriginBadge, TierBadge } from "./ui";

const GROUPS: Array<{ label: Label; heading: string; help: string }> = [
  { label: "Confirmed", heading: "Confirmed", help: "The client said these clearly. Each one quotes their words." },
  { label: "Unclear", heading: "Unclear", help: "The client mentioned these, but vaguely. Ask before you assume." },
  { label: "Missing", heading: "Missing", help: "The client did not mention these. Every project needs them settled." },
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

  return (
    <div className="space-y-6">
      {GROUPS.map((g) => {
        const items = decisions.filter((d) => d.status === g.label);
        return (
          <section key={g.label} aria-labelledby={`grp-${g.label}`}>
            <div className="mb-2 flex items-center gap-2">
              <LabelBadge label={g.label} />
              <h3 id={`grp-${g.label}`} className="text-sm font-semibold text-slate-900">
                {g.heading} ({items.length})
              </h3>
            </div>
            <p className="mb-3 text-xs text-slate-500">{g.help}</p>
            {items.length === 0 && <p className="text-sm text-slate-400">None.</p>}
            <ul className="space-y-2">
              {items.map((d) => (
                <li key={d.id} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-900">{d.title}</span>
                    <TierBadge tier={d.tier} />
                  </div>
                  {d.status === "Missing" ? (
                    <p className="mt-1 text-sm text-slate-500">{decisionById(d.id).description}.</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {d.points
                        .filter((p) => (d.status === "Confirmed" ? p.label === "Confirmed" : true))
                        .map((p) => (
                          <li key={p.id} id={`card-${p.id}`}>
                            <button
                              type="button"
                              onClick={() => onSelect(p.id)}
                              className={`w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50 ${
                                activeId === p.id ? "bg-indigo-50 ring-2 ring-indigo-400" : ""
                              }`}
                            >
                              <span className="block text-slate-800">
                                <span className="font-mono text-[13px] text-slate-600">&ldquo;{um(p.quote)}&rdquo;</span>
                                {p.value && !p.value.startsWith("Vague:") && <span> → {um(p.value)}</span>}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-2">
                                <OriginBadge origin={p.source} />
                                {p.note && <span className="text-xs text-slate-500">{p.note}</span>}
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                  {d.status === "Confirmed" && d.points.some((p) => p.label === "Unclear") && (
                    <p className="mt-1 px-2 text-xs text-amber-800">
                      Also vague here:{" "}
                      {d.points
                        .filter((p) => p.label === "Unclear")
                        .map((p) => `"${um(p.quote)}"`)
                        .join(", ")}
                    </p>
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
