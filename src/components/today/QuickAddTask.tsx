"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useDiary } from "@/lib/diary-store";

/** Compact composer for the bottom of Today — not a hero card. */
export function QuickAddTask() {
  const { todayPlan, addQuickTask } = useDiary();
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [showTime, setShowTime] = useState(false);
  const [asFrog, setAsFrog] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await addQuickTask({
        title: trimmed,
        startTime: startTime.trim() || undefined,
        asFrog,
      });
      setTitle("");
      setStartTime("");
      setAsFrog(false);
      setShowTime(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add task");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Quick add task"
      className="border-t border-lavender-soft/70 pt-4"
    >
      <form onSubmit={(e) => void submit(e)} className="space-y-2.5">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Add to today
          </p>
          <button
            type="button"
            onClick={() => setShowTime((v) => !v)}
            className={[
              "rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
              showTime
                ? "bg-lavender-soft text-lavender-deep"
                : "text-ink-muted hover:bg-lavender-soft/60 hover:text-lavender-deep",
            ].join(" ")}
            aria-pressed={showTime}
          >
            {showTime ? "Hide time" : "+ Time"}
          </button>
        </div>

        <div className="flex min-w-0 gap-2">
          {showTime ? (
            <input
              type="text"
              inputMode="text"
              placeholder="9:00–10:00"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-[7.5rem] shrink-0 rounded-2xl border border-lavender-soft/90 bg-white/80 px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-muted/55 focus:border-lavender sm:text-sm"
              aria-label="Optional time block"
            />
          ) : null}
          <input
            type="text"
            required
            placeholder="Add a task…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-0 flex-1 rounded-2xl border border-lavender-soft/90 bg-white/80 px-3.5 py-2.5 text-base text-ink outline-none placeholder:text-ink-muted/55 focus:border-lavender sm:text-sm"
          />
          <Button
            type="submit"
            className="shrink-0 !rounded-2xl !px-4 !py-2.5"
            disabled={busy || !title.trim()}
          >
            {busy ? "…" : "Add"}
          </Button>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-muted">
          <input
            type="checkbox"
            checked={asFrog}
            onChange={(e) => setAsFrog(e.target.checked)}
            className="rounded border-lavender-mid"
          />
          Set as Frog
        </label>

        {error ? <p className="text-xs text-red-700">{error}</p> : null}
        {!todayPlan ? (
          <p className="text-[11px] text-ink-muted">
            First task creates today&apos;s plan.
          </p>
        ) : null}
      </form>
    </section>
  );
}
