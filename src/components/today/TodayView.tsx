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
    <div className="space-y-5 sm:space-y-6">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lavender lg:hidden">
            Study Diary
          </p>
          <h1 className="mt-1 font-display text-[1.85rem] leading-tight text-ink sm:text-4xl">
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
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {streak > 0 ? (
            <p className="rounded-full bg-gold-soft px-3 py-1.5 text-xs font-bold text-ink">
              {streak}-day streak
            </p>
          ) : null}
          <p className="rounded-full bg-lavender-soft/80 px-3 py-1.5 text-xs font-bold text-lavender-deep">
            {walletReady || walletPts > 0 ? `${walletPts} pts` : "… pts"}
          </p>
          {todayPlan ? (
            <p className="text-[10px] font-semibold text-ink-muted">
              Today score {Math.round(score.total)}
            </p>
          ) : null}
        </div>
      </header>

      {hydrated && !mood ? (
        <MoodCheckIn value={mood} onChange={(m) => void setMood(m)} />
      ) : null}

      <StreakWeek
        streak={streak}
        todayDate={todayDate}
        starDays={weekly.starDays}
        todayHasProgress={doneCount > 0}
      />

      {notesReady && partnerNote ? (
        <PartnerNoteCard note={partnerNote} myRole={role} compact />
      ) : null}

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
            Lock tomorrow ({formatDhakaLong(tomorrowDate)}) — Frog first, then
            the rest. Tiny plan beats no plan.
          </p>
          <p className="mt-3 text-sm font-semibold text-lavender-deep">
            {role === "arin"
              ? `কালকের Frog কোনটা হবে, ${firstName}?`
              : `What's tomorrow's Frog, ${firstName}?`}
          </p>
          <Link
            href="/tomorrow"
            className="mt-5 inline-flex rounded-2xl bg-lavender px-5 py-3 text-sm font-bold text-white shadow-soft transition hover:bg-lavender-deep"
          >
            Plan tomorrow
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-7">
          <div className="space-y-4">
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
            <StudyChecklist tasks={others} onSetCompleted={setTaskCompleted} />
          </div>
          <div className="space-y-4">
            <PlanProgress score={score} />
            <HandwrittenPlanCard
              photoUrl={notebookPhoto}
              demo={demoMode}
            />
            {confirmedTomorrow ? (
              <p className="text-xs text-ink-muted">
                Also saved for {formatDhakaLong(confirmedTomorrow.planDate)}.
              </p>
            ) : null}
          </div>
        </div>
      )}

      <div className="pt-2 opacity-90">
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
