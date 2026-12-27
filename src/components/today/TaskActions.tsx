"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { changeStudyTask } from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import type { StudyTask } from "@/lib/types";
import { Button } from "@/components/ui/Button";

export function TaskActions({
  task,
  children,
}: {
  task: StudyTask;
  children: ReactNode;
}) {
  const { refreshLive, demoMode,todayPlan } = useDiary();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef([0, 0]);
  const held = useRef(false);
  const modal = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"actions" | "edit" | "delete">("actions");
  const [title, setTitle] = useState(task.title);
  const [successor,setSuccessor]=useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function cancel() {
    clearTimeout(timer.current);
  }
  useEffect(() => cancel, []);
  function open() {
    cancel();
    setMode("actions");
    setTitle(task.title);
    setError("");
    modal.current?.showModal();
  }
  async function save(patch: Parameters<typeof changeStudyTask>[1]) {
    setBusy(true);
    try {
      await changeStudyTask(task.id, patch);
      if("remove" in patch)window.dispatchEvent(new CustomEvent("frogo-removed",{detail:task.id}));
      await refreshLive();
      modal.current?.close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t update task.");
    } finally {
      setBusy(false);
    }
  }
  if (demoMode) return <>{children}</>;
  return (
    <>
      <div className="flex items-start gap-1">
        <div
          className="min-w-0 flex-1 select-none touch-pan-y [-webkit-touch-callout:none]"
          onPointerDown={(e) => {
            cancel();
            held.current = false;
            if (!e.isPrimary || e.button !== 0) return;
            start.current = [e.clientX, e.clientY];
            timer.current = setTimeout(() => {
              held.current = true;
              open();
            }, 500);
          }}
          onPointerMove={(e) => {
            if (
              Math.hypot(
                e.clientX - start.current[0]!,
                e.clientY - start.current[1]!,
              ) > 10
            )
              cancel();
          }}
          onPointerLeave={cancel}
          onPointerUp={cancel}
          onPointerCancel={cancel}
          onContextMenu={(e) => {
            e.preventDefault();
            held.current = true;
            open();
          }}
          onClickCapture={(e) => {
            if (held.current && e.detail !== 0) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {children}
        </div>
        <button
          type="button"
          aria-label={"Actions for " + task.title}
          onClick={open}
          className="min-h-11 min-w-11 rounded-xl text-lavender-deep hover:bg-lavender-soft"
        >
          •••
        </button>
      </div>
      <dialog
        ref={modal}
        aria-label="Task actions"
        className="m-auto w-[90%] max-w-sm rounded-3xl bg-card p-5 text-ink shadow-card backdrop:bg-black/40"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <h3 className="break-words font-display text-xl">{task.title}</h3>
          {mode === "actions" ? (
            <>
              <Button fullWidth onClick={() => setMode("edit")}>
                Edit task
              </Button>
              {!task.isFrog && (
                <Button
                  fullWidth
                  variant="secondary"
                  onClick={() => save({ isFrog: true })}
                >
                  Set as Frog
                </Button>
              )}
              <Button
                fullWidth
                variant="danger"
                onClick={() => setMode("delete")}
              >
                Delete task
              </Button>
            </>
          ) : mode === "edit" ? (
            <>
              <textarea
                aria-label="Task title and time"
                rows={3}
                maxLength={200}
                className="w-full rounded-xl border p-3 text-base"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Button
                fullWidth
                disabled={!title.trim()}
                onClick={() => save({ title: title.trim() })}
              >
                Save changes
              </Button>
            </>
          ) : (
            <>
              <p>Remove this task from today’s checklist?</p>
              {task.isFrog&&todayPlan&&todayPlan.tasks.length>1&&<label>Next Frog<select className="field" value={successor} onChange={e=>setSuccessor(e.target.value)}><option value="">First unfinished task</option>{todayPlan.tasks.filter(t=>t.id!==task.id).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
              <Button
                fullWidth
                variant="danger"
                onClick={() => save({ remove: true,successor })}
              >
                Confirm deletion
              </Button>
            </>
          )}
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <Button
            fullWidth
            variant="ghost"
            onClick={() => modal.current?.close()}
          >
            {busy ? "Saving…" : "Cancel"}
          </Button>
        </fieldset>
      </dialog>
    </>
  );
}
