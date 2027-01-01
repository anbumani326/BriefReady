"use client";

import { useMemo } from "react";
import { unmask, type MaskMap } from "@/lib/mask";
import type { Point } from "@/lib/types";

interface Segment {
  start: number;
  end: number;
  points: Point[];
}

/** Split the text at every highlight boundary so overlapping points render cleanly. */
function segmentsFor(text: string, points: Point[]): Segment[] {
  const cuts = new Set<number>([0, text.length]);
  for (const p of points) {
    cuts.add(p.start);
    cuts.add(p.end);
  }
  const sorted = [...cuts].filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b);
  const segs: Segment[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;
    segs.push({ start, end, points: points.filter((p) => p.start <= start && p.end >= end) });
  }
  return segs;
}

export default function SourcePane({
  text,
  points,
  maskMap,
  activeId,
  onSelect,
}: {
  text: string;
  points: Point[];
  maskMap: MaskMap;
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const segs = useMemo(() => segmentsFor(text, points), [text, points]);

  return (
    <div>
      <p className="whitespace-pre-wrap break-words text-[15px] leading-8 text-slate-800">
        {segs.map((s) => {
          const chunk = unmask(text.slice(s.start, s.end), maskMap);
          if (s.points.length === 0) return <span key={s.start}>{chunk}</span>;
          const unclear = s.points.some((p) => p.label === "Unclear");
          // The unclear reading decides the colour, so it is also the one a click opens.
          const ids = [...s.points].sort((a, b) => Number(b.label === "Unclear") - Number(a.label === "Unclear")).map((p) => p.id);
          const starts = s.points.some((p) => p.start === s.start);
          const active = activeId !== null && ids.includes(activeId);
          const title = s.points.map((p) => `${p.label}: ${unmask(p.value, maskMap)}`).join("\n");
          return (
            <mark
              key={s.start}
              role="button"
              tabIndex={0}
              data-pids={ids.join(" ")}
              title={title}
              aria-label={`${unclear ? "Unclear" : "Confirmed"}: ${chunk}`}
              onClick={() => onSelect(ids[0])}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(ids[0]);
                }
              }}
              className={`hl ${unclear ? "hl-unclear" : "hl-confirmed"} ${starts ? "hl-start" : ""} ${active ? "hl-active" : ""} text-inherit`}
            >
              {chunk}
            </mark>
          );
        })}
      </p>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="hl-key hl-confirmed hl-start">Confirmed</span> the client said it clearly
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="hl-key hl-unclear hl-start">Unclear</span> vague or hedged wording
        </span>
      </div>
    </div>
  );
}
