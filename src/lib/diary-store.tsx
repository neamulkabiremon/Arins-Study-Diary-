"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createDemoClaims,
  createDemoDraftTasks,
  createDemoNotes,
  createDemoTodayPlan,
  createDemoWeekly,
  createEmptyWeekly,
  DEMO_BANNER,
  DEMO_NOTEBOOK_SVG,
} from "@/lib/demo-data";
import {
  apiAddTask,
  apiGetPhoto,
  apiGetTodayPlan,
  apiGetTomorrowPlan,
  apiGetWeekProgress,
  apiListNotes,
  apiPresence,
  apiSetMood,
  apiToggleTask,
  hasApiBaseUrl,
} from "@/lib/api";
import {
  dhakaDateString,
  dhakaTomorrowString,
  weekStartMonday,
} from "@/lib/dates";
import { maybeNotifyUpcomingTasks } from "@/lib/local-reminders";
import { scoreFromPlan } from "@/lib/scoring";
import {
  celebrateMilestone,
  type TaskCelebration,
} from "@/lib/task-celebrate";
import { isLoggedIn } from "@/lib/session";
import { parseTaskStartMinutes } from "@/lib/task-time";
import type {
  DailyPlan,
  EncouragementNote,
  ExtractedTaskDraft,
  RewardChoice,
  RewardClaim,
  ScoreBreakdown,
  StudyTask,
  UserRole,
  WeeklyRewardProgress,
} from "@/lib/types";

async function withPhotoUrl(plan: DailyPlan | null): Promise<DailyPlan | null> {
  if (!plan) return null;
  if (plan.photoUrl) return plan;
  if (!plan.photoPath) return { ...plan, photoUrl: null };
  try {
    const photo = await apiGetPhoto(plan.photoPath);
    return { ...plan, photoUrl: photo.displayUrl };
  } catch {
    return { ...plan, photoUrl: null };
  }
}

/** Keep the already-loaded notebook image when the path did not change. */
function reusePhotoUrl(
  next: DailyPlan | null,
  prev: DailyPlan | null,
): DailyPlan | null {
  if (!next) return null;
  if (next.photoUrl) return next;
  if (
    next.photoPath &&
    prev?.photoPath === next.photoPath &&
    prev.photoUrl
  ) {
    return { ...next, photoUrl: prev.photoUrl };
  }
  return next;
}

/** Today mirror often lacks photoPath — reuse tomorrow's linked notebook. */
function withFallbackPhoto(
  today: DailyPlan | null,
  tomorrow: DailyPlan | null,
): DailyPlan | null {
  if (!today) return null;
  if (today.photoUrl || today.photoPath) return today;
  if (!tomorrow?.photoUrl && !tomorrow?.photoPath) return today;
  return {
    ...today,
    photoPath: tomorrow.photoPath ?? today.photoPath,
    photoUrl: tomorrow.photoUrl ?? today.photoUrl,
  };
}

function planTasksToDrafts(plan: DailyPlan): ExtractedTaskDraft[] {
  return plan.tasks.map((t) => ({
    clientId: t.id,
    title: t.title,
    tags: t.tags,
    isFrog: t.isFrog,
    firstFiveMinutes: t.firstFiveMinutes ?? null,
    uncertain: t.uncertain,
  }));
}

function weekFromApi(weekRes: {
  weekStart: string;
  starDays: string[];
  starCount: number;
  unlocked: boolean;
  unlockedSoft?: boolean;
  unlockedMid?: boolean;
  unlockedHigh?: boolean;
  claimed: boolean;
  claimedChoice: RewardChoice | null;
  fulfilled: boolean;
  fullPlanDaysThisMonth?: number;
  dateClaimedThisMonth?: boolean;
  claimedChoicesThisMonth?: RewardChoice[];
  dateEligible?: boolean;
  dateMinFullPlans?: number;
  wallet?: { earned: number; spent: number; balance: number };
  monthEarned?: number;
  extraDateCost?: number;
  monthProgressPct?: number;
  streak?: number;
  recentClaims?: WeeklyRewardProgress["recentClaims"];
}): WeeklyRewardProgress {
  const starCount = weekRes.starCount;
  const empty = {
    earned: 0,
    spent: 0,
    balance: 0,
  };
  return {
    weekStart: weekRes.weekStart,
    starDays: weekRes.starDays,
    starCount,
    streak: weekRes.streak ?? 0,
    unlocked: weekRes.unlocked,
    unlockedSoft: weekRes.unlockedSoft ?? false,
    unlockedMid: weekRes.unlockedMid ?? false,
    unlockedHigh: weekRes.unlockedHigh ?? false,
    claimed: weekRes.claimed,
    claimedChoice: weekRes.claimedChoice,
    fulfilled: weekRes.fulfilled,
    fullPlanDaysThisMonth: weekRes.fullPlanDaysThisMonth ?? 0,
    dateClaimedThisMonth: weekRes.dateClaimedThisMonth ?? false,
    claimedChoicesThisMonth: weekRes.claimedChoicesThisMonth ?? [],
    dateEligible: weekRes.dateEligible ?? false,
    dateMinFullPlans: weekRes.dateMinFullPlans ?? 0,
    wallet: weekRes.wallet ?? empty,
    monthEarned: weekRes.monthEarned ?? 0,
    extraDateCost: weekRes.extraDateCost ?? 3000,
    monthProgressPct: weekRes.monthProgressPct ?? 0,
    recentClaims: weekRes.recentClaims ?? [],
  };
}

