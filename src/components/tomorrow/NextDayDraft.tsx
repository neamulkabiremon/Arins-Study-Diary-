"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { apiConfirmPlan, getPlanSuggestion } from "@/lib/api";
import { formatDhakaLong } from "@/lib/dates";
import { useDiary } from "@/lib/diary-store";
import type { ExtractedTaskDraft } from "@/lib/types";

export function NextDayDraft() {
  const { tomorrowDate, tomorrowDraft, refreshLive } = useDiary();
  const [rows, setRows] = useState<ExtractedTaskDraft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [exam, setExam] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  if (saved || tomorrowDraft.confirmedPlan)
    return (
      <p role="status" className="text-sm text-lavender-deep">
        Tomorrow’s plan is confirmed for {formatDhakaLong(tomorrowDate)}.
      </p>
    );

  async function load() {
    setBusy(true);
    setError("");
    try {
      const result = await getPlanSuggestion();
      if (result.date !== tomorrowDate)
        throw new Error("The date changed. Refresh to plan tomorrow.");
      setExam(result.exam);
      setRows(result.tasks);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!rows?.length || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiConfirmPlan({
        planDate: tomorrowDate,
        draftOnly: true,
        tasks: rows.map((t) => ({ ...t, title: t.title.trim() })),
      });
      setSaved(true);
      await refreshLive();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save the plan.");
    } finally {
      setBusy(false);
    }
  }
  function add(title = "") {
    if (!rows) return;
    setRows([
      ...rows,
      {
        clientId: crypto.randomUUID(),
        title,
        tags: exam ? ["HSC"] : [],
        isFrog: !rows.length,
        uncertain: false,
      },
    ]);
  }
  const optional = "3:00 PM–4:00 PM · Private lesson";
  const nap = "2:00 PM–9:00 PM · Sleep";
  const titles = rows?.map((t) => t.title.trim().toLowerCase()) ?? [];
  const duplicate = new Set(titles).size !== titles.length;
  return (
    <section className="rounded-3xl border border-lavender-mid/50 bg-lavender-soft/30 p-4">
      <h2 className="font-display text-xl text-ink">Draft tomorrow’s plan</h2>
      <p className="my-2 text-sm text-ink-muted">
        {formatDhakaLong(tomorrowDate)} · Only saved when you confirm.
      </p>
      {!rows ? (
        <Button variant="secondary" fullWidth disabled={busy} onClick={load}>
          {busy ? "Loading…" : "Suggest tomorrow’s checklist"}
        </Button>
      ) : (
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <p className="text-sm">
            {exam
              ? "Exam routine · ICT private at 9 AM."
              : rows.length
                ? "Based on recent checklists."
                : "No recent tasks yet. Add your first one below."}{" "}
            Edit times and titles, then pick one Frog.
          </p>
          {exam && !rows.some((t) => t.title === optional) && (
            <Button
              variant="secondary"
              disabled={rows.length >= 30}
              onClick={() => add(optional)}
            >
              + 3–4 PM private lesson
            </Button>
          )}
          {rows.some((t) => t.title === optional) &&
            rows.some((t) => t.title === nap) && (
              <p role="alert">
                Adjust the sleep block to fit the afternoon lesson before
                confirming.
              </p>
            )}
          {rows.map((t, i) => (
            <div
              key={t.clientId}
              className="flex items-center gap-2 rounded-xl bg-white p-2"
            >
              <label className="flex min-w-10 flex-col items-center text-xs text-lavender-deep">
                <input
                  type="radio"
                  name="draft-frog"
                  checked={t.isFrog}
                  onChange={() =>
                    setRows(rows.map((r) => ({ ...r, isFrog: r === t })))
                  }
                  aria-label={"Set as Frog: " + t.title}
                />
                Frog
              </label>
              <textarea
                rows={2}
                maxLength={200}
                aria-label={"Tomorrow task " + (i + 1)}
                placeholder="Time and task"
                className="min-w-0 flex-1 rounded-lg p-1 text-base text-ink"
                value={t.title}
                onChange={(e) =>
                  setRows(
                    rows.map((r) =>
                      r === t ? { ...r, title: e.target.value } : r,
                    ),
                  )
                }
              />
              <button
                type="button"
                aria-label={"Remove " + t.title}
                className="p-2 text-red-700"
                onClick={() => {
                  const next = rows.filter((r) => r !== t);
                  setRows(
                    t.isFrog
                      ? next.map((r, j) => ({ ...r, isFrog: j === 0 }))
                      : next,
                  );
                }}
              >
                ✕
              </button>
            </div>
          ))}
          <div className="flex justify-between">
            <Button
              variant="ghost"
              disabled={rows.length >= 30}
              onClick={() => add()}
            >
              + Add task
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                if (window.confirm("Discard tomorrow’s draft?")) {
                  setRows(null);
                  setError("");
                }
              }}
            >
              Discard
            </Button>
          </div>
          {duplicate && (
            <p role="alert">Give each task a different title or time.</p>
          )}
          <Button
            fullWidth
            disabled={
              !rows.length ||
              duplicate ||
              titles.includes("") ||
              (rows.some((t) => t.title === optional) &&
                rows.some((t) => t.title === nap))
            }
            onClick={confirm}
          >
            {busy ? "Saving…" : "Confirm tomorrow’s plan"}
          </Button>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
