"use client";

import { useEffect, useState } from "react";
import { apiWeekDigest, hasApiBaseUrl } from "@/lib/api";

export function UsWeekDigest() {
  const [data, setData] = useState<Awaited<
    ReturnType<typeof apiWeekDigest>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasApiBaseUrl()) return;
    void apiWeekDigest()
      .then(setData)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load"),
      );
  }, []);

  if (!hasApiBaseUrl()) return null;
  if (error) {
    return (
      <p className="text-sm text-ink-muted" role="status">
        Week digest unavailable.
      </p>
    );
  }
  if (!data) {
    return <p className="text-sm text-ink-muted">Loading Us this week…</p>;
  }

  return (
    <section className="rounded-2xl bg-gradient-to-br from-lavender-soft/80 to-blush/40 px-5 py-4 ring-1 ring-lavender-soft">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-lavender-deep">
        Us this week
      </p>
      <h2 className="mt-1 font-display text-xl text-ink">
        Week of {data.weekStart}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {data.people.map((p) => (
          <div
            key={p.role + p.displayName}
            className="rounded-xl bg-card/90 px-3 py-3 shadow-card"
          >
            <p className="font-semibold text-ink">{p.displayName}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {p.weekDone}/{p.weekTotal} tasks · {p.weekStars}{" "}
              {p.weekStars === 1 ? "star" : "stars"} · streak {p.streak}
            </p>
            <p className="mt-1 text-xs text-lavender-deep">
              Date progress {p.monthProgressPct}% · {p.walletBalance} pts
              {p.dateEligible ? " · eligible" : ""}
            </p>
            {p.topTasks.length ? (
              <p className="mt-2 text-xs text-ink-muted">
                Wins: {p.topTasks.join(" · ")}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {data.safeToSpendTk != null ? (
        <p className="mt-3 text-sm text-ink">
          Safe to spend (you):{" "}
          <span className="font-bold text-lavender-deep">
            Tk {data.safeToSpendTk.toLocaleString()}
          </span>
        </p>
      ) : null}
      {data.photos.length ? (
        <p className="mt-2 text-xs text-ink-muted">
          {data.photos.length} notebook photo
          {data.photos.length === 1 ? "" : "s"} this week — open Memories.
        </p>
      ) : null}
    </section>
  );
}
