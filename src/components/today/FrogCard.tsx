"use client";
import { TaskActions } from "./TaskActions";

import { useEffect, useRef, useState } from "react";
import { FrogAiEntryButton } from "@/components/frog/FrogFloatingRoom";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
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
  const [dnd, setDnd] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const focusId = task?.id;
  useEffect(() => {
    if (!focusId) {
      setFocusEndsAt(null);
      return;
    }
    setFocusEndsAt(readStoredFocus(focusId));
  }, [focusId]);

  useEffect(() => {
    if (!focusEndsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((focusEndsAt - Date.now()) / 1000));
      setLeftSec(left);
      if (left <= 0) {
        setFocusEndsAt(null);
        writeStoredFocus(task?.id ?? "", null);
        setDnd(false);
        void wakeLockRef.current?.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [focusEndsAt, task?.id]);

  async function requestWakeLock() {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: {
          request: (
            type: "screen",
          ) => Promise<{ release: () => Promise<void> }>;
        };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      /* unsupported / denied */
    }
  }

  async function startFocus(minutes: 2 | 25 | 50, lockIn = false) {
    if (!task || busy) return;
    setBusy(true);
    const ends = Date.now() + minutes * 60 * 1000;
    setFocusEndsAt(ends);
    writeStoredFocus(task.id, ends);
    if (lockIn || minutes === 2) {
      setDnd(true);
      await requestWakeLock();
    }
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
    setDnd(false);
    writeStoredFocus(task?.id ?? "", null);
    void wakeLockRef.current?.release().catch(() => undefined);
    wakeLockRef.current = null;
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
          <PipMascotGif
            size="sm"
            mood={moodHint?.toLowerCase().includes("tired") ? "tired" : "wave"}
          />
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
  const startHint =
    task.firstFiveMinutes ||
    "Open it and do anything for two minutes — Pip is with you.";

  return (
    <>
      <section
        aria-labelledby="frog-heading"
        className="rounded-[1.5rem] border border-lavender-mid/30 bg-gradient-to-br from-[#efe6f8] via-lavender-soft to-[#e2d4f0] p-5 shadow-soft sm:p-7"
      >
        <div className="mb-4 flex items-center gap-2.5">
          <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white/70 shadow-card">
            <PipMascotGif size="sm" mood={task.completed ? "happy" : "work"} />
          </span>
          <h2
            id="frog-heading"
            className="font-display text-lg text-lavender-deep"
          >
            Today&apos;s Frog
          </h2>
        </div>
        <TaskActions task={task}>
          <p
            className={[
              "font-display text-2xl leading-snug text-ink sm:text-[1.7rem]",
              task.completed ? "line-through opacity-65" : "",
            ].join(" ")}
          >
            {task.title}
          </p>
        </TaskActions>
        {task.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {task.tags.map((tag) => (
              <Tag key={tag} tag={tag} />
            ))}
          </div>
        ) : null}
        {!task.completed ? (
          <p className="mt-4 rounded-2xl border border-white/70 bg-white/75 px-3.5 py-2.5 text-sm leading-relaxed text-ink-muted backdrop-blur-sm">
            <span className="font-semibold text-lavender-deep">
              Start in 2 minutes:{" "}
            </span>
            {startHint}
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
                <Button
                  variant="ghost"
                  className="!px-3 !py-2"
                  onClick={() => void clearFocus()}
                >
                  End
                </Button>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  className="flex-1 !py-2"
                  disabled={busy}
                  onClick={() => void startFocus(2, true)}
                >
                  Start 2 min
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 !py-2"
                  disabled={busy}
                  onClick={() => void startFocus(25, true)}
                >
                  25 min
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 !py-2"
                  disabled={busy}
                  onClick={() => void startFocus(50, true)}
                >
                  50 min
                </Button>
              </div>
            )}
            <p className="mt-2 text-[11px] text-ink-muted">
              Focus keeps the screen awake when your phone allows it — no guilt,
              just a quiet room with Pip.
            </p>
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

      {dnd && focusEndsAt && leftSec > 0 ? (
        <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#1a1424]/92 px-6 text-center text-white backdrop-blur-sm">
          <PipMascotGif
            size="lg"
            mood="work"
            media="video"
            className="!h-28 !w-28"
          />
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-lavender-soft">
            Focus · Pip is studying with you
          </p>
          <p className="mt-3 max-w-md font-display text-2xl leading-snug sm:text-3xl">
            {task.title}
          </p>
          <p className="mt-6 font-display text-5xl tabular-nums tracking-tight">
            {mm}:{ss}
          </p>
          <p className="mt-4 max-w-sm text-sm text-white/70">{startHint}</p>
          <div className="mt-8 flex flex-col items-center gap-3">
            <FrogAiEntryButton
              className="!border-white/30 !bg-white/15 !text-white hover:!bg-white/25"
              label="Ask Frog AI"
            />
            <Button variant="secondary" onClick={() => void clearFocus()}>
              Leave focus room
            </Button>
          </div>
        </div>
      ) : null}
    </>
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