const STORAGE_KEY = "arin-study-diary-demo-v2";
const WALLET_CACHE_KEY = "arin-study-diary-wallet-v1";

function readWalletCache(): WeeklyRewardProgress["wallet"] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(WALLET_CACHE_KEY);
    if (!raw) return null;
    const w = JSON.parse(raw) as WeeklyRewardProgress["wallet"];
    if (typeof w?.balance !== "number") return null;
    return w;
  } catch {
    return null;
  }
}

function writeWalletCache(wallet: WeeklyRewardProgress["wallet"]) {
  try {
    sessionStorage.setItem(WALLET_CACHE_KEY, JSON.stringify(wallet));
  } catch {
    /* ignore */
  }
}

interface DiaryContextValue {
  demoMode: boolean;
  demoBanner: string | null;
  todayDate: string;
  tomorrowDate: string;
  todayPlan: DailyPlan | null;
  tomorrowDraft: {
    photoPreviewUrl: string | null;
    tasks: ExtractedTaskDraft[];
    extracting: boolean;
    extractError: string | null;
    confirmedPlan: DailyPlan | null;
  };
  score: ScoreBreakdown;
  weekly: WeeklyRewardProgress;
  streak: number;
  mood: import("@/lib/types").MoodKind | null;
  setMood: (mood: import("@/lib/types").MoodKind) => Promise<void>;
  notes: EncouragementNote[];
  claims: RewardClaim[];
  tick: number;
  /** False until the first /plans/today attempt finishes. */
  hydrated: boolean;
  /** False until /rewards/week succeeds at least once this session. */
  walletReady: boolean;
  /** False until notes fetch settles (avoids partner-note flicker). */
  notesReady: boolean;
  /** Prefer setTaskCompleted so iPad double-taps don't flip back. */
  setTaskCompleted: (taskId: string, completed: boolean) => void;
  toggleTask: (taskId: string) => void;
  /** Soft celebrate toast after marking a task complete. */
  taskCelebration: TaskCelebration | null;
  clearTaskCelebration: () => void;
  refreshLive: () => Promise<void>;
  /** Last diary sync failure message (live mode). */
  syncError: string | null;
  clearSyncError: () => void;
  setDraftTasks: (tasks: ExtractedTaskDraft[]) => void;
  setDraftPhoto: (url: string | null) => void;
  setExtracting: (v: boolean) => void;
  setExtractError: (msg: string | null) => void;
  mergeExtractedTasks: (incoming: ExtractedTaskDraft[]) => void;
  confirmTomorrowPlan: (photoPath?: string | null) => void;
  /** Confirm draft onto a specific Dhaka day (today or tomorrow). */
  confirmPlanForDate: (
    planDate: string,
    photoPath?: string | null,
  ) => void;
  /** While true, hydrate/refresh must not clobber the Plan photo preview. */
  beginNotebookEdit: () => void;
  endNotebookEdit: () => void;
  claimReward: (choice: RewardChoice, amount?: number) => void;
  refreshRewards: () => Promise<void>;
  addNote: (
    body: string,
    meta?: {
      id?: string;
      authorRole?: UserRole | null;
      authorName?: string | null;
      createdBy?: string;
    },
  ) => void;
  fulfillClaim: (id: string) => void;
  carryForwardUnfinished: () => void;
  resetDemo: () => void;
  /** Add a task to today (API or demo). */
  addQuickTask: (opts: {
    title: string;
    startTime?: string;
    asFrog?: boolean;
  }) => Promise<void>;
}

const DiaryContext = createContext<DiaryContextValue | null>(null);

function loadDemoState() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as {
      todayPlan: DailyPlan | null;
      draftTasks: ExtractedTaskDraft[];
      photoPreviewUrl: string | null;
      confirmedTomorrow: DailyPlan | null;
      weekly: WeeklyRewardProgress;
      notes: EncouragementNote[];
      claims: RewardClaim[];
      savedTodayDate: string;
    };
  } catch {
    return null;
  }
}

