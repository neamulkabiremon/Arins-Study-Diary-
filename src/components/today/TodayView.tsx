"use client";

import {
  queued,
  retryChecks,
  discardChecks,
  queueEvent,
} from "@/lib/completion-queue";
import {changeStudyTask,apiGetNudgePrefs} from "@/lib/api";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FrogAiEntryButton } from "@/components/frog/FrogFloatingRoom";
import { DayCompleteModal } from "@/components/today/DayCompleteModal";
import { EveningCloseRitual } from "@/components/today/EveningCloseRitual";
import { FrogCard } from "@/components/today/FrogCard";
import { HandwrittenPlanCard } from "@/components/today/HandwrittenPlanCard";
import { MoodCheckIn } from "@/components/today/MoodCheckIn";
import { MotivationalBanner } from "@/components/today/MotivationalBanner";
import {StudyStart} from "./StudyStart";
import { NextUpCard } from "@/components/today/NextUpCard";
import { PlanProgress } from "@/components/today/PlanProgress";
import { QuickAddTask } from "@/components/today/QuickAddTask";
import { StreakWeek } from "@/components/today/StreakWeek";
import { StudyChecklist } from "@/components/today/StudyChecklist";
import { TaskCelebrateToast } from "@/components/today/TaskCelebrateToast";
import { PartnerNoteCard } from "@/components/notes/PartnerNoteCard";
import {
  dayCompleteMessage,
  hasSeenDayComplete,
  markDayCompleteSeen,
} from "@/lib/day-complete";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import {
  dhakaGreeting,
  dhakaHour,
  formatDhakaLong,
  isLowCompletionWarnWindow,
} from "@/lib/dates";
import { useDiary } from "@/lib/diary-store";
import {
  LOW_COMPLETION_MIN_TASKS,
  LOW_COMPLETION_PENALTY,
  wouldApplyLowCompletionPenalty,
} from "@/lib/scoring";
import { getSessionUser } from "@/lib/session";
import { sortTasksByStartTime } from "@/lib/task-time";

