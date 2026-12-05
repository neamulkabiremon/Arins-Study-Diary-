"use client";

import Link from "next/link";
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

function applyIncoming(
  incoming: ExtractedTaskDraft[],
  preserveEdits: boolean,
  mergeExtractedTasks: (tasks: ExtractedTaskDraft[]) => void,
  setDraftTasks: (tasks: ExtractedTaskDraft[]) => void,
) {
  if (preserveEdits) {
    mergeExtractedTasks(incoming);
    return;
  }
  setDraftTasks(
    incoming.map((t, i) => ({
      ...t,
      isFrog: i === 0 ? true : Boolean(t.isFrog),
    })),
  );
}

async function dataUrlToFile(dataUrl: string, name = "notebook.jpg"): Promise<File> {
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

  if (opts.previewUrl?.startsWith("data:") || opts.previewUrl?.startsWith("blob:")) {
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
      const ext = (photo.mimeType.split("/")[1] || "jpeg").replace("jpeg", "jpg");
      return new File([blob], `notebook.${ext}`, {
        type: photo.mimeType || blob.type || "image/jpeg",
      });
    }
  }

  return null;
}

type PlanTarget = "today" | "tomorrow";

export function TomorrowView() {
  const {
    todayDate,
    tomorrowDate,
    todayPlan,
    tomorrowDraft,
    setDraftTasks,
    setDraftPhoto,
    setExtracting,
    setExtractError,
    mergeExtractedTasks,
    confirmPlanForDate,
    beginNotebookEdit,
    endNotebookEdit,
    demoMode,
  } = useDiary();
  const [planTarget, setPlanTarget] = useState<PlanTarget>("tomorrow");
  const [alsoApplyToToday, setAlsoApplyToToday] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<File | null>(null);
  const autoTargeted = useRef(false);
  const [photoPath, setPhotoPath] = useState<string | null>(
    tomorrowDraft.confirmedPlan?.photoPath ?? null,
  );
  const [confirming, setConfirming] = useState(false);
  const [justConfirmed, setJustConfirmed] = useState(
    Boolean(tomorrowDraft.confirmedPlan),
  );
  const [status, setStatus] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const targetDate = planTarget === "today" ? todayDate : tomorrowDate;
  const todayHasPlan = Boolean(todayPlan?.confirmed);

  useEffect(() => {
    setSignedIn(isLoggedIn());
  }, []);

  useEffect(() => {
    fileRef.current = file;
  }, [file]);

  // Mid-day re-plan: if Today already has a checklist, default to Update today
  // so a new notebook doesn't silently land on tomorrow (leaving Today on the old day).
  useEffect(() => {
    if (autoTargeted.current) return;
    if (!todayPlan) return;
    autoTargeted.current = true;
    if (todayPlan.confirmed) {
      setPlanTarget("today");
      setAlsoApplyToToday(false);
    }
  }, [todayPlan]);

  useEffect(() => {
    if (tomorrowDraft.confirmedPlan) {
      setJustConfirmed(true);
      if (tomorrowDraft.confirmedPlan.photoPath) {
        setPhotoPath(tomorrowDraft.confirmedPlan.photoPath);
      }
    }
  }, [tomorrowDraft.confirmedPlan]);

  const apiReady = !demoMode && hasApiBaseUrl();
  const useLiveApi = apiReady && signedIn;

  function rememberFile(next: File | null) {
    fileRef.current = next;
    setFile(next);
  }

  async function runExtract(
    sourceFile: File | null,
    preserveEdits: boolean,
    fallbackFile?: File | null,
  ) {
    setExtractError(null);
    setExtracting(true);
    setStatus(null);

    try {
      if (apiReady) {
        if (!isLoggedIn()) {
          setDraftTasks([]);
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
            previewUrl: tomorrowDraft.photoPreviewUrl,
            photoPath,
            canFetchPath: useLiveApi,
          }));
        if (!working) {
          setExtractError(
            "Add a notebook photo first, then retry extraction.",
          );
          return;
        }
        rememberFile(working);

        let data = await apiExtract(working);
        const alt =
          fallbackFile &&
          fallbackFile !== working &&
          fallbackFile.size > 0
            ? fallbackFile
            : null;
        if (data.tasks.length === 0 && alt) {
          setStatus("Retrying with fuller photo…");
          data = await apiExtract(alt);
          if (data.tasks.length > 0) rememberFile(alt);
        }
        applyIncoming(
          data.tasks,
          preserveEdits,
          mergeExtractedTasks,
          setDraftTasks,
        );
        setStatus(
          data.tasks.length > 0
            ? `✨ AI found ${data.tasks.length} tasks · Review, edit if needed, then Confirm plan.`
            : "No tasks found in the photo. Add tasks manually or retry.",
        );
        return;
      }

      await new Promise((r) => setTimeout(r, 400));
      applyIncoming(
        localExtractTasks(),
        preserveEdits,
        mergeExtractedTasks,
        setDraftTasks,
      );
      setStatus("✨ AI draft · Review before saving.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Extraction failed";
      setExtractError(msg);
      setStatus("AI could not read the photo. Edit manually or retry.");
      if (!preserveEdits) setDraftTasks([]);
    } finally {
      setExtracting(false);
      setUploadProgress(null);
    }
  }

  async function onFile(f: File, _preview: string) {
    beginNotebookEdit();
    setJustConfirmed(false);
    setUploadProgress(8);
    setStatus("Preparing photo…");
    setExtractError(null);
    setDraftTasks([]);
    setPhotoPath(null);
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
          const uploaded = await apiUpload(working, targetDate);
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
      await runExtract(working, false, uncropped);
    } finally {
      window.clearInterval(id);
      setUploadProgress(null);
      endNotebookEdit();
    }
  }

  function onClear() {
    rememberFile(null);
    setDraftPhoto(null);
    setPhotoPath(null);
    setUploadProgress(null);
    setDraftTasks([]);
    setExtractError(null);
    setStatus(null);
    setJustConfirmed(false);
  }

  async function onConfirm() {
    setConfirming(true);
    setExtractError(null);
    try {
      const taskPayload = tomorrowDraft.tasks.map((t) => ({
        title: t.title,
        tags: t.tags,
        isFrog: t.isFrog,
        firstFiveMinutes: t.firstFiveMinutes ?? null,
        uncertain: t.uncertain,
      }));

      const dates = new Set<string>([targetDate]);
      if (planTarget === "tomorrow" && alsoApplyToToday) {
        dates.add(todayDate);
      }

      if (useLiveApi) {
        for (const d of dates) {
          await apiConfirmPlan({
            planDate: d,
            photoPath: photoPath ?? undefined,
            tasks: taskPayload,
          });
        }
      }
      for (const d of dates) {
        confirmPlanForDate(d, photoPath);
      }
      setJustConfirmed(true);
      setStatus(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not confirm plan";
      setExtractError(msg);
    } finally {
      setConfirming(false);
    }
  }

  const savedForTarget =
    planTarget === "today"
      ? Boolean(todayPlan?.confirmed)
      : Boolean(tomorrowDraft.confirmedPlan);
  const showSuccess = justConfirmed && savedForTarget;
  const targetLabel =
    planTarget === "today" ? "today" : "tomorrow";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="animate-rise">
        <h1 className="font-display text-[2rem] text-ink sm:text-4xl">
          Plan {targetLabel}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted" suppressHydrationWarning>
          {formatDhakaLong(targetDate)}
        </p>
        <div
          className="mt-4 flex gap-1 rounded-full bg-lavender-soft/70 p-1"
          role="group"
          aria-label="Plan for which day"
        >
          {(
            [
              { id: "today" as const, label: "Update today" },
              { id: "tomorrow" as const, label: "Plan tomorrow" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPlanTarget(opt.id);
                setJustConfirmed(false);
                if (opt.id === "today") setAlsoApplyToToday(false);
              }}
              className={[
                "flex-1 rounded-full px-3 py-2.5 text-xs font-bold transition sm:text-sm",
                planTarget === opt.id
                  ? "bg-white text-lavender-deep shadow-card"
                  : "text-ink-muted hover:text-ink",
              ].join(" ")}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {todayHasPlan && planTarget === "tomorrow" ? (
          <p className="mt-3 rounded-xl bg-action-soft/80 px-3.5 py-2.5 text-sm text-ink">
            Today already has{" "}
            <span className="font-semibold">{formatDhakaLong(todayDate)}</span>
            &apos;s checklist. Saving only tomorrow will{" "}
            <span className="font-semibold">not</span> change Today — switch to{" "}
            <button
              type="button"
              className="font-bold text-lavender-deep underline-offset-2 hover:underline"
              onClick={() => {
                setPlanTarget("today");
                setJustConfirmed(false);
              }}
            >
              Update today
            </button>{" "}
            or tick “also replace today” below.
          </p>
        ) : null}
      </header>

      {apiReady && !signedIn ? (
        <p className="rounded-xl border border-lavender-soft bg-lavender-soft/40 px-4 py-3 text-sm text-ink">
          Sign in once so photo upload can call AI automatically.{" "}
          <Link
            href="/login"
            className="font-semibold text-lavender-deep underline"
          >
            Go to login
          </Link>
        </p>
      ) : null}

      {showSuccess ? (
        <section
          className="animate-rise rounded-[1.35rem] border border-lavender-mid/40 bg-gradient-to-br from-lavender-soft via-[#f3ebf9] to-gold-soft/50 p-5 shadow-soft sm:p-6"
          role="status"
        >
          <p className="font-display text-2xl text-lavender-deep">
            Great work,{" "}
            {getSessionUser()?.displayName?.split(/\s+/)[0] ||
              (getSessionUser()?.role === "emon" ? "Emon" : "Arin")}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ink">
            Your plan is confirmed for{" "}
            <span className="font-semibold">
              {formatDhakaLong(targetDate)}
            </span>
            .
            {planTarget === "tomorrow"
              ? " Soft emails go out 15 minutes before each timed task. It opens on Today when that Dhaka day starts."
              : " Today’s checklist, Frog, and notebook photo are updated now."}
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button onClick={onClear}>Upload again</Button>
            <Link
              href="/today"
              className="inline-flex items-center justify-center rounded-2xl bg-white/90 px-4 py-3.5 text-sm font-semibold text-lavender-deep ring-1 ring-lavender-mid/50 transition hover:bg-lavender-soft"
            >
              Open Today dashboard
            </Link>
          </div>
        </section>
      ) : null}

      <PhotoUploader
        previewUrl={tomorrowDraft.photoPreviewUrl}
        extracting={tomorrowDraft.extracting}
        progress={uploadProgress}
        confirmed={showSuccess}
        savedLabel={
          planTarget === "today" ? "Saved for today" : "Saved for tomorrow"
        }
        onFile={(f, preview) => void onFile(f, preview)}
        onClear={onClear}
        onRetryExtract={() => void runExtract(fileRef.current ?? file, false)}
      />

      {tomorrowDraft.extractError ? (
        <p
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {tomorrowDraft.extractError} You can keep editing manually.
        </p>
      ) : null}

      {!showSuccess ? (
        <>
          <PlanBoosters />

          <TaskDraftEditor
            tasks={tomorrowDraft.tasks}
            onChange={setDraftTasks}
          />

          {status ? (
            <p className="text-sm font-medium text-lavender-deep" role="status">
              {status}
            </p>
          ) : null}

          {planTarget === "tomorrow" && todayHasPlan ? (
            <label className="flex items-start gap-2.5 rounded-2xl border border-lavender-soft/80 bg-lavender-soft/30 px-3.5 py-3 text-sm text-ink">
              <input
                type="checkbox"
                className="mt-1 rounded border-lavender-mid"
                checked={alsoApplyToToday}
                onChange={(e) => setAlsoApplyToToday(e.target.checked)}
              />
              <span>
                <span className="font-semibold">Also replace today&apos;s plan</span>
                <span className="mt-0.5 block text-xs text-ink-muted">
                  Use this notebook for {formatDhakaLong(todayDate)} too — not
                  only tomorrow.
                </span>
              </span>
            </label>
          ) : null}

          <Button
            fullWidth
            disabled={
              tomorrowDraft.tasks.length === 0 ||
              tomorrowDraft.extracting ||
              confirming
            }
            onClick={() => void onConfirm()}
          >
            {confirming
              ? "Saving…"
              : planTarget === "today"
                ? "Save as today’s plan"
                : alsoApplyToToday
                  ? "Save tomorrow + today"
                  : "Confirm tomorrow’s plan"}
          </Button>
        </>
      ) : null}
    </div>
  );
}
