"use client";

import { useEffect, useState } from "react";
import { Frog } from "@/components/illustrations/Frog";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Tag";
import { apiFocus, hasApiBaseUrl } from "@/lib/api";
import { isLoggedIn } from "@/lib/session";
import type { StudyTask } from "@/lib/types";

const FOCUS_STORAGE_KEY = "arin-frog-focus-v1";

type StoredFocus = {
  taskId: string;
  endsAt: number;
};

function readStoredFocus(taskId: string): number | null {
  try {
    const raw = sessionStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredFocus;
    if (parsed.taskId !== taskId) return null;
    if (parsed.endsAt <= Date.now()) {
      sessionStorage.removeItem(FOCUS_STORAGE_KEY);
      return null;
    }
    return parsed.endsAt;
  } catch {
    return null;
  }
}

function writeStoredFocus(taskId: string, endsAt: number | null) {
  try {
    if (!endsAt) {
      sessionStorage.removeItem(FOCUS_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(
      FOCUS_STORAGE_KEY,
      JSON.stringify({ taskId, endsAt } satisfies StoredFocus),
    );
  } catch {
    /* ignore quota / private mode */
  }
}

export function FrogCard({
  task,
  onSetCompleted,
  moodHint,
}: {
  task: StudyTask | null;
  onSetCompleted: (id: string, completed: boolean) => void;
  moodHint?: string | null;
}) {
  const [focusEndsAt, setFocusEndsAt] = useState<number | null>(null);
  const [leftSec, setLeftSec] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!task) {
      setFocusEndsAt(null);
      return;
    }
    setFocusEndsAt(readStoredFocus(task.id));
  }, [task?.id]);

  useEffect(() => {
    if (!focusEndsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((focusEndsAt - Date.now()) / 1000));
      setLeftSec(left);
      if (left <= 0) {
        setFocusEndsAt(null);
        writeStoredFocus(task?.id ?? "", null);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [focusEndsAt, task?.id]);

  async function startFocus(minutes: 25 | 50) {
    if (!task || busy) return;
    setBusy(true);
    const ends = Date.now() + minutes * 60 * 1000;
    setFocusEndsAt(ends);
    writeStoredFocus(task.id, ends);
    try {
      if (hasApiBaseUrl() && isLoggedIn()) {
        await apiFocus({
          action: "start",
          taskId: task.id,
          taskTitle: task.title,
          minutes,
        });
      }
    } catch {
      /* local timer still runs */
    } finally {
      setBusy(false);
    }
  }

  async function clearFocus() {
    setFocusEndsAt(null);
    setLeftSec(0);
    writeStoredFocus(task?.id ?? "", null);
    try {
      if (hasApiBaseUrl() && isLoggedIn()) {
        await apiFocus({ action: "clear" });
      }
    } catch {
      /* ignore */
    }
  }

  if (!task) {
    return (
      <section
        aria-labelledby="frog-heading"
        className="rounded-[1.35rem] border border-lavender-mid/30 bg-gradient-to-br from-lavender-soft to-[#e4d7f2] p-5 shadow-soft sm:p-6"
      >
        <div className="mb-3 flex items-center gap-2.5">
          <Frog className="h-10 w-10" />
          <h2
            id="frog-heading"
            className="font-display text-lg text-lavender-deep"
          >
            Today&apos;s Frog
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-ink-muted">
          {moodHint ||
            "No Frog yet. Plan tomorrow and choose one hardest task to eat first."}
        </p>
      </section>
    );
  }

  const mm = String(Math.floor(leftSec / 60)).padStart(2, "0");
  const ss = String(leftSec % 60).padStart(2, "0");

  return (
    <section
      aria-labelledby="frog-heading"
      className="rounded-[1.5rem] border border-lavender-mid/30 bg-gradient-to-br from-[#efe6f8] via-lavender-soft to-[#e2d4f0] p-5 shadow-soft sm:p-7"
    >
      <div className="mb-4 flex items-center gap-2.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/70 shadow-card">
          <Frog className="h-9 w-9" />
        </span>
        <h2
          id="frog-heading"
          className="font-display text-lg text-lavender-deep"
        >
          Today&apos;s Frog
        </h2>
      </div>
      <p
        className={[
          "font-display text-2xl leading-snug text-ink sm:text-[1.7rem]",
          task.completed ? "line-through opacity-65" : "",
        ].join(" ")}
      >
        {task.title}
      </p>
      {task.tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {task.tags.map((tag) => (
            <Tag key={tag} tag={tag} />
          ))}
        </div>
      ) : null}
      {task.firstFiveMinutes ? (
        <p className="mt-4 rounded-2xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm leading-relaxed text-ink-muted backdrop-blur-sm">
          <span className="font-semibold text-lavender-deep">
            First 5 minutes:{" "}
          </span>
          {task.firstFiveMinutes}
        </p>
      ) : null}

      {!task.completed ? (
        <div className="mt-4 rounded-2xl bg-white/60 px-3 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
            Focus room
          </p>
          {focusEndsAt && leftSec > 0 ? (
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="font-display text-2xl tabular-nums text-ink">
                {mm}:{ss}
              </p>
              <Button variant="ghost" className="!py-2 !px-3" onClick={() => void clearFocus()}>
                End
              </Button>
            </div>
          ) : (
            <div className="mt-2 flex gap-2">
              <Button
                variant="secondary"
                className="flex-1 !py-2"
                disabled={busy}
                onClick={() => void startFocus(25)}
              >
                25 min
              </Button>
              <Button
                variant="secondary"
                className="flex-1 !py-2"
                disabled={busy}
                onClick={() => void startFocus(50)}
              >
                50 min
              </Button>
            </div>
          )}
        </div>
      ) : null}

      <Button
        className="mt-5 min-h-12 touch-manipulation"
        fullWidth
        variant={task.completed ? "secondary" : "primary"}
        onClick={() => {
          if (!task.completed) void clearFocus();
          onSetCompleted(task.id, !task.completed);
        }}
        aria-pressed={task.completed}
      >
        {task.completed ? (
          <>Undo complete</>
        ) : (
          <>
            <CheckIcon />
            Mark complete
          </>
        )}
      </Button>
    </section>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" aria-hidden>
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
