"use client";

import { useMemo } from "react";

const DAY_BN = ["রবি", "সোম", "মঙ্গ", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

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
    </section>
  );
}
