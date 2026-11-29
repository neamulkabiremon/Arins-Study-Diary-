"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  apiApplyRoutine,
  apiBrainDump,
  apiDeleteRoutine,
  apiListRoutines,
  apiUpsertRoutine,
  hasApiBaseUrl,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { PLAN_TEMPLATES, templateToDrafts } from "@/lib/plan-templates";
import { isLoggedIn } from "@/lib/session";
import type { ExtractedTaskDraft } from "@/lib/types";

type Routine = {
  id: string;
  name: string;
  tasks: Array<{
    title: string;
    tags: string[];
    firstFiveMinutes?: string | null;
    isFrog?: boolean;
  }>;
};

export function PlanBoosters() {
  const { setDraftTasks, mergeExtractedTasks, tomorrowDraft, demoMode } =
    useDiary();
  const [dump, setDump] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [routines, setRoutines] = useState<Routine[]>([]);

  const loadRoutines = useCallback(async () => {
    if (demoMode || !hasApiBaseUrl() || !isLoggedIn()) return;
    try {
      const res = await apiListRoutines();
      setRoutines(res.routines);
    } catch {
      /* ignore */
    }
  }, [demoMode]);

  useEffect(() => {
    void loadRoutines();
  }, [loadRoutines]);

  async function runBrainDump() {
    if (!dump.trim() || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      let tasks: ExtractedTaskDraft[];
      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        const res = await apiBrainDump(dump.trim());
        tasks = res.tasks;
        setStatus(res.notes || `Sorted into ${tasks.length} tasks`);
      } else {
        const lines = dump
          .split(/[\n;]+/)
          .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
          .filter(Boolean)
          .slice(0, 12);
        const stamp = Date.now();
        tasks = lines.map((title, i) => ({
          clientId: `dump-${stamp}-${i}`,
          title,
          tags: ["Personal"],
          isFrog: i === 0,
          firstFiveMinutes: "Start with two quiet minutes",
          uncertain: false,
        }));
        setStatus(`Sorted ${tasks.length} tasks locally`);
      }
      if (tomorrowDraft.tasks.length) mergeExtractedTasks(tasks);
      else setDraftTasks(tasks);
      setDump("");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Brain dump failed");
    } finally {
      setBusy(false);
    }
  }

  function applyTemplate(id: string) {
    const tpl = PLAN_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    const drafts = templateToDrafts(tpl);
    if (tomorrowDraft.tasks.length) mergeExtractedTasks(drafts);
    else setDraftTasks(drafts);
    setStatus(`Loaded “${tpl.name}” — edit, pick Frog, confirm`);
  }

  async function saveCurrentAsRoutine() {
    const tasks = tomorrowDraft.tasks;
    if (!tasks.length) {
      setStatus("Add tasks first, then save as a routine");
      return;
    }
    const name = window.prompt("Routine name?", "My weekday routine");
    if (!name?.trim()) return;
    if (demoMode || !hasApiBaseUrl() || !isLoggedIn()) {
      setStatus("Sign in on live mode to sync routines across devices");
      return;
    }
    setBusy(true);
    try {
      await apiUpsertRoutine({
        name: name.trim(),
        tasks: tasks.map((t) => ({
          title: t.title,
          tags: t.tags,
          firstFiveMinutes: t.firstFiveMinutes,
          isFrog: t.isFrog,
        })),
      });
      await loadRoutines();
      setStatus(`Saved routine “${name.trim()}”`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not save routine");
    } finally {
      setBusy(false);
    }
  }

  async function applyRoutine(id: string) {
    setBusy(true);
    setStatus(null);
    try {
      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        const res = await apiApplyRoutine({
          routineId: id,
          planDate: "tomorrow",
          merge: true,
        });
        setDraftTasks(res.drafts);
        setStatus("Routine loaded into tomorrow’s draft");
      } else {
        const r = routines.find((x) => x.id === id);
        if (!r) return;
        setDraftTasks(
          r.tasks.map((t, i) => ({
            clientId: `routine-${id}-${i}`,
            title: t.title,
            tags: t.tags as ExtractedTaskDraft["tags"],
            isFrog: Boolean(t.isFrog),
            firstFiveMinutes: t.firstFiveMinutes ?? null,
            uncertain: false,
          })),
        );
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Could not apply routine");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-4 py-3 shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
          Brain dump → tasks
        </p>
        <textarea
          value={dump}
          onChange={(e) => setDump(e.target.value)}
          rows={3}
          placeholder="Paste messy thoughts… AI (or local sort) turns them into tasks + a suggested Frog."
          className="mt-2 w-full resize-y rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm text-ink outline-none focus:border-lavender"
        />
        <Button
          className="mt-2 !py-2"
          disabled={busy || !dump.trim()}
          onClick={() => void runBrainDump()}
        >
          Sort into tasks
        </Button>
      </section>

      <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-4 py-3 shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
          Day templates
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PLAN_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => applyTemplate(t.id)}
              className="rounded-full bg-lavender-soft/80 px-3 py-1.5 text-xs font-bold text-lavender-deep transition hover:bg-lavender/20"
              title={t.blurb}
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-[1.25rem] border border-lavender-soft/80 bg-card px-4 py-3 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
            Routines
          </p>
          <button
            type="button"
            className="text-xs font-bold text-lavender-deep"
            disabled={busy}
            onClick={() => void saveCurrentAsRoutine()}
          >
            Save draft as routine
          </button>
        </div>
        {routines.length === 0 ? (
          <p className="mt-2 text-xs text-ink-muted">
            Save tonight&apos;s list once — reload it on busy mornings.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {routines.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-ivory px-3 py-2"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left text-sm font-semibold text-ink"
                  disabled={busy}
                  onClick={() => void applyRoutine(r.id)}
                >
                  {r.name}
                  <span className="ml-2 text-xs font-normal text-ink-muted">
                    {r.tasks.length} tasks
                  </span>
                </button>
                <button
                  type="button"
                  className="text-xs font-semibold text-ink-muted"
                  onClick={() =>
                    void apiDeleteRoutine(r.id).then(loadRoutines)
                  }
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {status ? (
        <p className="text-xs font-medium text-lavender-deep">{status}</p>
      ) : null}
    </div>
  );
}
