"use client";

import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import { parseTaskStartMinutes } from "@/lib/task-time";
import type { StudyTask } from "@/lib/types";

function clockLabel(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const am = h < 12;
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${am ? "AM" : "PM"}`;
}

function dhakaMinutesNow(): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(new Date());
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/** Next open timed block (Frog lives in FrogCard — skipped here to avoid double). */
export function NextUpCard({
  tasks,
  firstName,
  role = "arin",
  onSetCompleted,
}: {
  tasks: StudyTask[];
  firstName: string;
  role?: "arin" | "emon" | "member";
  onSetCompleted?: (id: string, completed: boolean) => void;
}) {
  const now = dhakaMinutesNow();

  const open = tasks
    .filter((t) => !t.completed && !t.isFrog)
    .map((t) => ({ task: t, start: parseTaskStartMinutes(t.title) }))
    .filter((x) => x.start != null)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));

  const next = open[0];
  if (!next || next.start == null) return null;

  const remaining = tasks.filter((t) => !t.completed).length;
  const start = next.start;
  const overdue = start < now - 15;
  const happening = start <= now && start >= now - 15;
  const label =
    overdue
      ? role === "arin"
        ? "সময় পার · এখনই"
        : "Overdue · do now"
      : happening
        ? role === "arin"
          ? "এখন চলছে"
          : "Happening now"
        : role === "arin"
          ? "পরবর্তী"
          : "Next up";

  return (
    <section
      className={[
        "rounded-[1.35rem] border px-4 py-3.5 shadow-card",
        overdue
          ? "border-action/35 bg-action-soft/70"
          : happening
            ? "border-leaf/40 bg-leaf-soft/60"
            : "border-lavender-mid/40 bg-card",
      ].join(" ")}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/80 shadow-card ring-1 ring-lavender-soft/70">
          <PipMascotGif size="sm" mood="work" />
        </span>
        <div className="min-w-0 flex-1">
      <p
        className={[
          "text-[11px] font-bold uppercase tracking-[0.12em]",
          overdue
            ? "text-action"
            : happening
              ? "text-leaf"
              : "text-lavender",
        ].join(" ")}
      >
        {label} · {start>now ? "in "+(start-now)+" min" : firstName}
      </p>
      <p className="mt-1.5 font-display text-lg leading-snug text-ink">
        {next.task.title}
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        Around {clockLabel(start)}
        {remaining > 1 ? ` · ${remaining} left today` : ""}
      </p>
      <p
        className={[
          "mt-2 text-sm font-semibold",
          overdue ? "text-action" : "text-lavender-deep",
        ].join(" ")}
      >
        {role === "arin"
          ? "প্রথম পাঁচ মিনিট এখনই শুরু করবে?"
          : "Start the first five minutes now?"}
      </p>
      {onSetCompleted ? (
        <Button
          className={[
            "mt-3 min-h-11 touch-manipulation",
            overdue
              ? "!bg-action hover:!bg-[#a84a3b] !text-white"
              : "",
          ].join(" ")}
          fullWidth
          variant={overdue ? "primary" : "secondary"}
          onClick={() => onSetCompleted(next.task.id, true)}
        >
          {role === "arin" ? "শেষ করেছি ✓" : "Mark done ✓"}
        </Button>
      ) : null}
        </div>
      </div>
    </section>
  );
}
