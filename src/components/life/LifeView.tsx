"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  apiCheckHabit,
  apiDeleteGoal,
  apiDeleteHabit,
  apiListGoals,
  apiListHabits,
  apiUpsertGoal,
  apiUpsertHabit,
  hasApiBaseUrl,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import {DraftStep} from "@/components/DraftStep";
import {getSessionUser, isLoggedIn } from "@/lib/session";

type Habit = {
  id: string;
  title: string;
  checkedToday?: boolean;
};
type Goal = {
  id: string;
  title: string;
  targetNote?: string | null;
  done: boolean;
};

const DEMO_HABITS_KEY = "arin-habits-demo-v1";
const DEMO_GOALS_KEY = "arin-goals-demo-v1";

export function LifeView() {
  const { demoMode } = useDiary();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [habitTitle, setHabitTitle] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const habitKey="frogo-goals-"+(demoMode?"demo":getSessionUser()?.id);
 const [links,setLinks]=useState<Record<string,string>>(()=>{try{return JSON.parse(localStorage.getItem(habitKey)||"{}")}catch{return {}}});
  const live = !demoMode && hasApiBaseUrl() && isLoggedIn();

  const load = useCallback(async () => {
    setError(null);
    try {
      if (live) {
        const [h, g] = await Promise.all([apiListHabits(), apiListGoals()]);
        setHabits(h.habits??[]);
        setGoals(g.goals??[]);
        return;
      }
      try {
        setHabits(JSON.parse(localStorage.getItem(DEMO_HABITS_KEY) || "[]"));
        setGoals(JSON.parse(localStorage.getItem(DEMO_GOALS_KEY) || "[]"));
      } catch {
        setHabits([]);
        setGoals([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load");
    }
  }, [live]);

  useEffect(() => {
    void load();
  }, [load]);

  function persistDemo(nextHabits: Habit[], nextGoals: Goal[]) {
    localStorage.setItem(DEMO_HABITS_KEY, JSON.stringify(nextHabits));
    localStorage.setItem(DEMO_GOALS_KEY, JSON.stringify(nextGoals));
  }

  async function addHabit() {
    const title = habitTitle.trim();
    if (!title) return;
    setBusy(true);
    try {
      if (live) {
        await apiUpsertHabit({ title });
        await load();
      } else {
        const next = [
          { id: `h-${Date.now()}`, title, checkedToday: false },
          ...habits,
        ];
        setHabits(next);
        persistDemo(next, goals);
      }
      setHabitTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add habit");
    } finally {
      setBusy(false);
    }
  }

  async function toggleHabit(h: Habit) {
    const checked = !h.checkedToday;
    if (live) {
      await apiCheckHabit(h.id, checked);
      await load();
      return;
    }
    const next = habits.map((x) =>
      x.id === h.id ? { ...x, checkedToday: checked } : x,
    );
    setHabits(next);
    persistDemo(next, goals);
  }

  async function addGoal() {
    const title = goalTitle.trim();
    if (!title) return;
    setBusy(true);
    try {
      if (live) {
        await apiUpsertGoal({ title });
        await load();
      } else {
        const next = [
          {
            id: `g-${Date.now()}`,
            title,
            done: false,
          },
          ...goals,
        ];
        setGoals(next);
        persistDemo(habits, next);
      }
      setGoalTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add goal");
    } finally {
      setBusy(false);
    }
  }

  async function toggleGoal(g: Goal) {
    if (live) {
      await apiUpsertGoal({ id: g.id, title: g.title, done: !g.done });
      await load();
      return;
    }
    const next = goals.map((x) =>
      x.id === g.id ? { ...x, done: !x.done } : x,
    );
    setGoals(next);
    persistDemo(habits, next);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-[2rem] text-ink sm:text-4xl">
          Habits & goals
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Simple checkboxes — not a second productivity app. Partner mode stays
          optional under Together.
        </p>
      </header>

      {error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : null}

      <section className="rounded-[1.35rem] border border-lavender-soft bg-card p-4 shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
          Daily habits
        </p>
        <div className="mt-3 flex gap-2">
          <input
            aria-label="New habit" value={habitTitle}
            onChange={(e) => setHabitTitle(e.target.value)}
            placeholder="e.g. Review five flashcards after breakfast"
            className="flex-1 rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm outline-none focus:border-lavender"
          />
          <Button className="!py-2" disabled={busy} onClick={() => void addHabit()}>
            Add
          </Button>
        </div>
        <ul className="mt-3 space-y-2">
          {habits.map((h) => (
            <li
              key={h.id}
              className="flex items-center gap-3 rounded-xl bg-ivory px-3 py-2"
            >
              <input
                type="checkbox"
                aria-label={h.title} checked={Boolean(h.checkedToday)}
                onChange={() => void toggleHabit(h)}
                className="h-4 w-4"
              />
              <div className="flex-1 min-w-0"><strong>{h.title}</strong>
{goals.length>0&&<select className="field" aria-label={"Goal for "+h.title} value={links[h.id]||""} onChange={e=>{const next={...links,[h.id]:e.target.value};setLinks(next);localStorage.setItem(habitKey,JSON.stringify(next))}}><option value="">No linked goal</option>{goals.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select>}
<DraftStep label="Add to tomorrow’s draft" title={[h.title,goals.find(g=>g.id===links[h.id])?.title].filter(Boolean).join(" · ")}/></div>
              <button
                type="button"
                className="text-xs text-ink-muted"
                onClick={() =>
                  void (live
                    ? apiDeleteHabit(h.id).then(load)
                    : (() => {
                        const next = habits.filter((x) => x.id !== h.id);
                        setHabits(next);
                        persistDemo(next, goals);
                      })())
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[1.35rem] border border-lavender-soft bg-card p-4 shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-lavender-deep">
          Goals
        </p>
        <div className="mt-3 flex gap-2">
          <input
            aria-label="New goal" value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="e.g. Complete six physics chapters by Friday"
            className="flex-1 rounded-xl border border-lavender-soft bg-ivory px-3 py-2 text-sm outline-none focus:border-lavender"
          />
          <Button className="!py-2" disabled={busy} onClick={() => void addGoal()}>
            Add
          </Button>
        </div>
        <ul className="mt-3 space-y-2">
          {goals.map((g) => (
            <li
              key={g.id}
              className="flex items-center gap-3 rounded-xl bg-ivory px-3 py-2"
            >
              <input
                type="checkbox"
                checked={g.done}
                onChange={() => void toggleGoal(g)}
                className="h-4 w-4"
              />
              <span
                className={[
                  "flex-1 text-sm font-semibold text-ink",
                  g.done ? "line-through opacity-60" : "",
                ].join(" ")}
              >
                {g.title}
              </span>
              <button
                type="button"
                className="text-xs text-ink-muted"
                onClick={() =>
                  void (live
                    ? apiDeleteGoal(g.id).then(load)
                    : (() => {
                        const next = goals.filter((x) => x.id !== g.id);
                        setGoals(next);
                        persistDemo(habits, next);
                      })())
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
