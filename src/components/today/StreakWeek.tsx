"use client";

import { useMemo, useState } from "react";
import { apiStreakRepair, hasApiBaseUrl } from "@/lib/api";
import { isLoggedIn } from "@/lib/session";

const DAY_BN = ["রবি", "সোম", "মঙ্গ", "বুধ", "বৃহঃ", "শুক্র", "শনি"];
const COMEBACK_KEY = "arin-comeback-day";

function shiftIsoDate(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function weekdayIndexDhaka(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!, 6, 0, 0));
  return dt.getUTCDay();
}

/** Real last-7 Dhaka days — compact by default so Today stays action-first. */
export function StreakWeek({
  streak,
  todayDate,
  starDays = [],
  todayHasProgress = false,
  compact = false,
}: {
  streak: number;
  todayDate: string;
  starDays?: string[];
  todayHasProgress?: boolean;
  compact?: boolean;
}) {
  const [comebackMsg, setComebackMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => {
    const starred = new Set(starDays);
    return Array.from({ length: 7 }, (_, i) => {
      const date = shiftIsoDate(todayDate, i - 6);
      const isToday = date === todayDate;
      const on =
        starred.has(date) || (isToday && (todayHasProgress || streak > 0));
      return {
        date,
        label: DAY_BN[weekdayIndexDhaka(date)] ?? "·",
        on,
        isToday,
      };
    });
  }, [todayDate, starDays, todayHasProgress, streak]);

  async function claimComeback() {
    if (busy) return;
    setBusy(true);
    try {
      if (hasApiBaseUrl() && isLoggedIn()) {
        const res = await apiStreakRepair();
        setComebackMsg(res.message);
      } else {
        setComebackMsg(
          "Comeback day unlocked. Pick a tiny Frog — showing up counts.",
        );
      }
      try {
        localStorage.setItem(COMEBACK_KEY, todayDate);
      } catch {
        /* ignore */
      }
    } catch (err) {
      setComebackMsg(
        err instanceof Error ? err.message : "Could not start comeback",
      );
    } finally {
      setBusy(false);
    }
  }

  const showRepair = streak === 0 && !todayHasProgress;

  return (
    <section
      aria-label="Weekly streak"
      className={[
        "rounded-[1.2rem] border border-lavender-soft/80 bg-card/80",
        compact ? "px-3 py-2.5" : "px-4 py-3.5 shadow-card",
      ].join(" ")}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-lavender-deep">
          Last 7 days
        </p>
        <p className="text-xs font-bold text-ink">
          {streak > 0 ? `🔥 ${streak}-day` : "Build a streak"}
        </p>
      </div>
      <ul className="grid grid-cols-7 gap-1">
        {days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-0.5">
            <span
              className={[
                "flex items-center justify-center rounded-full text-[10px] font-bold transition",
                compact ? "h-6 w-6" : "h-8 w-8 text-xs",
                d.on
                  ? "bg-lavender text-white shadow-soft"
                  : "bg-lavender-soft/70 text-ink-muted",
                d.isToday ? "ring-2 ring-lavender-deep/35 ring-offset-1" : "",
              ].join(" ")}
              title={d.date}
            >
              {d.on ? "✓" : "·"}
            </span>
            {!compact ? (
              <span className="text-[10px] font-semibold text-ink-muted">
                {d.label}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {showRepair ? (
        <div className="mt-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void claimComeback()}
            className="text-[11px] font-bold text-lavender-deep underline-offset-2 hover:underline"
          >
            Missed a day? Start a comeback — no shame
          </button>
          {comebackMsg ? (
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
              {comebackMsg}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
