"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseTaskStartMinutes } from "@/lib/task-time";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
import { apiFocus } from "@/lib/api";
import { read, store, getPractice } from "@/lib/practice";
import type { StudyTask } from "@/lib/types";
type Run = {
  id: string;
  date: string;
  title: string;
  end: number;
  paused: number | null;
  length: number;
  note: string;
};
const remaining = (r: Run) =>
  r.paused ?? Math.max(0, Math.ceil((r.end - Date.now()) / 1000));
const timer = (n: number) =>
  Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
const launch = "frogo-start-session";
export function FocusButtons({ task }: { task: StudyTask }) {
  const { demoMode, todayPlan } = useDiary(),
    owner = demoMode ? "demo" : getSessionUser()?.id;
  const [note, show] = useState("");
  useEffect(() => {
    const refresh = () =>
      show(read<string>("practice:" + owner + ":notes:" + task.title, ""));
    refresh();
    window.addEventListener("practice-update", refresh);
    return () => window.removeEventListener("practice-update", refresh);
  }, [owner, task.title]);
  const now = new Date();
  const bd = (now.getUTCHours() * 60 + now.getUTCMinutes() + 360) % 1440;
  const fixed = todayPlan?.tasks
    .filter(
      (t) =>
        t.id !== task.id &&
        !t.completed &&
        /private|class|lesson|tutor|sleep|প্রাইভেট|ঘুম/i.test(t.title),
    )
    .map((t) => parseTaskStartMinutes(t.title))
    .filter((t): t is number => t !== null && t > bd)
    .sort((a, b) => a - b)[0];
  const choices = [2, 10, 25, 50].filter((n) => !fixed || n <= fixed - bd);
  return (
    <div className="my-2">
      {fixed && (
        <p className="text-sm text-leaf">
          {fixed - bd} min until the next scheduled lesson or rest
        </p>
      )}
      {note && <p className="break-words text-sm mb-2">Continue · {note}</p>}
      <div className="flex flex-wrap gap-1">
        {choices.map((n) => (
          <button
            key={n}
            className={
              n === 2
                ? "min-h-11 rounded-xl bg-lavender px-3 font-semibold text-white"
                : "tool"
            }
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent(launch, { detail: { task, n } }),
              )
            }
          >
            {n === 2 ? "Start " : ""}
            {n} min
          </button>
        ))}
      </div>
    </div>
  );
}
export function FocusRoom() {
  const { todayDate, todayPlan, hydrated, demoMode, setTaskCompleted } =
    useDiary();
  const owner = demoMode ? "demo" : getSessionUser()?.id;
  if (!owner || !hydrated) return null;
  return (
    <Room
      key={owner}
      owner={owner}
      date={todayDate}
      tasks={todayPlan?.tasks ?? []}
      complete={(id) => setTaskCompleted(id, true)}
    />
  );
}
function Room({
  owner,
  date,
  tasks,
  complete,
}: {
  owner: string;
  date: string;
  tasks: StudyTask[];
  complete: (id: string) => void;
}) {
  const key = "practice:" + owner + ":active";
  const [run, update] = useState<Run | null>(() => read(key, null)),
    [left, tick] = useState(() => (run ? remaining(run) : 0)),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const save = useCallback(
    (v: Run | null) => {
      update(v);
      tick(v ? remaining(v) : 0);
      setError(store(key, v) ? "" : "This device cannot save the timer.");
    },
    [key],
  );
  function clearPresence() {
    if (owner !== "demo"&&run?.id!=="partner-session") void apiFocus({ action: "clear" }).catch(() => {});
  }
  function finish(done: boolean) {
    if (!run) return;
    const { key: prefix, history } = getPractice(owner);
    const record = {
      date: run.date,
      title: run.title,
      seconds: run.length - remaining(run),
      finished: done,
      note: run.note,
    };
    if (!store(prefix + "history", [record, ...history].slice(0, 500))) {
      setError("Could not save session. Free device storage and retry.");
      return;
    }
    if (done) complete(run.id);
    setOpen(false);
    clearPresence();
    save(null);
  }
  useEffect(() => {
    const start = (event: Event) => {
      const { task, n,partnerEnd } = (
        event as CustomEvent<{ task: StudyTask; n: 2 | 10 | 25 | 50;partnerEnd?:number }>
      ).detail;
      if (run) {
        setOpen(true);
        return;
      }
      if(partnerEnd&&partnerEnd<=Date.now())return;
      save({
        title: task.title,
        date,
        id: task.id,
        end: partnerEnd??Date.now() + 60000 * n,
        length: partnerEnd?Math.ceil((partnerEnd-Date.now())/1000):60*n,
        paused: null,
        note: read("practice:" + owner + ":notes:" + task.title, ""),
      });
      setOpen(true);
      if (owner !== "demo" && n !== 10 && !partnerEnd)
        void apiFocus({
          action: "start",
          taskId: task.id,
          taskTitle: task.title,
          minutes: n,
        }).catch(() => {});
    };
    const changed = (e: StorageEvent) => {
      if (e.key === key) {
        const v = read<Run | null>(key, null);
        update(v);
        tick(v ? remaining(v) : 0);
        if (!v) setOpen(false);
      }
    };
    window.addEventListener(launch, start);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener(launch, start);
      window.removeEventListener("storage", changed);
    };
  }, [run, date, owner, key, save]);
  useEffect(() => {
    if (!run || run.paused !== null) return;
    function check() {
      const value = remaining(run!);
      tick(value);
      if (!value) clearInterval(id);
    }
    const id = setInterval(check, 500);
    check();
    return () => clearInterval(id);
  }, [run]);
  const running = !!run && run.paused === null && left > 0;
  const active = !!run;
  useEffect(() => {
    if (!open || !active) return;
    dialog.current?.showModal();
    let released = false;
    let lock: WakeLockSentinel | undefined;
    if (running)
      void navigator.wakeLock
        ?.request("screen")
        .then((x) => {
          if (released) void x.release();
          else lock = x;
        })
        .catch(() => {});
    return () => {
      released = true;
      void lock?.release();
    };
  }, [open, active, running]);
  if (!run) return null;
  const valid =
    run.date === date && tasks.some((t) => t.id === run.id && !t.completed);
  return (
    <>
      <button
        className="min-h-11 rounded-xl bg-lavender-soft px-2 text-sm font-semibold tabular-nums text-lavender-deep"
        onClick={() => setOpen(true)}
      >
        {run.paused !== null ? "Paused" : left ? "Focus" : "Review"}{" "}
        {timer(left)}
      </button>
      <dialog
        ref={dialog}
        onCancel={() => setOpen(false)}
        aria-label="Focus session"
        className="m-auto max-h-[92dvh] w-[94%] max-w-md overflow-y-auto rounded-3xl bg-card p-6 text-ink backdrop:bg-black/70"
      >
        <div className="flex items-center justify-between">
          <span>Focus session</span>
          <button
            className="tool"
            onClick={() => {
              dialog.current?.close();
              setOpen(false);
            }}
          >
            Minimize
          </button>
        </div>
        <h2 className="font-display text-center text-xl break-words">
          {run.title}
        </h2>
        <p className="my-6 text-center text-6xl tabular-nums">
          {left ? timer(left) : "Time’s up"}
        </p>
        <div className="flex justify-center gap-4">
          {left > 0 && (
            <button
              className="tool"
              onClick={() => {
                const paused = run.paused === null;
                if (paused) clearPresence();
                save({
                  ...run,
                  paused: paused ? remaining(run) : null,
                  end: Date.now() + left * 1000,
                });
              }}
            >
              {run.paused === null ? "Pause" : "Resume"}
            </button>
          )}
          <button
            className="tool"
            onClick={() =>
              save({
                ...run,
                length: run.length + 300,
                end: Math.max(Date.now(), run.end) + 300000,
                paused: run.paused === null ? null : left + 300,
              })
            }
          >
            +5 min
          </button>
        </div>
        <label className="block my-4">
          Where should we continue?
          <input
            className="field"
            placeholder="Page 34, question 8…"
            maxLength={180}
            value={run.note}
            onChange={(e) => {
              const note = e.target.value;
              store("practice:" + owner + ":notes:" + run.title, note);
              save({ ...run, note });
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {valid && (
          <button
            className="min-h-12 w-full rounded-xl bg-lavender text-white"
            onClick={() => finish(true)}
          >
            Finish task
          </button>
        )}
        <button className="tool w-full" onClick={() => finish(false)}>
          Save session &amp; stop
        </button>
      </dialog>
    </>
  );
}