export function TodayView() {
  const {
    todayDate,

    todayPlan,
    score,
    setTaskCompleted,
    demoMode,
    tick,
    notes,
    tomorrowDraft,
    streak,
    mood,
    setMood,
    weekly,
    hydrated,
    walletReady,
    notesReady,
    syncError,
    refreshLive,
    clearSyncError,
    taskCelebration,
    clearTaskCelebration,
  } = useDiary();
  const confirmedTomorrow = tomorrowDraft.confirmedPlan;
  // Only today's notebook — never borrow tomorrow's photo (that mixed Dec 1
  // handwriting with Monday's checklist and looked like the "wrong day").
  const notebookPhoto = todayPlan?.photoUrl ?? null;
  const session = getSessionUser();
  const role = session?.role ?? "arin";
  const firstName =
    session?.displayName?.split(/\s+/)[0] ||
    (role === "emon" ? "Emon" : "Arin");
  const partnerNote = notes.find((n) =>
    n.authorRole
      ? n.authorRole !== role
      : n.createdBy !== (session?.id ?? role),
  );
  const [pending, setPending] = useState(0);
  const [removed,setRemoved]=useState("");
  const [undoError,setUndoError]=useState("");
  useEffect(()=>{
    let timer:number;
    const handler=(e:Event)=>{setRemoved((e as CustomEvent<string>).detail);setUndoError("");clearTimeout(timer);timer=window.setTimeout(()=>setRemoved(""),20000)};
    window.addEventListener("frogo-removed",handler);
    return ()=>{clearTimeout(timer);window.removeEventListener("frogo-removed",handler)};
  },[]);
  useEffect(() => {
    const refresh = () => setPending(queued().length);
    refresh();
    window.addEventListener(queueEvent, refresh);
    return () => window.removeEventListener(queueEvent, refresh);
  }, []);
  const frog = todayPlan?.tasks.find((t) => t.isFrog) ?? null;
  const others = useMemo(
    () => sortTasksByStartTime(todayPlan?.tasks.filter((t) => !t.isFrog) ?? []),
    [todayPlan?.tasks],
  );
  const [greeting, setGreeting] = useState("Hello");
  const [celebrate, setCelebrate] = useState(false);
  const [warnWindow, setWarnWindow] = useState(false);
  const [hourBd, setHourBd] = useState(12);
  const allDone =
    Boolean(todayPlan?.tasks.length) &&
    todayPlan!.tasks.every((t) => t.completed);
  const doneCount = todayPlan?.tasks.filter((t) => t.completed).length ?? 0;
  const totalCount = todayPlan?.tasks.length ?? 0;
  const walletPts = weekly.wallet.balance;
  const lowCompletionRisk =
    Boolean(todayPlan?.confirmed) &&
    !allDone &&
    wouldApplyLowCompletionPenalty(todayPlan?.tasks ?? []);
  /** Only 6pm–11pm BD — penalty locks at 11pm, don't nag all day. */
  const [penalties,setPenalties]=useState(false);
  useEffect(()=>{if(!demoMode)void apiGetNudgePrefs().then(({prefs})=>setPenalties(prefs.penalties===true)).catch(()=>{})},[demoMode]);
  const showLowCompletionWarn = penalties && lowCompletionRisk && warnWindow;

  useEffect(() => {
    setGreeting(dhakaGreeting());
    setWarnWindow(isLowCompletionWarnWindow());
    setHourBd(dhakaHour());
  }, [tick]);

  const headerPipMood =
    mood === "tired"
      ? ("tired" as const)
      : showLowCompletionWarn
        ? ("sad" as const)
        : hourBd < 11
          ? ("wave" as const)
          : hourBd >= 21
            ? ("sleep" as const)
            : doneCount > 0 && !allDone
              ? ("work" as const)
              : allDone
                ? ("cheer" as const)
                : ("happy" as const);

  useEffect(() => {
    if (!allDone) return;
    if (hasSeenDayComplete(todayDate)) return;
    setCelebrate(true);
  }, [allDone, todayDate, todayPlan?.tasks]);

  const msg = dayCompleteMessage(todayDate);
  const congratsTitle = firstName
    ? msg.title.includes(firstName)
      ? msg.title
      : `${msg.title}, ${firstName}`
    : msg.title;

  function closeCelebrate() {
    markDayCompleteSeen(todayDate);
    setCelebrate(false);
  }

  const frogEmptyHint =
    mood === "tired"
      ? "Tired is allowed. Plan a small Frog for tomorrow — one bite is enough."
      : mood === "sharp"
        ? "You're sharp — pick a real Frog tomorrow and protect the hard block."
        : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {removed&&<div role="status" className="fixed top-20 inset-x-4 z-50 mx-auto flex max-w-sm items-center justify-between rounded-2xl bg-card px-5 shadow-soft">{undoError||"Task deleted"}<button className="tool" onClick={async()=>{try{await changeStudyTask(removed,{restore:true});setRemoved("");await refreshLive()}catch(e){setUndoError(e instanceof Error?e.message:"Unable to restore")}}}>Undo</button></div>}
      <header className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-end gap-3">
          <PipMascotGif
            size="sm"
            mood={headerPipMood}
            className="mb-0.5 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lavender lg:hidden">
              Today
            </p>
            <h1 className="mt-1 font-display text-[1.7rem] leading-tight text-ink sm:text-[2.1rem]">
              {greeting}, {firstName}
            </h1>
            <p className="mt-1 text-sm text-ink-muted" suppressHydrationWarning>
              {formatDhakaLong(todayDate)}
              {todayPlan
                ? ` · ${doneCount}/${totalCount} done`
                : hydrated
                  ? ""
                  : " · loading…"}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {streak > 0 ? (
            <p className="rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-bold text-ink">
              {streak}-day
            </p>
          ) : null}
          <p className="lg:hidden rounded-full bg-lavender-soft/80 px-2.5 py-1 text-[11px] font-bold text-lavender-deep">
            {walletReady || walletPts > 0 ? `${walletPts} pts` : "… pts"}
          </p>
          {todayPlan ? (
            <p className="sr-only">
              Score {Math.round(score.total)}
            </p>
          ) : null}
        </div>
      </header>

      {pending > 0 && (
        <div className="panel" role="status">
          {pending} checklist changes pending
          <button
            className="tool"
            onClick={() =>
              void retryChecks()
                .then(refreshLive)
                .catch(() => {})
            }
          >
            Retry
          </button>
          <button
            className="tool"
            onClick={() => {
              if (
                confirm(
                  "Discard unsynced checks and reload the server version?",
                )
              ) {
                discardChecks();
                void refreshLive();
              }
            }}
          >
            Discard
          </button>
        </div>
      )}
      {syncError ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          <p className="min-w-0 flex-1">
            Couldn&apos;t sync diary: {syncError}
          </p>
          <button
            type="button"
            className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-lavender-deep ring-1 ring-lavender-mid/50"
            onClick={() => {
              clearSyncError();
              void refreshLive();
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      {todayPlan && totalCount > 0 && (
        <progress
          className="h-2 w-full accent-leaf"
          aria-label="Tasks completed"
          value={doneCount}
          max={totalCount}
        />
      )}
      {!hydrated && !todayPlan ? (
        <div className="rounded-[1.5rem] border border-lavender-soft/80 bg-card px-5 py-10 text-center shadow-card">
          <p className="font-display text-lg text-lavender-deep">
            Loading today…
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
            Pulling your plan — one moment.
          </p>
        </div>
      ) : !todayPlan ? (
        <div className="rounded-[1.5rem] bg-gradient-to-br from-lavender-soft/50 via-card to-[#fff8f1] px-5 py-9 text-center shadow-card">
          <PipMascotGif
            size="lg"
            media="video"
            mood={
              mood === "tired"
                ? "tired"
                : warnWindow
                  ? "sad"
                  : hourBd < 11
                    ? "wave"
                    : "happy"
            }
            className="mx-auto !h-24 !w-24"
          />
          <p className="mt-3 font-display text-xl text-lavender-deep">
            No plan for today yet
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
            Pick one task that matters. Start with just two minutes.
          </p>
          <p className="mt-3 text-sm font-semibold text-lavender-deep">
            What comes first today, {firstName}?
          </p>
          <Link
            href="/tomorrow"
            className="mt-5 inline-flex rounded-2xl bg-lavender px-5 py-3 text-sm font-bold text-white shadow-soft transition hover:bg-lavender-deep"
          >
            Build a plan
          </Link>
        </div>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-6">
          <div className="min-w-0 space-y-3.5">
            {frog?.completed ? (
              <details className="panel">
                <summary>✓ Frog complete · {frog.title}</summary>
                <FrogCard task={frog} onSetCompleted={setTaskCompleted} />
              </details>
            ) : (
              <FrogCard
                task={frog}
                onSetCompleted={setTaskCompleted}
                moodHint={frogEmptyHint}
              />
            )}
            {/* Only NextUp sticks — full Frog was covering Quick Add on scroll */}
            <div className="relative -mx-1 min-w-0 rounded-[1.25rem] bg-ivory/92 px-1 py-2 backdrop-blur-md lg:static lg:z-auto lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              {frog?.completed?<StudyStart tasks={todayPlan.tasks} date={todayDate} owner={demoMode?"demo":session?.id??""} done={setTaskCompleted}/>:<NextUpCard
                tasks={todayPlan.tasks}
                firstName={firstName}
                role={role}
                onSetCompleted={setTaskCompleted}
              />}
            </div>
            {(!frog?.completed||others.length>1||others[0]?.completed)&&<StudyChecklist tasks={frog?.completed?others.filter(t=>t.id!==others.find(r=>!r.completed)?.id):others} onSetCompleted={setTaskCompleted}/> }
            <QuickAddTask />
            <FrogAiEntryButton
              className="w-full sm:w-auto"
              label="Open Frog AI room"
            />

            <div className="grid min-w-0 gap-2.5 sm:grid-cols-2 sm:items-start">
              <StreakWeek
                streak={streak}
                todayDate={todayDate}
                starDays={weekly.starDays}
                todayHasProgress={doneCount > 0}
                compact
              />
              {notesReady && partnerNote ? (
                <PartnerNoteCard note={partnerNote} myRole={role} compact />
              ) : (
                <div className="hidden sm:block" aria-hidden />
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-3.5">
            <PlanProgress score={score} />
            <details className="panel">
              <summary>Energy &amp; scoring</summary>{" "}
              <p className="my-3 text-sm">A solo Frog earns 100 points. With other tasks it earns 50, with the rest split equally. <Link href="/more" className="underline">Scoring preferences</Link></p>
              {mood&&<p className="my-3 text-sm">{mood==="tired"?"Try a two-minute start, then pause.":mood==="sharp"?"Try a 50-minute focus session.":"Try a 25-minute focus session."}</p>}
              {showLowCompletionWarn ? (
                <div
                  role="status"
                  className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-amber-50 px-3 py-2.5 sm:px-4"
                >
                  <PipMascotGif
                    size="sm"
                    mood="sad"
                    media="gif"
                    className="!h-12 !w-12 shrink-0"
                  />
                  <p className="min-w-0 text-left text-xs font-semibold leading-snug text-amber-900">
                    Need {LOW_COMPLETION_MIN_TASKS - doneCount} more ✓ by
                    tonight — under {LOW_COMPLETION_MIN_TASKS} completed = −
                    {LOW_COMPLETION_PENALTY} pts at 11pm.
                  </p>
                </div>
              ) : null}
              {hydrated && !mood ? (
                <MoodCheckIn value={mood} onChange={(m) => void setMood(m)} />
              ) : null}
            </details>
            {notebookPhoto && (
              <details className="panel">
                <summary>My notebook</summary>
                <HandwrittenPlanCard photoUrl={notebookPhoto} demo={demoMode} />
              </details>
            )}
            {confirmedTomorrow ? (
              <p className="text-xs text-ink-muted">
                Also saved for {formatDhakaLong(confirmedTomorrow.planDate)}.
              </p>
            ) : null}
          </div>
        </div>
      )}

      {/* Empty day: still allow capture without crowding the hero */}
      {hydrated && !todayPlan ? <QuickAddTask /> : null}

      <div className="pt-1 opacity-80 max-lg:pt-3">
        <MotivationalBanner dateStr={todayDate} />
      </div>

      <Link className="panel flex justify-between gap-2 text-leaf" href="/practice">Practice cards &amp; mistakes <span>My garden →</span></Link>
      {!demoMode ? <EveningCloseRitual /> : null}

      <DayCompleteModal
        open={celebrate}
        title={congratsTitle}
        body={msg.body}
        tomorrowTasks={confirmedTomorrow?.tasks ?? null}
        onClose={closeCelebrate}
      />

      <TaskCelebrateToast
        celebration={taskCelebration}
        onDismiss={clearTaskCelebration}
        firstName={firstName}
      />
    </div>
  );
}
