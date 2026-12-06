"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  celebrateHeadline,
  celebrateSubline,
  formatScoreDelta,
  type TaskCelebration,
} from "@/lib/task-celebrate";

/** Viewport toast via portal (avoids PageTransition transform breaking fixed). */
export function TaskCelebrateToast({
  celebration,
  onDismiss,
  firstName,
}: {
  celebration: TaskCelebration | null;
  onDismiss: () => void;
  firstName?: string | null;
}) {
  useEffect(() => {
    if (!celebration) return;
    const ms =
      celebration.milestone === "complete" || celebration.milestone === "frog"
        ? 5600
        : celebration.milestone === "halfway"
          ? 4500
          : 3200;
    const t = window.setTimeout(onDismiss, ms);
    return () => window.clearTimeout(t);
  }, [celebration, onDismiss]);

  if (!celebration || typeof document === "undefined") return null;

  const milestone = celebration.milestone;
  const delta = formatScoreDelta(celebration.delta);
  const who = firstName?.trim().split(/\s+/)[0] || null;
  const headline = celebrateHeadline(celebration);
  const personalHeadline =
    who && milestone !== "halfway"
      ? milestone === "complete"
        ? `${who}, you cleared the day ✨`
        : milestone === "frog"
          ? `${who}, Frog is proud 🐸💕`
          : headline
      : headline;

  const shell = (
    <div
      className="pointer-events-none fixed inset-x-0 top-[max(5.5rem,env(safe-area-inset-top))] z-[200] flex justify-center px-4 sm:top-24"
      role="status"
      aria-live="polite"
    >
      <div
        className={[
          "pointer-events-auto relative w-full max-w-[22rem] animate-celebrate-pop overflow-hidden rounded-[1.35rem] border px-4 py-3.5 shadow-soft backdrop-blur-md",
          milestone === "complete"
            ? "border-gold/50 bg-gradient-to-br from-gold-soft via-[#fff8ee] to-lavender-soft/60 text-ink"
            : milestone === "frog"
              ? "border-lavender-mid/55 bg-gradient-to-br from-lavender-soft via-white to-blush/40 text-lavender-deep"
              : milestone === "halfway"
                ? "border-leaf/40 bg-gradient-to-br from-leaf-soft via-white to-lavender-soft/40 text-leaf"
                : "border-lavender-soft/70 bg-gradient-to-br from-white via-ivory to-lavender-soft/50 text-ink",
        ].join(" ")}
      >
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={
              milestone === "complete" || milestone === "frog"
                ? "/mascot/pip-cheer.gif"
                : "/mascot/pip-hop.gif"
            }
            alt=""
            width={52}
            height={52}
            className="mt-0.5 h-12 w-12 shrink-0 object-contain drop-shadow-sm"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-display text-[1.05rem] font-bold leading-snug tracking-tight">
                {personalHeadline}
              </p>
              {celebration.delta !== 0 ? (
                <span
                  className={[
                    "shrink-0 rounded-full px-2.5 py-1 font-display text-base font-bold tabular-nums leading-none",
                    celebration.delta > 0
                      ? "bg-leaf/15 text-leaf"
                      : "bg-danger-soft text-danger",
                  ].join(" ")}
                  aria-label={`${delta} points`}
                >
                  {delta}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-sm font-medium leading-snug text-ink/80">
              {celebrateSubline(celebration)}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-lavender-deep ring-1 ring-lavender-soft/70">
                <span aria-hidden>✓</span>
                {celebration.completedCount}/{celebration.totalCount} done
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                Score {Math.round(celebration.scoreAfter)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(shell, document.body);
}
