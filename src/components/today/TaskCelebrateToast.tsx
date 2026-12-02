"use client";

import { useEffect } from "react";
import {
  celebrateHeadline,
  celebrateSubline,
  formatScoreDelta,
  type TaskCelebration,
} from "@/lib/task-celebrate";

/** Soft toast + pts burst when a task is marked complete (A+B+C). */
export function TaskCelebrateToast({
  celebration,
  onDismiss,
}: {
  celebration: TaskCelebration | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!celebration) return;
    const ms =
      celebration.milestone === "complete" || celebration.milestone === "frog"
        ? 5200
        : celebration.milestone === "halfway"
          ? 4200
          : 2800;
    const t = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(t);
  }, [celebration, onDismiss]);

  if (!celebration) return null;

  const big =
    celebration.milestone === "frog" ||
    celebration.milestone === "complete" ||
    celebration.milestone === "halfway";
  const delta = formatScoreDelta(celebration.delta);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[4.75rem] z-[60] flex justify-center px-4 lg:bottom-6"
      role="status"
      aria-live="polite"
    >
      <div
        className={[
          "pointer-events-auto relative w-full max-w-md animate-rise overflow-hidden rounded-2xl border px-4 py-3 shadow-soft backdrop-blur-md",
          celebration.milestone === "complete"
            ? "border-gold/40 bg-gold-soft/95 text-ink"
            : celebration.milestone === "frog"
              ? "border-lavender-mid/50 bg-lavender-soft/95 text-lavender-deep"
              : "border-leaf/30 bg-leaf-soft/95 text-leaf",
        ].join(" ")}
      >
        {celebration.delta !== 0 ? (
          <span
            className={[
              "absolute right-3 top-2 font-display tabular-nums tracking-tight",
              big ? "text-2xl" : "text-lg",
              celebration.delta > 0 ? "text-leaf" : "text-danger",
            ].join(" ")}
            aria-label={`${delta} points`}
          >
            {delta}
          </span>
        ) : null}
        <p className="pr-14 text-sm font-bold leading-snug">
          {celebrateHeadline(celebration)}
        </p>
        <p className="mt-1 pr-10 text-xs font-medium leading-snug opacity-90">
          {celebrateSubline(celebration)}
        </p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
          Score {Math.round(celebration.scoreAfter)} · {celebration.completedCount}/
          {celebration.totalCount}
        </p>
      </div>
    </div>
  );
}
