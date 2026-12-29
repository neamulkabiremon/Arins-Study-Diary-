"use client";
import {useStudyLanguage} from "@/lib/study-language";

import { minutes } from "@/components/today/StudyStart";
import { StudySync } from "@/components/StudySync";
import { readExams, examRows } from "@/lib/exam";
import { StudyTimeline } from "./StudyTimeline";
import Link from "next/link";
import { getPlanSuggestion } from "@/lib/api";
import { shorterBlock, mergeRows, validateRows } from "@/lib/schedule";
import type { DailyPlan } from "@/lib/types";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PlanBoosters } from "@/components/tomorrow/PlanBoosters";
import { PhotoUploader } from "@/components/tomorrow/PhotoUploader";
import { TaskDraftEditor } from "@/components/tomorrow/TaskDraftEditor";
import {
  apiConfirmPlan,
  apiExtract,
  apiGetPhoto,
  apiUpload,
  hasApiBaseUrl,
} from "@/lib/api";
import { cropNotebookFocus } from "@/lib/crop-notebook";
import { formatDhakaLong } from "@/lib/dates";
import { useDiary } from "@/lib/diary-store";
import { normalizeImageForAi } from "@/lib/normalize-image";
import { getSessionUser, isLoggedIn } from "@/lib/session";
import type { ExtractedTaskDraft } from "@/lib/types";

/** Demo-only fixtures — never used when live AI is on. */
function localExtractTasks(): ExtractedTaskDraft[] {
  return [
    {
      clientId: `extract-${Date.now()}-1`,
      title: "Solve 15 Chemistry MCQs (Ch. 4)",
      tags: ["HSC", "Medical"],
      isFrog: true,
      firstFiveMinutes: "Skim formulas for 5 minutes",
      uncertain: false,
      confidence: 0.9,
    },
    {
      clientId: `extract-${Date.now()}-2`,
      title: "Revise Biology chapter 3 notes",
      tags: ["HSC", "Medical"],
      isFrog: false,
      firstFiveMinutes: null,
      uncertain: false,
      confidence: 0.88,
    },
    {
      clientId: `extract-${Date.now()}-3`,
      title: "Chemistry short questions — set A?",
      tags: ["HSC"],
      isFrog: false,
      firstFiveMinutes: null,
      uncertain: true,
    },
  ];
}

async function dataUrlToFile(
  dataUrl: string,
  name = "notebook.jpg",
): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const type =
    blob.type ||
    (dataUrl.startsWith("data:image/png") ? "image/png" : "image/jpeg");
  return new File([blob], name, { type, lastModified: Date.now() });
}

/** File state is lost on refresh — rebuild from preview or saved photoPath. */
async function fileFromPreviewOrPath(opts: {
  file: File | null;
  previewUrl: string | null;
  photoPath: string | null;
  canFetchPath: boolean;
}): Promise<File | null> {
  if (opts.file) return opts.file;

  if (
    opts.previewUrl?.startsWith("data:") ||
    opts.previewUrl?.startsWith("blob:")
  ) {
    try {
      return await dataUrlToFile(opts.previewUrl);
    } catch {
      /* fall through */
    }
  }

  if (opts.canFetchPath && opts.photoPath) {
    const photo = await apiGetPhoto(opts.photoPath);
    if (photo.dataUrl) return dataUrlToFile(photo.dataUrl);
    if (photo.url) {
      const res = await fetch(photo.url);
      const blob = await res.blob();
      const ext = (photo.mimeType.split("/")[1] || "jpeg").replace(
        "jpeg",
        "jpg",
      );
      return new File([blob], `notebook.${ext}`, {
        type: photo.mimeType || blob.type || "image/jpeg",
      });
    }
  }

  return null;
}

type PlanTarget = "today" | "tomorrow";

