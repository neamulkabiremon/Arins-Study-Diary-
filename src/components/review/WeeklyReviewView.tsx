"use client";

import { useCallback, useEffect, useState } from "react";
import {DraftStep} from "@/components/DraftStep";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { apiExport, apiWeeklyReview, hasApiBaseUrl } from "@/lib/api";
import { formatDhakaLong, weekStartMonday, dhakaDateString } from "@/lib/dates";
import { useDiary } from "@/lib/diary-store";
import { isLoggedIn } from "@/lib/session";
import { downloadTextFile } from "@/lib/download";
import { buildDayIcs } from "@/lib/ics";

type Review = Awaited<ReturnType<typeof apiWeeklyReview>>;

export function WeeklyReviewView() {
  const { demoMode, todayPlan, todayDate } = useDiary();
  const [data, setData] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        const result=await apiWeeklyReview();if(!result?.totals||!Array.isArray(result.days)||!result.wins||!result.topAvoided)throw Error("Your week could not be loaded. Please retry.");setData(result);
      } else {
        const start = weekStartMonday(dhakaDateString());
        setData({
          weekStart: start,
          days: [],
          totals: { completed: todayPlan?.tasks.filter(t=>t.completed).length??0, total:todayPlan?.tasks.length??0, frogDone:todayPlan?.tasks.filter(t=>t.isFrog&&t.completed).length??0, frogTotal:todayPlan?.tasks.filter(t=>t.isFrog).length??0 },
          topAvoided: [],
          pattern:
            "Live mode shows your real week. Demo: finish days, then review here.",
          wins: todayPlan?.tasks.filter((t) => t.completed).map((t) => t.title) ?? [],
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load review");
    } finally {
      setLoading(false);
    }
  }, [demoMode, todayPlan]);

  useEffect(() => {
    void load();
  }, [load]);

  async function exportTasks() {
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setError("Sign in to export CSV");
      return;
    }
    const month = todayDate.slice(0, 7);
    const res = await apiExport("tasks", month);
    downloadTextFile(res.filename, res.csv, "text/csv");
  }

  function exportIcs() {
    if (!todayPlan?.tasks.length) {
      setError("No tasks today to put on a calendar");
      return;
    }
    const ics = buildDayIcs(todayDate, todayPlan.tasks);
    downloadTextFile(`plan-${todayDate}.ics`, ics, "text/calendar");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <h1 className="font-display text-[2rem] text-ink sm:text-4xl">
          Weekly review
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          What you finished, what you avoided, and next week&apos;s pattern —
          without shame.
        </p>
      </header>

      {loading ? (
        <p className="text-sm text-ink-muted">Loading your week…</p>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      {data ? (
        <>
          <section className="rounded-[1.35rem] border border-lavender-soft bg-card p-5 shadow-card">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
              Week of {formatDhakaLong(data.weekStart)}
            </p>
            <p className="mt-3 font-display text-3xl text-ink">
              {data.totals.completed}
              <span className="text-lg text-ink-muted">
                /{data.totals.total} tasks
              </span>
            </p>
            <p className="mt-1 text-sm text-ink-muted">
              Frogs finished {data.totals.frogDone}/{data.totals.frogTotal}
            </p>
            <p className="mt-4 rounded-2xl bg-lavender-soft/50 px-3.5 py-3 text-sm leading-relaxed text-ink">
              {data.pattern}
            </p>
          </section>

          {data.days.length>0&&<section className="panel"><h2 className="font-display text-lg">Study activity</h2><div className="grid grid-cols-7 gap-1">{data.days.map(d=><div key={d.date} className="text-center text-xs"><p>{new Date(d.date+"T12:00Z").toLocaleDateString("en",{weekday:"short",timeZone:"UTC"})}</p><div className={"rounded-lg py-3 "+(d.doneCount&&d.doneCount===d.taskCount?"bg-leaf text-white":d.doneCount?"bg-lavender-soft":"bg-ivory")}>{d.doneCount}/{d.taskCount}</div></div>)}</div>
<p className="mt-3">{data.days.filter(d=>d.studyStar).length} star days · {data.totals.frogDone} priorities finished</p></section>}
          <Link className="tool" href="/practice">See focus minutes, recall and garden →</Link>
          {data.wins.length > 0 ? (
            <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
                Wins
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
          {data.wins.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.topAvoided.length > 0 ? (
            <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
                Often postponed
              </p>
              <ul className="mt-2 space-y-1 text-sm text-ink">
                {data.topAvoided.map((a) => (
                  <li key={a.title}>
                    {a.title} <DraftStep title={"Spend 5 minutes on "+a.title} label="Try 5 minutes tomorrow"/>
                    <span className="text-ink-muted">×{a.count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-muted">
                Tip: make the top one tomorrow&apos;s Frog with a 2-minute start.
              </p>
            </section>
          ) : null}

          {data.days.length > 0 ? (
            <ul className="space-y-2">
              {data.days.map((d) => (
                <li
                  key={d.date}
                  className="flex items-center justify-between rounded-xl bg-ivory px-3 py-2 text-sm"
                >
                  <span className="font-semibold text-ink">
                    {formatDhakaLong(d.date)}
                  </span>
                  <span className="text-ink-muted">
                    {d.doneCount}/{d.taskCount}
                    {d.frogDone ? " · Frog ✓" : ""}
                    {d.studyStar ? " · Star" : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void exportTasks()}>
          Export tasks CSV
        </Button>
        <Button variant="secondary" onClick={exportIcs}>
          Download today .ics
        </Button>
        <Link
          href="/tomorrow?day=tomorrow"
          className="inline-flex items-center rounded-2xl bg-lavender px-4 py-3 text-sm font-bold text-white"
        >
          Plan next Frog
        </Link>
      </div>
    </div>
  );
}
