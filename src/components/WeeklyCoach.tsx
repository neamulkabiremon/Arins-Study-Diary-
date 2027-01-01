import { after } from "@/lib/practice";
import { events } from "@/lib/learning-week";
import { useEffect, useState } from "react";
export default function WeeklyCoach({
  owner,
  french,
  interview,
}: {
  owner: string;
  french?: boolean;
  interview?: boolean;
}) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh((x) => x + 1);
    window.addEventListener("practice-update", update);
    return () => window.removeEventListener("practice-update", update);
  }, []);
  const log = events(owner).filter((e) =>
    e.kind === "Interview" ? interview : french,
  );
  const recent = log.filter((e) => e.day >= after(-6));
  const days = new Set(recent.map((e) => e.day));
  return (
    <details className="rounded-2xl bg-white border p-4 space-y-3">
      <summary className="font-semibold">
        Your weekly review · {days.size}/7 active days
      </summary>
      <div className="flex gap-1">
        {Array.from({ length: 7 }, (_, i) => after(i - 6)).map((day) => (
          <div
            key={day}
            className={
              "flex-1 rounded-lg p-1 text-center " +
              (days.has(day) ? "bg-emerald-100" : "bg-slate-100")
            }
          >
            {day.slice(-2)}
            <br />
            {days.has(day) ? "✓" : "–"}
          </div>
        ))}
      </div>
      {(["French", "Voice", "Recall", "DELF", "Interview"] as const).map(
        (kind) => {
          if (!(kind === "Interview" ? interview : french)) return null;
          const rows = recent.filter((e) => e.kind === kind);
          const scores = rows.flatMap((e) =>
            e.percent === undefined ? [] : [e.percent],
          );
          const misses = new Map<string, number>();
          for (const e of rows)
            if ((e.percent ?? 100) < 80)
              misses.set(e.topic, (misses.get(e.topic) || 0) + 1);
          const weak = [...misses].sort((a, b) => b[1] - a[1])[0];
          const before = log.filter(
            (e) => e.day < after(-6) && e.kind === kind,
          ).length;
          if (!rows.length && !before) return null;
          return (
            <div key={kind}>
              <strong>
                {kind} · {rows.length} activities
              </strong>{" "}
              · {before} last week{" "}
              {scores.length > 0 &&
                " · " +
                  Math.round(
                    scores.reduce((s, v) => s + v, 0) / scores.length,
                  ) +
                  "% average"}
              {weak && (
                <p>
                  Revisit {weak[0]} · {weak[1]} below target.{" "}
                  {kind === "Interview"
                    ? "Give one example and record a shorter answer."
                    : kind === "Recall"
                      ? "Recall it aloud tomorrow before revealing the phrase."
                      : "Repeat the weakest section under time pressure."}
                </p>
              )}
            </div>
          );
        },
      )}
      <p>
        {!days.size
          ? "Complete a French lesson, review a phrase or grade an interview answer to start."
          : days.size < 4
            ? "Try three short sessions on separate days next week."
            : "Keep the rhythm. Try one session without hints."}
      </p>
      <small>
        Activity recorded on this device since the update. Scores are practice
        estimates.
      </small>
    </details>
  );
}