export function DiaryProvider({
  children,
  demoMode,
}: {
  children: ReactNode;
  demoMode: boolean;
}) {
  const [tick, setTick] = useState(0);
  const [todayPlan, setTodayPlan] = useState<DailyPlan | null>(() =>
    demoMode ? createDemoTodayPlan() : null,
  );
  const [draftTasks, setDraftTasks] = useState<ExtractedTaskDraft[]>(() =>
    demoMode ? createDemoDraftTasks() : [],
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(() =>
    demoMode ? DEMO_NOTEBOOK_SVG : null,
  );
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [confirmedTomorrow, setConfirmedTomorrow] = useState<DailyPlan | null>(
    null,
  );
  const [weekly, setWeekly] = useState<WeeklyRewardProgress>(() => {
    if (demoMode) return createDemoWeekly();
    const empty = createEmptyWeekly();
    const cached = readWalletCache();
    return cached ? { ...empty, wallet: cached } : empty;
  });
  const [notes, setNotes] = useState<EncouragementNote[]>(() =>
    demoMode ? createDemoNotes() : [],
  );
  const [claims, setClaims] = useState<RewardClaim[]>(() =>
    demoMode ? createDemoClaims() : [],
  );
  const [streak, setStreak] = useState(0);
  const [mood, setMoodState] = useState<
    import("@/lib/types").MoodKind | null
  >(null);
  const [hydrated, setHydrated] = useState(false);
  const [walletReady, setWalletReady] = useState(
    () => demoMode || Boolean(readWalletCache()),
  );
  const [notesReady, setNotesReady] = useState(demoMode);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [taskCelebration, setTaskCelebration] =
    useState<TaskCelebration | null>(null);
  const notebookEditLockRef = useRef(0);
  const todayPlanRef = useRef<DailyPlan | null>(null);
  const confirmedTomorrowRef = useRef<DailyPlan | null>(null);
  const clearTaskCelebration = useCallback(() => setTaskCelebration(null), []);

  useEffect(() => {
    todayPlanRef.current = todayPlan;
  }, [todayPlan]);
  useEffect(() => {
    confirmedTomorrowRef.current = confirmedTomorrow;
  }, [confirmedTomorrow]);

  // Recompute when `tick` bumps (midnight rollover while the app stays open)
  const todayDate = dhakaDateString();
  const tomorrowDate = dhakaTomorrowString();

  const clearSyncError = useCallback(() => setSyncError(null), []);
  const beginNotebookEdit = useCallback(() => {
    notebookEditLockRef.current += 1;
  }, []);
  const endNotebookEdit = useCallback(() => {
    notebookEditLockRef.current = Math.max(0, notebookEditLockRef.current - 1);
  }, []);
  const applyHydratedPhotos = useCallback(
    (today: DailyPlan | null, tomorrow: DailyPlan | null) => {
      // iPhone photo picker blurs the app → refreshLive used to overwrite the
      // new preview with the old server photo (or blank). Lock during edit.
      if (notebookEditLockRef.current > 0) return;
      if (tomorrow?.photoUrl) setPhotoPreviewUrl(tomorrow.photoUrl);
      else if (today?.photoUrl) setPhotoPreviewUrl(today.photoUrl);
    },
    [],
  );

  // Midnight / calendar rollover: recompute Dhaka dates every minute
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Browser notifications ~15m before timed tasks (opt-in via Account menu)
  useEffect(() => {
    if (!todayPlan?.tasks?.length) return;
    const run = () => {
      try {
        const dhaka = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Dhaka",
          hour: "numeric",
          minute: "numeric",
          hour12: false,
        }).formatToParts(new Date());
        const hour = Number(dhaka.find((p) => p.type === "hour")?.value ?? 0);
        const minute = Number(
          dhaka.find((p) => p.type === "minute")?.value ?? 0,
        );
        maybeNotifyUpcomingTasks(
          todayPlan.tasks,
          parseTaskStartMinutes,
          hour * 60 + minute,
        );
      } catch {
        /* ignore */
      }
    };
    run();
    const id = window.setInterval(run, 60_000);
    return () => window.clearInterval(id);
  }, [todayPlan]);

  useEffect(() => {
    let cancelled = false;

    async function hydrateLive() {
      if (!hasApiBaseUrl() || !isLoggedIn()) {
        if (!cancelled) setHydrated(true);
        return;
      }
      try {
        // Critical path first — paint the plan before photo / notes (those were
        // causing “No plan” while Admin already showed 1/12).
        const todayRes = await apiGetTodayPlan();
        if (cancelled) return;
        if (todayRes.plan) setTodayPlan(todayRes.plan);
        setStreak(todayRes.streak ?? 0);
        if (todayRes.mood) setMoodState(todayRes.mood);
        if (!cancelled) setHydrated(true);

        const settled = await Promise.allSettled([
          apiGetTomorrowPlan(),
          apiGetWeekProgress(),
          apiListNotes(),
        ]);
        if (cancelled) return;

        const tomorrowRes =
          settled[0].status === "fulfilled" ? settled[0].value : null;
        const weekRes =
          settled[1].status === "fulfilled" ? settled[1].value : null;
        const notesRes =
          settled[2].status === "fulfilled" ? settled[2].value : null;

        const tomorrowBare = tomorrowRes?.plan ?? null;
        if (notebookEditLockRef.current === 0) {
          if (tomorrowBare?.confirmed) setConfirmedTomorrow(tomorrowBare);
          if (tomorrowBare && tomorrowBare.tasks.length > 0) {
            setDraftTasks(planTasksToDrafts(tomorrowBare));
          }
        }
        if (weekRes) {
          const nextWeek = weekFromApi(weekRes);
          setWeekly(nextWeek);
          writeWalletCache(nextWeek.wallet);
          setWalletReady(true);
          setStreak(todayRes.streak ?? weekRes.streak ?? 0);
          if (weekRes.claim) setClaims([weekRes.claim]);
        } else {
          // Nav aborts often kill /rewards/week — retry so wallet doesn't stick at 0.
          void apiGetWeekProgress()
            .then((week) => {
              if (cancelled) return;
              const nextWeek = weekFromApi(week);
              setWeekly(nextWeek);
              writeWalletCache(nextWeek.wallet);
              setWalletReady(true);
              setStreak((s) => todayRes.streak ?? week.streak ?? s);
              if (week.claim) setClaims([week.claim]);
            })
            .catch(() => undefined);
        }
        if (notesRes?.notes) {
          setNotes(notesRes.notes);
        } else {
          // Soft failures (aborted / brief outage) left notes stuck empty — retry once.
          void apiListNotes()
            .then((res) => {
              if (cancelled || !res?.notes) return;
              setNotes(res.notes);
            })
            .catch(() => undefined);
        }
        setNotesReady(true);

        // Photos are optional enrichment — never block the checklist on them.
        const tomorrow = await withPhotoUrl(tomorrowBare);
        const today = withFallbackPhoto(
          await withPhotoUrl(todayRes.plan),
          tomorrow,
        );
        if (cancelled) return;
        if (today) setTodayPlan(today);
        if (notebookEditLockRef.current === 0 && tomorrow?.confirmed) {
          setConfirmedTomorrow(tomorrow);
        }
        applyHydratedPhotos(today, tomorrow);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not load your diary";
        console.warn("[diary] hydrate failed:", msg);
        if (!cancelled) {
          setSyncError(msg);
          // Today may have failed (e.g. dead gateway) while notes are fine — still try.
          void apiListNotes()
            .then((res) => {
              if (cancelled || !res?.notes) return;
              setNotes(res.notes);
            })
            .catch(() => undefined)
            .finally(() => {
              if (!cancelled) setNotesReady(true);
            });
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    }

    if (!demoMode) {
      void hydrateLive();
      return () => {
        cancelled = true;
      };
    }

    const saved = loadDemoState();
    const today = dhakaDateString();
    if (saved) {
      // If calendar day rolled over while app was open / closed
      if (saved.savedTodayDate !== today) {
        // Confirmed tomorrow becomes today if it matches
        let nextToday = createDemoTodayPlan();
        if (
          saved.confirmedTomorrow &&
          saved.confirmedTomorrow.planDate === today
        ) {
          nextToday = saved.confirmedTomorrow;
        } else if (saved.todayPlan) {
          // Carry unfinished into a fresh day record without rewriting old day
          const unfinished = saved.todayPlan.tasks
            .filter((t) => !t.completed)
            .map((t, i) => ({
              ...t,
              id: `carried-${t.id}-${today}`,
              completed: false,
              completedAt: null,
              carriedFromDate: saved.todayPlan!.planDate,
              sortOrder: i,
            }));
          nextToday = {
            id: `plan-${today}`,
            planDate: today,
            photoPath: null,
            photoUrl: DEMO_NOTEBOOK_SVG,
            confirmed: unfinished.length > 0,
            tasks: unfinished,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }
        setTodayPlan(nextToday);
        setConfirmedTomorrow(null);
        setDraftTasks(createDemoDraftTasks());
        setPhotoPreviewUrl(DEMO_NOTEBOOK_SVG);
        setWeekly(createDemoWeekly());
        setNotes(saved.notes ?? createDemoNotes());
        setClaims(saved.claims ?? []);
      } else {
        setTodayPlan(saved.todayPlan);
        setDraftTasks(saved.draftTasks);
        setPhotoPreviewUrl(saved.photoPreviewUrl);
        setConfirmedTomorrow(saved.confirmedTomorrow);
        setWeekly({ ...createEmptyWeekly(), ...saved.weekly });
        setNotes(saved.notes);
        setClaims(saved.claims);
      }
    }
    setHydrated(true);
  }, [demoMode]);

  // Persist demo state
  useEffect(() => {
    if (!demoMode || !hydrated) return;
    const payload = {
      todayPlan,
      draftTasks,
      photoPreviewUrl,
      confirmedTomorrow,
      weekly,
      notes,
      claims,
      savedTodayDate: todayDate,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [
    demoMode,
    hydrated,
    todayPlan,
    draftTasks,
    photoPreviewUrl,
    confirmedTomorrow,
    weekly,
    notes,
    claims,
    todayDate,
    tick,
  ]);

  // If confirmed tomorrow's date is now today (midnight rollover while open)
  useEffect(() => {
    if (!confirmedTomorrow) return;
    if (confirmedTomorrow.planDate === todayDate) {
      setTodayPlan(confirmedTomorrow);
      setConfirmedTomorrow(null);
    }
  }, [confirmedTomorrow, todayDate, tick]);

  const score = useMemo(() => scoreFromPlan(todayPlan), [todayPlan]);

  // Update weekly stars when score crosses 50 / drops below
  useEffect(() => {
    if (!demoMode || !hydrated) return;
    setWeekly((prev) => {
      const hasStar = prev.starDays.includes(todayDate);
      if (score.studyStar && !hasStar) {
        const starDays = [...prev.starDays, todayDate].sort();
        const n = starDays.length;
        return {
          ...prev,
          starDays,
          starCount: n,
          unlocked: n >= 3,
          unlockedSoft: n >= 3,
          unlockedMid: n >= 4,
          unlockedHigh: n >= 5,
        };
      }
      if (!score.studyStar && hasStar && !prev.claimed) {
        const starDays = prev.starDays.filter((d) => d !== todayDate);
        const n = starDays.length;
        return {
          ...prev,
          starDays,
          starCount: n,
          unlocked: n >= 3,
          unlockedSoft: n >= 3,
          unlockedMid: n >= 4,
          unlockedHigh: n >= 5,
        };
      }
      return prev;
    });
  }, [score.studyStar, todayDate, demoMode, hydrated]);

  const refreshLive = useCallback(async () => {
    if (demoMode || !hasApiBaseUrl() || !isLoggedIn()) return;
    try {
      // Parallel fetch — iPhone PWA felt slow when these ran one-by-one.
      const settled = await Promise.allSettled([
        apiGetTodayPlan(),
        apiGetTomorrowPlan(),
        apiGetWeekProgress(),
        apiListNotes(),
      ]);
      const todayRes =
        settled[0].status === "fulfilled" ? settled[0].value : null;
      const tomorrowRes =
        settled[1].status === "fulfilled" ? settled[1].value : null;
      const weekRes =
        settled[2].status === "fulfilled" ? settled[2].value : null;
      const notesRes =
        settled[3].status === "fulfilled" ? settled[3].value : null;

      if (!todayRes) {
        throw new Error("Could not load today");
      }

      // Reuse cached notebook images so pull-to-refresh doesn't re-download.
      const todayQuick = withFallbackPhoto(
        reusePhotoUrl(todayRes.plan, todayPlanRef.current),
        reusePhotoUrl(tomorrowRes?.plan ?? null, confirmedTomorrowRef.current),
      );
      const tomorrowQuick = reusePhotoUrl(
        tomorrowRes?.plan ?? null,
        confirmedTomorrowRef.current,
      );

      if (todayQuick) setTodayPlan(todayQuick);
      else setTodayPlan(null);
      setStreak(todayRes.streak ?? 0);
      setMoodState(todayRes.mood ?? null);
      setSyncError(null);

      if (notebookEditLockRef.current === 0) {
        if (tomorrowQuick?.confirmed) setConfirmedTomorrow(tomorrowQuick);
        else if (tomorrowRes) setConfirmedTomorrow(null);
        if (tomorrowQuick && tomorrowQuick.tasks.length > 0) {
          setDraftTasks(planTasksToDrafts(tomorrowQuick));
        }
        applyHydratedPhotos(todayQuick, tomorrowQuick);
      }

      if (weekRes) {
        const nextWeek = weekFromApi(weekRes);
        setWeekly(nextWeek);
        writeWalletCache(nextWeek.wallet);
        setWalletReady(true);
        setStreak(todayRes.streak ?? weekRes.streak ?? 0);
        if (weekRes.claim) setClaims([weekRes.claim]);
      }

      if (notesRes?.notes) {
        setNotes(notesRes.notes);
        setNotesReady(true);
      }

      // Photos are optional — finish pull-to-refresh without waiting on them.
      const needsPhoto = (p: DailyPlan | null) =>
        Boolean(p?.photoPath && !p.photoUrl);
      if (needsPhoto(todayQuick) || needsPhoto(tomorrowQuick)) {
        void (async () => {
          try {
            const tomorrow = await withPhotoUrl(tomorrowQuick);
            const today = withFallbackPhoto(
              await withPhotoUrl(todayQuick),
              tomorrow,
            );
            if (today) setTodayPlan(today);
            if (notebookEditLockRef.current === 0) {
              if (tomorrow?.confirmed) setConfirmedTomorrow(tomorrow);
              applyHydratedPhotos(today, tomorrow);
            }
          } catch {
            /* keep checklist as-is */
          }
        })();
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not refresh diary";
      console.warn("[diary] refresh failed:", msg);
      setSyncError(msg);
    }
  }, [demoMode, applyHydratedPhotos]);

  // Live mode: when Dhaka calendar day changes, reload Today from Mongo
  const prevTodayRef = useRef(todayDate);
  useEffect(() => {
    if (demoMode || !hydrated || !hasApiBaseUrl() || !isLoggedIn()) return;
    if (prevTodayRef.current === todayDate) return;
    prevTodayRef.current = todayDate;
    void refreshLive();
  }, [demoMode, hydrated, todayDate, refreshLive]);

  // Sync when returning to the app (iPad / iPhone / Android / Mac)
  useEffect(() => {
    if (demoMode || !hydrated) return;
    const onVis = () => {
      if (document.visibilityState === "visible") void refreshLive();
    };
    const onFocus = () => void refreshLive();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
    };
  }, [demoMode, hydrated, refreshLive]);

  // Presence heartbeat while visible (never surface network errors)
  useEffect(() => {
    if (demoMode || !hydrated || !hasApiBaseUrl() || !isLoggedIn()) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void apiPresence().catch(() => undefined);
    };
    beat();
    const id = window.setInterval(beat, 60_000);
    return () => window.clearInterval(id);
  }, [demoMode, hydrated]);

  const setMood = useCallback(
    async (next: import("@/lib/types").MoodKind) => {
      setMoodState(next);
      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        try {
          await apiSetMood(next);
        } catch {
          /* keep local */
        }
      }
    },
    [demoMode],
  );

  const setTaskCompleted = useCallback(
    (taskId: string, completed: boolean) => {
      setTodayPlan((plan) => {
        if (!plan) return plan;
        const current = plan.tasks.find((t) => t.id === taskId);
        if (!current || current.completed === completed) return plan;

        const before = scoreFromPlan(plan);
        const nextTasks = plan.tasks.map((t) =>
          t.id !== taskId
            ? t
            : {
                ...t,
                completed,
                completedAt: completed ? new Date().toISOString() : null,
              },
        );
        const nextPlan = {
          ...plan,
          tasks: nextTasks,
          updatedAt: new Date().toISOString(),
        };
        const after = scoreFromPlan(nextPlan);

        if (completed) {
          const done = nextTasks.filter((t) => t.completed).length;
          const total = nextTasks.length;
          setTaskCelebration({
            id: `${taskId}-${Date.now()}`,
            taskTitle: current.title,
            isFrog: Boolean(current.isFrog),
            delta: after.total - before.total,
            scoreAfter: after.total,
            completedCount: done,
            totalCount: total,
            milestone: celebrateMilestone(
              done,
              total,
              Boolean(current.isFrog),
              true,
            ),
          });
        }

        return nextPlan;
      });

      // Check → points up; uncheck → points down. Saved in Mongo.
      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        void apiToggleTask(taskId, completed)
          .then(async (res) => {
            if (completed && res.score) {
              setTaskCelebration((prev) => {
                if (!prev || prev.taskTitle == null) return prev;
                const done = res.score!.completedCount ?? prev.completedCount;
                const total = res.score!.totalCount ?? prev.totalCount;
                return {
                  ...prev,
                  delta: res.scoreDelta ?? prev.delta,
                  scoreAfter: res.score!.total,
                  completedCount: done,
                  totalCount: total,
                  milestone: celebrateMilestone(
                    done,
                    total,
                    Boolean(res.isFrog ?? prev.isFrog),
                    true,
                  ),
                };
              });
            }
            if (res.wallet) {
              writeWalletCache(res.wallet);
              setWalletReady(true);
              setWeekly((w) => ({
                ...w,
                wallet: res.wallet!,
                unlocked: res.wallet!.balance >= 150,
                unlockedSoft: res.wallet!.balance >= 150,
                unlockedMid: res.wallet!.balance >= 1000,
                unlockedHigh: res.wallet!.balance >= 2000,
              }));
            }
            const week = await apiGetWeekProgress();
            const nextWeek = weekFromApi(week);
            writeWalletCache(nextWeek.wallet);
            setWalletReady(true);
            setWeekly(nextWeek);
          })
          .catch(() => {
            void refreshLive();
          });
      }
    },
    [demoMode, refreshLive],
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      const current = todayPlan?.tasks.find((t) => t.id === taskId);
      if (!current) return;
      setTaskCompleted(taskId, !current.completed);
    },
    [todayPlan, setTaskCompleted],
  );

  const mergeExtractedTasks = useCallback((incoming: ExtractedTaskDraft[]) => {
    setDraftTasks((prev) => {
      const existingTitles = new Set(
        prev.map((t) => t.title.trim().toLowerCase()),
      );
      const merged = [...prev];
      for (const task of incoming) {
        const key = task.title.trim().toLowerCase();
        if (existingTitles.has(key)) continue;
        merged.push(task);
        existingTitles.add(key);
      }
      return merged;
    });
  }, []);

  const confirmPlanForDate = useCallback(
    (planDate: string, photoPath?: string | null) => {
      const tasks: StudyTask[] = draftTasks.map((t, i) => ({
        id: `plan-${planDate}-${t.clientId}`,
        title: t.title,
        tags: t.tags,
        isFrog: t.isFrog,
        firstFiveMinutes: t.firstFiveMinutes ?? null,
        completed: false,
        completedAt: null,
        uncertain: t.uncertain,
        sortOrder: i,
      }));
      if (tasks.length > 0 && !tasks.some((t) => t.isFrog)) {
        tasks[0]!.isFrog = true;
      }
      const plan: DailyPlan = {
        id: `plan-${planDate}`,
        planDate,
        photoPath: photoPath ?? null,
        photoUrl: photoPreviewUrl,
        confirmed: true,
        tasks,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (planDate === todayDate) {
        setTodayPlan(plan);
      } else {
        setConfirmedTomorrow(plan);
      }
      if (photoPreviewUrl) setPhotoPreviewUrl(photoPreviewUrl);

      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        void Promise.all([apiGetTodayPlan(), apiGetTomorrowPlan()])
          .then(async ([todayRes, tomorrowRes]) => {
            const tomorrow = await withPhotoUrl(tomorrowRes.plan);
            const today = withFallbackPhoto(
              await withPhotoUrl(todayRes.plan),
              tomorrow,
            );
            if (today) setTodayPlan(today);
            if (tomorrow?.confirmed) setConfirmedTomorrow(tomorrow);
            else if (tomorrowRes) setConfirmedTomorrow(null);
            applyHydratedPhotos(today, tomorrow);
          })
          .catch(() => undefined);
      }
    },
    [
      draftTasks,
      photoPreviewUrl,
      todayDate,
      demoMode,
      applyHydratedPhotos,
    ],
  );

  const confirmTomorrowPlan = useCallback(
    (photoPath?: string | null) => {
      confirmPlanForDate(tomorrowDate, photoPath);
    },
    [confirmPlanForDate, tomorrowDate],
  );

  const refreshRewards = useCallback(async () => {
    if (demoMode || !hasApiBaseUrl() || !isLoggedIn()) return;
    try {
      const week = await apiGetWeekProgress();
      const nextWeek = weekFromApi(week);
      writeWalletCache(nextWeek.wallet);
      setWalletReady(true);
      setWeekly(nextWeek);
      if (week.recentClaims) {
        setClaims(
          week.recentClaims.map((c) => ({
            id: c.id,
            weekStart: week.weekStart,
            choice: c.choice,
            claimedAt: c.claimedAt,
            fulfilled: c.fulfilled,
          })),
        );
      }
    } catch {
      /* ignore */
    }
  }, [demoMode]);

  const claimReward = useCallback(
    (choice: RewardChoice, amount?: number) => {
      const weekStart = weekStartMonday(todayDate);
      const claim: RewardClaim = {
        id: `claim-${Date.now()}`,
        weekStart,
        choice,
        claimedAt: new Date().toISOString(),
        fulfilled: false,
      };
      setClaims((c) => [claim, ...c]);
      setWeekly((w) => {
        const spend =
          choice === "cash"
            ? amount ?? 0
            : choice === "date_with_emon" || choice === "date_with_arin"
              ? w.extraDateCost
              : choice === "date_tour_arin"
                ? 1000
                : choice === "date_room_arin"
                  ? 1500
                  : choice === "chocolate"
                    ? 150
                    : choice === "makeup"
                      ? 1000
                      : choice === "outfit"
                        ? 2000
                        : 1000;
        const balance = Math.max(0, w.wallet.balance - spend);
        const isDate =
          choice === "date_with_emon" ||
          choice === "date_with_arin" ||
          choice === "date_tour_arin" ||
          choice === "date_room_arin";
        const claimedChoices = isDate
          ? [...(w.claimedChoicesThisMonth ?? []), choice]
          : (w.claimedChoicesThisMonth ?? []);
        return {
          ...w,
          claimedChoice: choice,
          dateClaimedThisMonth:
            choice === "date_with_emon" || choice === "date_with_arin"
              ? true
              : w.dateClaimedThisMonth,
          claimedChoicesThisMonth: claimedChoices,
          dateEligible:
            choice === "date_with_emon" || choice === "date_with_arin"
              ? false
              : !w.dateClaimedThisMonth && balance >= w.extraDateCost,
          wallet: {
            earned: w.wallet.earned,
            spent: w.wallet.spent + spend,
            balance,
          },
          recentClaims: [
            {
              id: claim.id,
              choice,
              pointsSpent: spend,
              tkAmount: choice === "cash" ? spend : null,
              claimedAt: claim.claimedAt,
              fulfilled: false,
            },
            ...w.recentClaims,
          ],
        };
      });
    },
    [todayDate],
  );

  const addNote = useCallback(
    (
      body: string,
      meta?: {
        id?: string;
        authorRole?: UserRole | null;
        authorName?: string | null;
        createdBy?: string;
      },
    ) => {
      setNotes((n) => [
        {
          id: meta?.id ?? `note-${Date.now()}`,
          body,
          createdAt: new Date().toISOString(),
          createdBy: meta?.createdBy ?? meta?.authorRole ?? "emon",
          authorRole: meta?.authorRole ?? null,
          authorName: meta?.authorName ?? null,
        },
        ...n.filter((x) => x.id !== meta?.id),
      ]);
    },
    [],
  );

  const fulfillClaim = useCallback((id: string) => {
    setClaims((c) =>
      c.map((x) =>
        x.id === id
          ? { ...x, fulfilled: true, fulfilledAt: new Date().toISOString() }
          : x,
      ),
    );
  }, []);

  const carryForwardUnfinished = useCallback(() => {
    setTodayPlan((plan) => {
      if (!plan) return plan;
      return plan;
    });
  }, []);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setTodayPlan(createDemoTodayPlan());
    setDraftTasks(createDemoDraftTasks());
    setPhotoPreviewUrl(DEMO_NOTEBOOK_SVG);
    setConfirmedTomorrow(null);
    setWeekly(createDemoWeekly());
    setNotes(createDemoNotes());
    setClaims([]);
    setExtractError(null);
    setExtracting(false);
  }, []);

  const addQuickTask = useCallback(
    async (opts: { title: string; startTime?: string; asFrog?: boolean }) => {
      const trimmed = opts.title.trim();
      if (!trimmed) return;

      if (!demoMode && hasApiBaseUrl() && isLoggedIn()) {
        await apiAddTask({
          title: trimmed,
          planDate: "today",
          isFrog: Boolean(opts.asFrog),
          startTime: opts.startTime?.trim() || null,
          firstFiveMinutes: opts.asFrog
            ? "Start with two quiet minutes — open it and begin"
            : null,
          tags: ["Personal"],
        });
        await refreshLive();
        return;
      }

      setTodayPlan((plan) => {
        const full =
          opts.startTime &&
          !trimmed.toLowerCase().startsWith(opts.startTime.toLowerCase())
            ? `${opts.startTime} ${trimmed}`
            : trimmed;
        const task: StudyTask = {
          id: `quick-${Date.now()}`,
          title: full,
          tags: ["Personal"],
          isFrog: Boolean(opts.asFrog),
          firstFiveMinutes: opts.asFrog
            ? "Start with two quiet minutes — open it and begin"
            : null,
          completed: false,
          completedAt: null,
          uncertain: false,
          sortOrder: plan?.tasks.length ?? 0,
        };
        if (!plan) {
          return {
            id: `plan-${todayDate}`,
            planDate: todayDate,
            photoPath: null,
            photoUrl: null,
            confirmed: true,
            tasks: [{ ...task, isFrog: true }],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }
        let tasks = [...plan.tasks];
        if (task.isFrog) tasks = tasks.map((t) => ({ ...t, isFrog: false }));
        else if (!tasks.some((t) => t.isFrog)) task.isFrog = true;
        tasks.push(task);
        return {
          ...plan,
          confirmed: true,
          tasks: tasks.map((t, i) => ({ ...t, sortOrder: i })),
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [demoMode, refreshLive, todayDate],
  );

  const value: DiaryContextValue = {
    demoMode,
    demoBanner: demoMode ? DEMO_BANNER : null,
    todayDate,
    tomorrowDate,
    todayPlan,
    tomorrowDraft: {
      photoPreviewUrl,
      tasks: draftTasks,
      extracting,
      extractError,
      confirmedPlan: confirmedTomorrow,
    },
    score,
    weekly,
    streak,
    mood,
    setMood,
    notes,
    claims,
    tick,
    hydrated,
    walletReady,
    notesReady,
    setTaskCompleted,
    toggleTask,
    taskCelebration,
    clearTaskCelebration,
    refreshLive,
    syncError,
    clearSyncError,
    setDraftTasks,
    setDraftPhoto: setPhotoPreviewUrl,
    setExtracting,
    setExtractError,
    mergeExtractedTasks,
    confirmTomorrowPlan,
    confirmPlanForDate,
    beginNotebookEdit,
    endNotebookEdit,
    claimReward,
    refreshRewards,
    addNote,
    fulfillClaim,
    carryForwardUnfinished,
    resetDemo,
    addQuickTask,
  };

  return (
    <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>
  );
}

export function useDiary() {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error("useDiary must be used within DiaryProvider");
  return ctx;
}
