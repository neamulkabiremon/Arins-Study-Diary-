"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import {
  apiGetLeaderboard,
  hasApiBaseUrl,
  type LeaderboardPerson,
} from "@/lib/api";
import { isDemoMode } from "@/lib/mode";
import { getSessionUser } from "@/lib/session";

type Category = {
  id: string;
  label: string;
  hint: string;
  format: (n: number) => string;
  valueOf: (p: LeaderboardPerson) => number;
};

const CATEGORIES: Category[] = [
  {
    id: "today",
    label: "Today's plan",
    hint: "% done",
    format: (n) => `${n}%`,
    valueOf: (p) => p.today.pct,
  },
  {
    id: "frog",
    label: "Main Frog",
    hint: "first hard task",
    format: (n) => (n ? "Yes" : "Not yet"),
    valueOf: (p) => (p.today.frogDone ? 1 : 0),
  },
  {
    id: "streak",
    label: "Streak",
    hint: "days in a row",
    format: (n) => `${n}`,
    valueOf: (p) => p.streak,
  },
  {
    id: "stars",
    label: "Weekly stars",
    hint: "Study Stars this week",
    format: (n) => `${n}`,
    valueOf: (p) => p.weekStars,
  },
  {
    id: "month",
    label: "Monthly points",
    hint: "earned this month",
    format: (n) => `${n}`,
    valueOf: (p) => p.monthEarned,
  },
];

function firstName(p: LeaderboardPerson) {
  return p.displayName.split(/\s+/)[0] || (p.role === "emon" ? "Emon" : "Arin");
}

function demoPeople(): LeaderboardPerson[] {
  const me = getSessionUser();
  const myRole = me?.role ?? "arin";
  return [
    {
      id: "demo-arin",
      role: "arin",
      displayName: myRole === "arin" ? me?.displayName || "Arin" : "Arin Mahi",
      email: "arin@demo",
      avatarDataUrl: myRole === "arin" ? (me?.avatarDataUrl ?? null) : null,
      streak: 4,
      weekStars: 2,
      monthEarned: 420,
      walletBalance: 180,
      today: {
        hasPlan: true,
        done: 5,
        total: 8,
        pct: 63,
        score: 71,
        studyStar: false,
        frogDone: true,
        frogTitle: "French chapter",
      },
    },
    {
      id: "demo-emon",
      role: "emon",
      displayName: myRole === "emon" ? me?.displayName || "Emon" : "Emon",
      email: "emon@demo",
      avatarDataUrl: myRole === "emon" ? (me?.avatarDataUrl ?? null) : null,
      streak: 2,
      weekStars: 1,
      monthEarned: 310,
      walletBalance: 164,
      today: {
        hasPlan: true,
        done: 6,
        total: 12,
        pct: 50,
        score: 73,
        studyStar: true,
        frogDone: true,
        frogTitle: "Mastering AI",
      },
    },
  ];
}

export function DuoLeaderboard() {
  const me = getSessionUser();
  const [people, setPeople] = useState<LeaderboardPerson[]>([]);
  const [planDate, setPlanDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (isDemoMode() || !hasApiBaseUrl()) {
      setPeople(demoPeople());
      setPlanDate(new Date().toISOString().slice(0, 10));
      setLoading(false);
      return;
    }
    try {
      const res = await apiGetLeaderboard();
      setPeople(res.people);
      setPlanDate(res.planDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load board");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onVis = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVis);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(poll);
    };
  }, [load]);

  if (loading) {
    return <p className="text-sm text-ink-muted">Loading board…</p>;
  }

  if (error) {
    return (
      <p
        className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800"
        role="alert"
      >
        {error}
      </p>
    );
  }

  if (people.length < 2) {
    return (
      <p className="rounded-2xl bg-lavender-soft/50 px-4 py-6 text-center text-sm text-ink-muted">
        Leaderboard needs both of you signed up.
      </p>
    );
  }

  const pair = people.slice(0, 2);
  const rows = CATEGORIES.map((cat) => {
    const values = pair.map(cat.valueOf);
    const winner = values[0] === values[1] ? -1 : values[0] > values[1] ? 0 : 1;
    return { cat, values, winner };
  });
  const wins = pair.map((_, i) => rows.filter((r) => r.winner === i).length);
  const ahead = wins[0] === wins[1] ? null : pair[wins[0] > wins[1] ? 0 : 1];
  return (
    <section className="overflow-hidden rounded-3xl bg-card shadow-card ring-1 ring-lavender-soft">
      <div className="bg-gradient-to-br from-lavender-soft via-[#f6effb] to-gold-soft/60 p-4 text-center">
        <p className="text-xs font-semibold text-lavender-deep">
          {planDate} · 5 categories
        </p>
        <h2 className="font-display text-2xl mt-1">
          {ahead ? firstName(ahead) + " leads" : "Even so far"}
        </h2>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 mt-4">
          {pair.map((person, i) => (
            <div
              key={person.id}
              className={
                "min-w-0 " +
                (i ? "col-start-3 row-start-1" : "col-start-1 row-start-1")
              }
            >
              <div
                className={
                  "mx-auto grid h-12 w-12 place-items-center overflow-hidden rounded-full border-2 border-white font-display text-xl shadow-soft " +
                  (i ? "bg-leaf text-white" : "bg-lavender-deep text-white")
                }
              >
                {person.avatarDataUrl ? (
                  <Image
                    unoptimized
                    width={48}
                    height={48}
                    className="w-full h-full object-cover"
                    alt=""
                    src={person.avatarDataUrl}
                  />
                ) : (
                  firstName(person)[0]
                )}
              </div>
              <p className="mt-1 font-semibold break-words">
                {firstName(person)}
                {person.id === me?.id ? " · you" : ""}
              </p>
            </div>
          ))}
          <div className="col-start-2 row-start-1">
            <p className="font-display text-4xl tabular-nums">
              {wins[0]} – {wins[1]}
            </p>
            <p className="text-xs text-ink-muted">Categories won</p>
          </div>
        </div>
      </div>
      <div className="px-4 divide-y divide-lavender-soft">
        {rows.map(({ cat, values, winner }) => (
          <div key={cat.id} className="py-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 text-sm">
              {pair.map((person, i) => (
                <div
                  key={person.id}
                  className={
                    (i
                      ? "col-start-3 row-start-1 text-right "
                      : "col-start-1 row-start-1 ") +
                    (winner === i
                      ? "font-bold " + (i ? "text-leaf" : "text-lavender-deep")
                      : "text-ink-muted")
                  }
                >
                  <span className="sr-only">{firstName(person)} </span>
                  {cat.id === "today" && !person.today.hasPlan
                    ? "No plan"
                    : cat.format(values[i])}
                  {cat.id === "today" && person.today.hasPlan && (
                    <span className="block text-xs">
                      {person.today.done}/{person.today.total} tasks
                    </span>
                  )}
                </div>
              ))}
              <span className="col-start-2 row-start-1 font-semibold text-center text-xs">
                {cat.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 mt-2" aria-hidden>
              {values.map((v, i) => (
                <div key={i} className="h-1.5 rounded-full bg-ivory-deep">
                  <div
                    className={
                      "h-full rounded-full " +
                      (i ? "bg-leaf ml-auto" : "bg-lavender")
                    }
                    style={{
                      width:
                        (100 * v) /
                          Math.max(1, ...values, cat.id === "today" ? 100 : 0) +
                        "%",
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-muted px-4 pb-4">
        Each lead counts once. Ties earn neither side a point.
      </p>
    </section>
  );
}
