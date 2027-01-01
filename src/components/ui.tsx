"use client";

import { useState } from "react";
import { TIER_LABEL, type Tier } from "@/lib/decisionMap";
import type { Label } from "@/lib/types";

const LABEL_STYLE: Record<Label, { cls: string; icon: string }> = {
  Confirmed: { cls: "bg-green-100 text-green-800 ring-green-600/30", icon: "✓" },
  Unclear: { cls: "bg-amber-100 text-amber-900 ring-amber-600/30", icon: "?" },
  Missing: { cls: "bg-red-100 text-red-800 ring-red-600/30", icon: "✗" },
};

export function LabelBadge({ label }: { label: Label }) {
  const s = LABEL_STYLE[label];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${s.cls}`}>
      <span aria-hidden>{s.icon}</span>
      {label}
    </span>
  );
}

const TIER_STYLE: Record<Tier, string> = {
  blocker: "bg-slate-900 text-white",
  scope: "bg-slate-200 text-slate-800",
  detail: "bg-slate-100 text-slate-600",
};

export function TierBadge({ tier }: { tier: Tier }) {
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${TIER_STYLE[tier]}`}>{TIER_LABEL[tier]}</span>;
}

export function OriginBadge({ origin }: { origin: "client" | "tbc" | "user" | "rules" | "ai" }) {
  const map = {
    client: ["Client said", "bg-green-50 text-green-800"],
    tbc: ["To be confirmed", "bg-red-50 text-red-800"],
    user: ["Edited by you", "bg-indigo-50 text-indigo-800"],
    rules: ["Found by code rules", "bg-slate-100 text-slate-700"],
    ai: ["Found by AI, checked by code", "bg-sky-50 text-sky-800"],
  } as const;
  const [text, cls] = map[origin];
  return <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${cls}`}>{text}</span>;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({
  getText,
  label,
  primary = false,
}: {
  getText: () => string;
  label: string;
  primary?: boolean;
}) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const [manual, setManual] = useState<string | null>(null);
  return (
    <>
    <button
      type="button"
      onClick={async () => {
        const text = getText();
        const ok = await copyText(text);
        setManual(ok ? null : text);
        setState(ok ? "done" : "fail");
        setTimeout(() => setState("idle"), 1800);
      }}
      className={
        primary
          ? "rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
          : "rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
      }
    >
      {state === "done" ? "Copied ✓" : state === "fail" ? "Copy failed" : label}
    </button>
    <span role="status" className="sr-only">
      {state === "done" ? "Copied to the clipboard" : ""}
    </span>
    {manual !== null && (
      <label role="alert" className="block w-full text-sm text-slate-800">
        Your browser blocked copying. Click the text, then copy it yourself (Ctrl+C or Cmd+C):
        <textarea
          readOnly
          value={manual}
          rows={6}
          onFocus={(e) => e.target.select()}
          className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
        />
      </label>
    )}
    </>
  );
}
