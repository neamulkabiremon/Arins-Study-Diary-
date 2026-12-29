"use client";
import { FocusButtons } from "./FocusRoom";
import { TaskActions } from "./TaskActions";
import Link from "next/link";
import { readExams } from "@/lib/exam";
import { sortTasksByStartTime } from "@/lib/task-time";
import { splitBlock } from "@/lib/schedule";
import type { StudyTask } from "@/lib/types";
export function minutes(title: string) {
  const { start, end } = splitBlock(title);
  if (!start || !end) return 0;
  const n = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  return (n(end) - n(start) + 1440) % 1440;
}
export function StudyStart({
  tasks,
  owner,
  date,
  done,
}: {
  tasks: StudyTask[];
  owner: string;
  date: string;
  done: (id: string, value: boolean) => void;
}) {
  const next = sortTasksByStartTime(tasks.filter((t) => !t.completed))[0];
  const exam = readExams(owner)
    .filter((e) => e.date >= date)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const remaining = tasks
    .filter(
      (t) => !t.completed && !/\b(sleep|break|rest|meal)\b/i.test(t.title),
    )
    .reduce((s, t) => s + minutes(t.title), 0);
  return (
    <>
      {exam && (
        <Link
          href="/exam"
          className="block text-sm font-semibold text-lavender-deep"
        >
          {exam.name} ·{" "}
          {Math.round((Date.parse(exam.date) - Date.parse(date)) / 86400000)}{" "}
          days to exam →
        </Link>
      )}
      {next && (
        <section className="panel space-y-2">
          <p className="text-sm font-semibold text-leaf">
            Up next{" "}
            {remaining > 0 && " · " + remaining + " min scheduled work left"}
          </p>
          <TaskActions task={next}>
            <h2 className="text-xl font-semibold break-words">{next.title}</h2>
          </TaskActions>
          <FocusButtons task={next} />
          <button className="tool" onClick={() => done(next.id, true)}>
            ✓ Done
          </button>
          <details>
            <summary className="tool">Study with Frog AI</summary>
            {[
              "Quiz me one question at a time",
              "Explain in Bangla",
              "Break into small steps",
              "Help me review mistakes",
            ].map((action) => (
              <Link
                key={action}
                className="tool block"
                href="/frog"
                onClick={() =>
                  sessionStorage.setItem(
                    "frogo:coach:" + owner,
                    action + " — " + next.title,
                  )
                }
              >
                {action}
              </Link>
            ))}
          </details>
        </section>
      )}
      {!next && (
        <Link className="panel block text-leaf" href="/tomorrow?day=tomorrow">
          All done · Review tomorrow →
        </Link>
      )}
    </>
  );
}
