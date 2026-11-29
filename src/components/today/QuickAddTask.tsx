"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useDiary } from "@/lib/diary-store";

export function QuickAddTask() {
  const { todayPlan, addQuickTask } = useDiary();
  const [title, setTitle] = useState("");
  const [startTime, setStartTime] = useState("");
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add task");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-3.5 py-3 shadow-card">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
        Quick add
      </p>
      <form onSubmit={(e) => void submit(e)} className="mt-2 space-y-2">
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            inputMode="text"
            placeholder="Time? 9:00–10:00"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-[9.5rem] rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink outline-none focus:border-lavender"
            aria-label="Optional time block"
          />
          <input
            type="text"
            required
            placeholder="Capture the hard thing in 5 seconds…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-w-[12rem] flex-1 rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink outline-none focus:border-lavender"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
            <input
              type="checkbox"
              checked={asFrog}
              onChange={(e) => setAsFrog(e.target.checked)}
              className="rounded border-lavender-mid"
            />
            Make this today&apos;s Frog
          </label>
          <Button
            type="submit"
            className="ml-auto !px-4 !py-2"
            disabled={busy || !title.trim()}
          >
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
        {error ? <p className="text-xs text-red-700">{error}</p> : null}
        {!todayPlan ? (
          <p className="text-[11px] text-ink-muted">
            No plan yet — adding a task creates today&apos;s list.
          </p>
        ) : null}
      </form>
    </section>
  );
}
