"use client";

import { clearSession } from "@/lib/session";

/** Last safety net: a friendly way out instead of a blank page. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center">
      <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
      <p className="mt-2 text-sm text-slate-700">
        Please try again, or start fresh if it keeps happening. Starting fresh clears the
        session saved in this browser.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Try again
        </button>
        <button
          type="button"
          onClick={() => {
            clearSession();
            window.location.reload();
          }}
          className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
        >
          Start fresh
        </button>
      </div>
    </main>
  );
}