type BufferState = {
  tasks: ExtractedTaskDraft[];
  revision: string | null;
  photo: string | null;
  exam?: boolean;
};
function initial(plan: DailyPlan | null): BufferState {
  return {
    revision: plan?.updatedAt ?? null,
    photo: plan?.photoPath ?? null,
    tasks:
      plan?.tasks.map((t) => ({
        clientId: t.id,
        remind: t.remind,
        title: t.title,
        tags: t.tags,
        isFrog: t.isFrog,
        firstFiveMinutes: t.firstFiveMinutes,
        uncertain: t.uncertain,
      })) ?? [],
  };
}
function DayEditor({
  plan,
  targetDate,
  tomorrow,
  suggest,
  copy,
}: {
  plan: DailyPlan | null;
  targetDate: string;
  tomorrow: boolean;
  suggest: boolean;
  copy: DailyPlan | null;
}) {
  const {
    demoMode,
    beginNotebookEdit,
    endNotebookEdit,
    confirmPlanForDate,
    refreshLive,
  } = useDiary();
  const owner = demoMode ? "demo" : getSessionUser()?.id;
  const key = "frogo:plan:" + owner + ":" + targetDate;
  const [draft, setDraft] = useState<BufferState>(() => {
    try {
      return (
        JSON.parse(
          localStorage.getItem(key) ?? sessionStorage.getItem(key) ?? "null",
        ) ?? initial(plan)
      );
    } catch {
      return initial(plan);
    }
  });
  const [dirty, setDirty] = useState(() => {
    try {
      return !!(localStorage.getItem(key) ?? sessionStorage.getItem(key));
    } catch {
      return false;
    }
  });
  const [saved, setSaved] = useState(false);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const [preview, setDraftPhoto] = useState<string | null>(
    draft.photo === plan?.photoPath ? (plan?.photoUrl ?? null) : null,
  );
  const [extracting, setExtracting] = useState(false);
  const [error, setExtractError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileRef = useRef<File | null>(null);

  const photoPath = draft.photo;
  const apiReady = !demoMode && hasApiBaseUrl();
  const useLiveApi = apiReady && isLoggedIn();
  const busy = extracting || uploadProgress !== null || confirming;
  const change = (fn: (v: BufferState) => BufferState) => {
    setDirty(true);
    setSaved(false);
    setDraft(fn);
  };
  const setPhotoPath = (photo: string | null) =>
    change((v) => ({ ...v, photo }));
  const setDraftTasks = (tasks: ExtractedTaskDraft[]) =>
    change((v) => ({ ...v, tasks }));
  function mergeExtractedTasks(rows: ExtractedTaskDraft[]) {
    change((v) => ({ ...v, tasks: mergeRows(v.tasks, rows) }));
  }
  useEffect(() => {
    if (!dirty) return;
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      sessionStorage.removeItem(key);
    } catch {
      setMemoryOnly(true);
    }
  }, [draft, dirty, key]);
  useEffect(() => {
    if (!dirty && !confirming) {
      setDraft(initial(plan));
      setDraftPhoto(plan?.photoUrl ?? null);
    }
  }, [plan, dirty, confirming]);
  useEffect(() => {
    let active = true;
    if (!preview && photoPath && useLiveApi)
      void apiGetPhoto(photoPath)
        .then((p) => {
          if (active) setDraftPhoto(p.dataUrl || p.url || null);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [photoPath, preview, useLiveApi]);
  function rememberFile(next: File | null) {
    fileRef.current = next;
  }

  async function runExtract(
    sourceFile: File | null,

    fallbackFile?: File | null,
  ) {
    setExtracting(true);
    setStatus(null);

    try {
      if (apiReady) {
        if (!isLoggedIn()) {
          setExtractError(
            "Sign in so AI can read your notebook photo. Demo fixtures are disabled.",
          );
          return;
        }

        const working =
          sourceFile ??
          fileRef.current ??
          (await fileFromPreviewOrPath({
            file: null,
            previewUrl: preview,
            photoPath,
            canFetchPath: useLiveApi,
          }));
        if (!working) {
          setExtractError("Add a notebook photo first, then retry extraction.");
          return;
        }
        rememberFile(working);

        let data = await apiExtract(working);
        const alt =
          fallbackFile && fallbackFile !== working && fallbackFile.size > 0
            ? fallbackFile
            : null;
        if (data.tasks.length === 0 && alt) {
          setStatus("Retrying with fuller photo…");
          data = await apiExtract(alt);
          if (data.tasks.length > 0) rememberFile(alt);
        }
        mergeExtractedTasks(data.tasks);
        setStatus(
          data.tasks.length > 0
            ? `✨ AI found ${data.tasks.length} tasks · Review, edit if needed, then Confirm plan.`
            : "No tasks found in the photo. Add tasks manually or retry.",
        );
        return;
      }

      await new Promise((r) => setTimeout(r, 400));
      mergeExtractedTasks(localExtractTasks());
      setStatus("✨ AI draft · Review before saving.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Extraction failed";
      setExtractError(msg);
      setStatus("AI could not read the photo. Edit manually or retry.");
    } finally {
      setExtracting(false);
      setUploadProgress(null);
    }
  }

  async function onFile(f: File, _preview: string) {
    beginNotebookEdit();
    setSaved(false);
    setUploadProgress(8);
    setStatus("Preparing photo…");
    setExtractError(null);

    // Show the picker preview immediately so iPhone never flashes blank
    // while HEIC convert / crop / upload run (and while focus refresh fires).
    setDraftPhoto(_preview);

    let working = f;
    let previewUrl = _preview;
    let uncropped: File | null = null;
    try {
      // HEIC/HEIF → high-quality JPEG before crop / Bedrock
      working = await normalizeImageForAi(f);
      uncropped = working;
      if (working !== f) {
        const next = URL.createObjectURL(working);
        if (_preview.startsWith("blob:")) URL.revokeObjectURL(_preview);
        previewUrl = next;
        setDraftPhoto(previewUrl);
      }
      setUploadProgress(12);
      setStatus("Finding notebook page…");
      try {
        const cropped = await cropNotebookFocus(working);
        working = cropped.file;
        if (previewUrl.startsWith("blob:") && previewUrl !== _preview) {
          URL.revokeObjectURL(previewUrl);
        }
        previewUrl = cropped.previewUrl;
        setDraftPhoto(previewUrl);
      } catch {
        // Keep normalized JPEG if crop fails
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not convert this photo. Try JPG or PNG.";
      setExtractError(msg);
      setUploadProgress(null);
      setStatus(null);
      endNotebookEdit();
      return;
    }

    rememberFile(working);
    setDraftPhoto(previewUrl);
    setUploadProgress(20);
    setStatus("Reading handwriting…");

    const id = window.setInterval(() => {
      setUploadProgress((p) => {
        if (p === null || p >= 90) {
          window.clearInterval(id);
          return p;
        }
        return p + 12;
      });
    }, 120);

    try {
      if (useLiveApi) {
        try {
          const uploaded = await apiUpload(
            working,
            targetDate,
            "notebook",
            true,
          );
          setPhotoPath(uploaded.path);
          // Keep local blob/data preview — refetching often blanks the UI on mobile
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Photo upload failed";
          setExtractError(
            `${msg} AI can still read this session’s file; confirm may miss the saved photo.`,
          );
        }
      }
      await runExtract(working, uncropped);
    } finally {
      window.clearInterval(id);
      setUploadProgress(null);
      endNotebookEdit();
    }
  }

  useEffect(() => {
    if (!tomorrow) {
      const sample = sessionStorage.getItem("frogo:sample");
      if (sample && !plan?.confirmed) {
        sessionStorage.removeItem("frogo:sample");
        change((v) => ({
          ...v,
          tasks: mergeRows(v.tasks, [
            {
              clientId: crypto.randomUUID(),
              title: sample.slice(0, 200),
              tags: ["HSC"],
              isFrog: true,
              uncertain: false,
            },
          ]),
        }));
        setStatus("Your sample is ready to edit. Confirm to add it to Today.");
      }
      return;
    }
    const pending = "frogo:ai:" + owner + ":" + targetDate;
    const step = "frogo:step:" + owner + ":" + targetDate;
    const raw = [pending, step].flatMap(
      (k) =>
        JSON.parse(sessionStorage.getItem(k) ?? "[]") as ExtractedTaskDraft[],
    );
    if (!raw.length) return;
    const proposals = raw;
    sessionStorage.removeItem(pending);
    sessionStorage.removeItem(step);
    change((v) => ({
      ...v,
      tasks: mergeRows(
        v.tasks,
        proposals.map((r) => ({ ...r, uncertain: false })),
      ),
    }));
    setStatus(
      "Suggestions added to this draft. Review times and Frog before confirming.",
    );
  }, [owner, targetDate, tomorrow, plan?.confirmed]);
  const rows = draft.tasks;
  const [capacity, setCapacity] = useState("");
  const timed = rows.filter(
    (t) =>
      !/(?:\b(?:sleep|break|meal|rest|dinner|lunch|breakfast)\b|ঘুম|বিরতি)/i.test(
        t.title,
      ),
  );
  const load = timed.reduce((sum, t) => sum + minutes(t.title), 0);
  const issue = validateRows(rows);
  const stale = dirty && (plan?.updatedAt ?? null) !== draft.revision;
  function discard() {
    if (
      dirty &&
      !window.confirm("Discard these edits and restore the saved plan?")
    )
      return;
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    setDirty(false);
    setDraft(initial(plan));
    setDraftPhoto(plan?.photoUrl ?? null);
    rememberFile(null);
    setStatus(null);
    setExtractError(null);
    setSaved(false);
  }
  async function suggestions() {
    setConfirming(true);
    setExtractError(null);
    try {
      const result = demoMode
        ? { date: targetDate, exam: false, tasks: initial(copy).tasks }
        : await getPlanSuggestion();
      if (result.date !== targetDate)
        throw new Error("The day changed. Refresh to continue.");
      const extra = examRows(readExams(owner ?? ""), targetDate);
      change((v) => ({
        ...v,
        exam: result.exam,
        tasks: mergeRows(v.tasks, [
          ...extra.filter((t) => !t.title.includes("Optional ·")),
          ...result.tasks,
          ...extra
            .filter((t) => t.title.includes("Optional ·"))
            .map((t) => ({ ...t, isFrog: false })),
        ]),
      }));
      setStatus(
        result.exam
          ? "Exam routine · ICT at 9 AM"
          : extra.length
            ? "Exam studio · Review weak chapters and lessons."
            : result.tasks.length
              ? "Suggestions from recent plans. Review before saving."
              : "Add your first task to start a routine.",
      );
    } catch (e) {
      setExtractError(
        e instanceof Error ? e.message : "Could not load suggestions.",
      );
    } finally {
      setConfirming(false);
    }
  }
  async function save() {
    if (busy || !rows.length || issue || stale) return;
    const removed =
      plan?.tasks.filter((t) => !rows.some((r) => r.clientId === t.id)) ?? [];
    if (
      removed.length &&
      !window.confirm(
        "Remove from " +
          targetDate +
          "?\n" +
          removed.map((t) => t.title).join("\n"),
      )
    )
      return;
    setConfirming(true);
    setExtractError(null);
    try {
      if (demoMode) confirmPlanForDate(targetDate, photoPath, rows);
      else {
        if (!useLiveApi || !owner || owner !== getSessionUser()?.id)
          throw new Error("Sign in again to save.");
        await apiConfirmPlan({
          planDate: targetDate,
          photoPath: photoPath ?? undefined,
          expectedRevision: draft.revision,
          draftOnly: tomorrow && !plan?.confirmed,
          tasks: rows,
        });
        await refreshLive();
      }
      try {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
      } catch {}
      setDirty(false);
      setSaved(true);
      setStatus(null);
    } catch (e) {
      setExtractError(
        e instanceof Error ? e.message : "Could not save. Retry.",
      );
      await refreshLive();
    } finally {
      setConfirming(false);
    }
  }
  const optional = "3:00 PM–4:00 PM · Private lesson";
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-semibold text-ink-muted">
          {formatDhakaLong(targetDate)} · Dhaka
        </span>
        {dirty && (
          <button className="tool" onClick={discard}>
            Discard edits
          </button>
        )}
      </div>
      {suggest && !plan?.confirmed && (
        <section
          id="suggest"
          className="scroll-mt-24 rounded-2xl bg-lavender-soft p-2"
        >
          <p className="mb-1 text-sm">
            Review before confirming. Today stays unchanged.
          </p>
          <Button variant="secondary" onClick={suggestions}>
            Suggest tomorrow’s checklist
          </Button>
          {draft.exam && !rows.some((t) => t.title === optional) && (
            <Button
              variant="ghost"
              onClick={() =>
                mergeExtractedTasks([
                  {
                    clientId: "lesson",
                    title: optional,
                    isFrog: false,
                    tags: ["HSC"],
                    uncertain: false,
                  },
                ])
              }
            >
              + 3–4 PM private lesson
            </Button>
          )}
        </section>
      )}
      {status && <p role="status">{status}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-3">
          {rows.length > 0 && (
            <details className="mb-2">
              <summary className="text-sm text-lavender-deep">
                Adjust my day
              </summary>
              <p className="text-sm">
                Choose a lighter time budget to preview shorter blocks. Confirm
                only after checking the changes.
              </p>
              {[15, 25, 45, 90].map((n) => (
                <button
                  className="tool"
                  key={n}
                  onClick={() => {
                    setCapacity(String(n));
                    const panel = document.getElementById(
                      "budget-" + targetDate,
                    ) as HTMLDetailsElement | null;
                    if (panel) {
                      panel.open = true;
                      panel.scrollIntoView({ block: "center" });
                    }
                  }}
                >
                  {n} min
                </button>
              ))}
            </details>
          )}
          <TaskDraftEditor tasks={rows} onChange={setDraftTasks} />
          {owner && (
            <StudySync
              owner={owner}
              resource={targetDate}
              value={dirty ? draft : null}
              apply={(v) => {
                setDraft((v as BufferState | null) ?? initial(plan));
                setDirty(!!v);
                setSaved(false);
                setDraftPhoto(null);
                if (!v) localStorage.removeItem(key);
              }}
            />
          )}
          {rows.length > 0 && (
            <details id={"budget-" + targetDate} className="panel">
              <summary>
                Time budget · {load} min booked ·{" "}
                {timed.filter((t) => !minutes(t.title)).length} untimed
              </summary>
              <label>
                Available work minutes
                <input
                  className="field"
                  type="number"
                  min={0}
                  max={1440}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                />
              </label>
              {capacity && (
                <p>
                  {load > Number(capacity)
                    ? "Over by " +
                      (load - Number(capacity)) +
                      " min. Shorten a study block or defer an optional task."
                    : "Remaining before untimed tasks: " +
                      (Number(capacity) - load) +
                      " min."}
                </p>
              )}
              <p className="text-sm">
                Includes timed lessons. Keep sleep and breaks free.
              </p>
              {capacity &&
                load > Number(capacity) &&
                timed.map((t) => {
                  if (
                    plan?.tasks.some(
                      (x) => x.id === t.clientId && x.completed,
                    ) ||
                    /private|tutor|lesson|class|coaching|exam|প্রাইভেট|ক্লাস/i.test(
                      t.title,
                    )
                  )
                    return null;
                  const title = shorterBlock(t.title, load - Number(capacity));
                  return title ? (
                    <button
                      className="tool text-left"
                      key={t.clientId}
                      onClick={() =>
                        setDraftTasks(
                          rows.map((row) =>
                            row === t ? { ...row, title } : row,
                          ),
                        )
                      }
                    >
                      Shorten to {title}
                    </button>
                  ) : null;
                })}
              {rows
                .filter(
                  (t) =>
                    t.title.includes("Optional ·") &&
                    !plan?.tasks.some(
                      (x) => x.id === t.clientId && x.completed,
                    ),
                )
                .map((t) => (
                  <button
                    className="tool"
                    key={t.clientId}
                    onClick={() =>
                      setDraftTasks(
                        mergeRows(
                          rows.filter((r) => r !== t),
                          [],
                        ),
                      )
                    }
                  >
                    Skip {t.title}
                  </button>
                ))}
            </details>
          )}
          {dirty && (
            <p className="text-sm text-ink-muted">
              {memoryOnly
                ? "Keep this page open. Local storage unavailable."
                : "Saved on device · Unconfirmed"}
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-3 lg:sticky lg:top-24">
          <details className="panel" open={!!preview || !!uploadProgress}>
            <summary>Scan a notebook</summary>
            <p className="mb-1 text-sm">
              Uploads the photo for AI extraction. New tasks merge with your
              edits.
            </p>
            <PhotoUploader
              previewUrl={preview}
              extracting={extracting}
              progress={uploadProgress}
              confirmed={saved}
              onFile={(f, p) => void onFile(f, p)}
              onClear={() => {
                rememberFile(null);
                setDraftPhoto(null);
                setPhotoPath(plan?.photoPath ?? null);
                setExtractError(null);
              }}
              onRetryExtract={() => void runExtract(fileRef.current)}
            />
          </details>
          <details className="panel">
            <summary>Notes, templates &amp; routines</summary>
            <PlanBoosters rows={rows} add={mergeExtractedTasks} />
          </details>
          {copy?.tasks.length ? (
            <button
              className="tool"
              onClick={() => mergeExtractedTasks(initial(copy).tasks)}
            >
              + Copy today’s tasks
            </button>
          ) : null}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {saved && !dirty ? (
        <div role="status" className="panel">
          Confirmed for {formatDhakaLong(targetDate)} · {rows.length}{" "}
          {rows.length === 1 ? "task" : "tasks"}.{" "}
          <Link className="underline" href="/today">
            Open Today
          </Link>
        </div>
      ) : (
        <div
          className={
            (dirty && rows.length ? "sticky " : "") +
            "bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 rounded-2xl bg-ivory/95 py-2 lg:bottom-2"
          }
        >
          {(issue || stale) && (
            <p className="mb-2 text-sm text-danger" role="alert">
              {stale
                ? "Saved plan changed. Review your draft, then discard edits to load the latest version."
                : issue}
            </p>
          )}
          <Button
            fullWidth
            disabled={!rows.length || !!issue || stale || busy}
            onClick={save}
          >
            {confirming
              ? "Working…"
              : (plan?.confirmed ? "Update " : "Confirm ") +
                (tomorrow ? "tomorrow’s" : "today’s") +
                " plan · " +
                new Date(targetDate + "T12:00Z").toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  timeZone: "UTC",
                })}
          </Button>
        </div>
      )}
    </fieldset>
  );
}

function ExamSync({ owner }: { owner: string }) {
  const [exams, setExams] = useState(() => readExams(owner));
  return (
    <details className="text-sm text-ink-muted">
      <summary>Exam sync</summary>
      <StudySync
        owner={owner}
        resource="exams"
        value={exams}
        apply={(v) => {
          localStorage.setItem("frogo-exams-" + owner, JSON.stringify(v ?? []));
          setExams(readExams(owner));
        }}
      />
    </details>
  );
}
export function TomorrowView() {
  const {
    todayDate,
    tomorrowDate,
    todayPlan,
    tomorrowDraft,
    hydrated,
    demoMode,
  } = useDiary();
  const {t:tr}=useStudyLanguage();
  const [target, setTarget] = useState<PlanTarget>(() =>
    typeof window !== "undefined" &&
    /review=ai|day=tomorrow/.test(location.search)
      ? "tomorrow"
      : "today",
  );
  function selectDay(day: PlanTarget) {
    setTarget(day);
    window.history.replaceState(null, "", "/tomorrow?day=" + day);
    window.scrollTo(0, 0);
  }
  if (!hydrated) return <p role="status">Loading plans…</p>;
  const owner = demoMode ? "demo" : getSessionUser()?.id;
  if (!owner) return <Link href="/login">Sign in to plan</Link>;
  const today = target === "today";
  const confirmed = tomorrowDraft.confirmedPlan;
  return (
    <div className="mx-auto max-w-5xl space-y-3">
      <header className="space-y-3">
        <h1 className="font-display text-3xl">{tr("Plan "+target)}</h1>
        <div className="flex rounded-2xl bg-lavender-soft p-1">
          {(["today", "tomorrow"] as const).map((day) => (
            <button
              className="flex-1 rounded-xl py-3 font-semibold capitalize aria-pressed:bg-white aria-pressed:text-lavender-deep"
              key={day}
              aria-pressed={target === day}
              onClick={() => selectDay(day)}
            >
              {tr(day==="today"?"Today":"Tomorrow")}
            </button>
          ))}
        </div>
        {today && !confirmed?.confirmed && (
          <button className="tool" onClick={() => selectDay("tomorrow")}>
            Draft tomorrow’s plan →
          </button>
        )}
      </header>
      <div hidden={!today}>
        <DayEditor
          key={owner + todayDate}
          plan={todayPlan}
          targetDate={todayDate}
          tomorrow={false}
          copy={null}
          suggest={false}
        />
        <Button
          variant="secondary"
          fullWidth
          onClick={() => selectDay("tomorrow")}
        >
          {confirmed?.confirmed
            ? "Review tomorrow’s plan →"
            : "Draft tomorrow’s plan"}
        </Button>
      </div>
      <div hidden={today}>
        <DayEditor
          key={owner + tomorrowDate}
          targetDate={tomorrowDate}
          plan={confirmed}
          tomorrow
          copy={todayPlan}
          suggest={true}
        />
      </div>
      <StudyTimeline
        owner={owner}
        today={todayDate}
        plans={[todayPlan, confirmed]}
      />
      {!demoMode && <ExamSync key={owner} owner={owner} />}
    </div>
  );
}
