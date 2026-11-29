"use client";

import { parseTaskStartMinutes } from "@/lib/task-time";
import type { StudyTask } from "@/lib/types";

function clockLabel(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const am = h < 12;
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${am ? "AM" : "PM"}`;
}

/** Surfaces the next open timed block — reduces decision friction. */
export function NextUpCard({
  tasks,
  firstName,
  role = "arin",
}: {
  tasks: StudyTask[];
  firstName: string;
  role?: "arin" | "emon";
}) {
  const open = tasks
    .filter((t) => !t.completed)
    .map((t) => ({ task: t, start: parseTaskStartMinutes(t.title) }))
    .filter((x) => x.start != null)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));

  const next = open[0];
  if (!next || next.start == null) return null;

  const remaining = tasks.filter((t) => !t.completed).length;

  return (
    <section className="rounded-[1.35rem] border border-lavender-mid/40 bg-card px-4 py-3.5 shadow-card">
      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-lavender">
        Next up · for {firstName}
      </p>
      <p className="mt-1.5 font-display text-lg leading-snug text-ink">
        {next.task.isFrog ? "🐸 " : ""}
        {next.task.title}
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        Around {clockLabel(next.start)}
        {remaining > 1 ? ` · ${remaining} left today` : ""}
      </p>
      <p className="mt-2 text-sm font-semibold text-lavender-deep">
        {role === "arin"
          ? "প্রথম পাঁচ মিনিট এখনই শুরু করবে?"
          : "Start the first five minutes now?"}
      </p>
    </section>
  );
}
