"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DayCompleteModal } from "@/components/today/DayCompleteModal";
import { FrogCard } from "@/components/today/FrogCard";
import { HandwrittenPlanCard } from "@/components/today/HandwrittenPlanCard";
import { MoodCheckIn } from "@/components/today/MoodCheckIn";
import { MotivationalBanner } from "@/components/today/MotivationalBanner";
import { NextUpCard } from "@/components/today/NextUpCard";
import { PlanProgress } from "@/components/today/PlanProgress";
import { QuickAddTask } from "@/components/today/QuickAddTask";
import { StreakWeek } from "@/components/today/StreakWeek";
import { StudyChecklist } from "@/components/today/StudyChecklist";
import { PartnerNoteCard } from "@/components/notes/PartnerNoteCard";
import {
  dayCompleteMessage,
  hasSeenDayComplete,
  markDayCompleteSeen,
} from "@/lib/day-complete";
import { dhakaGreeting, formatDhakaLong } from "@/lib/dates";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
import { sortTasksByStartTime } from "@/lib/task-time";

export function TodayView() {
  const {
    todayDate,
    tomorrowDate,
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
  } = useDiary();
  const confirmedTomorrow = tomorrowDraft.confirmedPlan;
  const notebookPhoto =
    todayPlan?.photoUrl ?? confirmedTomorrow?.photoUrl ?? null;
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
  const frog = todayPlan?.tasks.find((t) => t.isFrog) ?? null;
  const others = useMemo(
    () =>
      sortTasksByStartTime(todayPlan?.tasks.filter((t) => !t.isFrog) ?? []),
    [todayPlan?.tasks],
  );
  const [greeting, setGreeting] = useState("Hello");
  const [celebrate, setCelebrate] = useState(false);
  const allDone =
    Boolean(todayPlan?.tasks.length) &&
    todayPlan!.tasks.every((t) => t.completed);
  const doneCount = todayPlan?.tasks.filter((t) => t.completed).length ?? 0;
  const totalCount = todayPlan?.tasks.length ?? 0;
  const walletPts = weekly.wallet.balance;

  useEffect(() => {
    setGreeting(dhakaGreeting());
  }, [tick]);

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
      <header className="flex items-end justify-between gap-3">
        <div>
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
        <div className="flex shrink-0 flex-col items-end gap-1">
          {streak > 0 ? (
            <p className="rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-bold text-ink">
              {streak}-day
            </p>
          ) : null}
          <p className="rounded-full bg-lavender-soft/80 px-2.5 py-1 text-[11px] font-bold text-lavender-deep">
            {walletReady || walletPts > 0 ? `${walletPts} pts` : "… pts"}
          </p>
          {todayPlan ? (
            <p className="text-[10px] font-semibold text-ink-muted">
              Score {Math.round(score.total)}
            </p>
          ) : null}
        </div>
      </header>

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

      {hydrated && !mood ? (
        <MoodCheckIn value={mood} onChange={(m) => void setMood(m)} />
      ) : null}

      <QuickAddTask />

      {!hydrated && !todayPlan ? (
        <div className="rounded-[1.5rem] border border-lavender-soft/80 bg-card px-5 py-10 text-center shadow-card">
          <p className="font-display text-lg text-lavender-deep">
            Loading today…
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-ink-muted">
            Pulling your plan from the diary — one moment.
          </p>
        </div>
      ) : !todayPlan ? (
        <div className="rounded-[1.5rem] bg-gradient-to-br from-lavender-soft/50 via-card to-[#fff8f1] px-5 py-9 text-center shadow-card">
          <p className="text-4xl" aria-hidden>
            🐸
          </p>
          <p className="mt-3 font-display text-xl text-lavender-deep">
            No plan for today yet
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
            Quick-add a task above, or lock tomorrow (
            {formatDhakaLong(tomorrowDate)}) with one Frog first. Tiny plan
            beats no plan.
          </p>
          <p className="mt-3 text-sm font-semibold text-lavender-deep">
            What&apos;s tomorrow&apos;s Frog, {firstName}?
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/tomorrow"
              className="inline-flex rounded-2xl bg-lavender px-5 py-3 text-sm font-bold text-white shadow-soft transition hover:bg-lavender-deep"
            >
              Plan tomorrow
            </Link>
            <Link
              href="/life"
              className="inline-flex rounded-2xl bg-white px-4 py-3 text-sm font-bold text-lavender-deep ring-1 ring-lavender-mid/40"
            >
              Habits
            </Link>
            <Link
              href="/review"
              className="inline-flex rounded-2xl bg-white px-4 py-3 text-sm font-bold text-lavender-deep ring-1 ring-lavender-mid/40"
            >
              Weekly review
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-6">
          <div className="space-y-3.5">
            {/* Hero actions stay visible under sticky app header on mobile */}
            <div className="sticky top-[3.35rem] z-20 -mx-1 space-y-3 rounded-[1.25rem] bg-ivory/92 px-1 py-2 backdrop-blur-md lg:static lg:z-auto lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <NextUpCard
                tasks={todayPlan.tasks}
                firstName={firstName}
                role={role}
                onSetCompleted={setTaskCompleted}
              />
              <FrogCard
                task={frog}
                onSetCompleted={setTaskCompleted}
                moodHint={frogEmptyHint}
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 sm:items-start">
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

            <StudyChecklist tasks={others} onSetCompleted={setTaskCompleted} />
          </div>

          <div className="space-y-3.5">
            <PlanProgress score={score} />
            <HandwrittenPlanCard photoUrl={notebookPhoto} demo={demoMode} />
            {confirmedTomorrow ? (
              <p className="text-xs text-ink-muted">
                Also saved for {formatDhakaLong(confirmedTomorrow.planDate)}.
              </p>
            ) : null}
          </div>
        </div>
      )}

      <nav
        aria-label="More tools"
        className="flex flex-wrap gap-2 pt-1 text-xs font-bold text-lavender-deep"
      >
        <Link
          href="/review"
          className="rounded-full bg-lavender-soft/70 px-3 py-1.5 transition hover:bg-lavender/15"
        >
          Weekly review
        </Link>
        <Link
          href="/life"
          className="rounded-full bg-lavender-soft/70 px-3 py-1.5 transition hover:bg-lavender/15"
        >
          Habits & goals
        </Link>
        <Link
          href="/money"
          className="rounded-full bg-lavender-soft/70 px-3 py-1.5 transition hover:bg-lavender/15"
        >
          Money
        </Link>
      </nav>

      <div className="pt-1 opacity-80 max-lg:pt-3">
        <MotivationalBanner dateStr={todayDate} />
      </div>

      <DayCompleteModal
        open={celebrate}
        title={congratsTitle}
        body={msg.body}
        tomorrowTasks={confirmedTomorrow?.tasks ?? null}
        onClose={closeCelebrate}
      />
    </div>
  );
}
