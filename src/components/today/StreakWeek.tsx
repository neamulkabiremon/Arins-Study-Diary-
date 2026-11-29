"use client";

/** Duolingo-inspired week strip for Today. */
export function StreakWeek({ streak }: { streak: number }) {
  const days = ["মঙ্গ", "বুধ", "বৃহঃ", "শুক্র", "শনি", "রবি", "সোম"];
  const filled = Math.min(7, Math.max(0, streak));

  return (
    <section
      aria-label="Weekly streak"
      className="rounded-[1.35rem] border border-lavender-soft/80 bg-gradient-to-br from-[#fff8f1] via-card to-lavender-soft/40 px-4 py-3.5 shadow-card"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-lavender-deep">
          বর্তমান ধারাবাহিকতা
        </p>
        <p className="text-sm font-bold text-ink">
          🔥 {filled} day{filled === 1 ? "" : "s"}
        </p>
      </div>
      <ul className="grid grid-cols-7 gap-1.5">
        {days.map((d, i) => {
          const on = i < filled;
          return (
            <li key={d} className="flex flex-col items-center gap-1">
              <span
                className={[
                  "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition",
                  on
                    ? "bg-lavender text-white shadow-soft"
                    : "bg-lavender-soft/70 text-ink-muted",
                ].join(" ")}
              >
                {on ? "✓" : "·"}
              </span>
              <span className="text-[10px] font-semibold text-ink-muted">
                {d}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
