"use client";
import { useState, useEffect, useRef } from "react";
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
  const [end, setEnd] = useState(0),
    [left, setLeft] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(n);
      if (!n) {
        setEnd(0);
        navigator.vibrate?.(60);
      }
    }, 300);
    return () => clearInterval(id);
  }, [end]);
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
          <h2 className="text-xl font-semibold break-words">{next.title}</h2>
          <div className="flex flex-wrap gap-2">
            {[2, 25, 50].map((n) => (
              <button
                key={n}
                className={
                  n === 2
                    ? "rounded-xl bg-lavender px-4 text-white min-h-11"
                    : "tool"
                }
                onClick={() => {
                  setLeft(n * 60);
                  setEnd(Date.now() + 60000 * n);
                  dialog.current?.showModal();
                }}
              >
                {n === 2 ? "Start " : ""}
                {n} min
              </button>
            ))}
            <button className="tool" onClick={() => done(next.id, true)}>
              ✓ Done
            </button>
          </div>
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
          <dialog
            className="m-auto w-[92%] max-w-md rounded-3xl bg-card p-8 text-center text-ink backdrop:bg-black/70"
            ref={dialog}
            onClose={() => setEnd(0)}
            aria-label="Focus session"
          >
            <h2 className="font-display text-xl">{next.title}</h2>
            <p className="my-8 text-6xl tabular-nums">
              {left
                ? Math.floor(left / 60) +
                  ":" +
                  String(left % 60).padStart(2, "0")
                : "Time’s up"}
            </p>
            <button
              className="tool"
              onClick={() => {
                dialog.current?.close();
                done(next.id, true);
              }}
            >
              Finish task
            </button>
            <button className="tool" onClick={() => dialog.current?.close()}>
              End session
            </button>
          </dialog>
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
