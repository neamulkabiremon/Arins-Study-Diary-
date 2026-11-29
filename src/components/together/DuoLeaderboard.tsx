"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
    label: "Frog done",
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
    label: "Week stars",
    hint: "Study Stars this week",
    format: (n) => `${n}`,
    valueOf: (p) => p.weekStars,
  },
  {
    id: "month",
    label: "Month points",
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
      avatarDataUrl: myRole === "arin" ? me?.avatarDataUrl ?? null : null,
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
      avatarDataUrl: myRole === "emon" ? me?.avatarDataUrl ?? null : null,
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

  const rows = useMemo(() => {
    return CATEGORIES.map((cat) => {
      const scored = people.map((p) => ({
        person: p,
        value: cat.valueOf(p),
      }));
      const max = Math.max(0, ...scored.map((s) => s.value));
      const leaders = scored.filter((s) => s.value === max && max > 0);
      const winnerRole =
        leaders.length === 1 ? leaders[0]!.person.role : null;
      return { cat, scored, winnerRole, tie: leaders.length > 1 && max > 0 };
    });
  }, [people]);

  const winCounts = useMemo(() => {
    const counts: Record<string, number> = { arin: 0, emon: 0 };
    for (const row of rows) {
      if (row.winnerRole) counts[row.winnerRole] = (counts[row.winnerRole] ?? 0) + 1;
    }
    return counts;
  }, [rows]);

  const ahead =
    (winCounts.arin ?? 0) === (winCounts.emon ?? 0)
      ? null
      : (winCounts.arin ?? 0) > (winCounts.emon ?? 0)
        ? people.find((p) => p.role === "arin")
        : people.find((p) => p.role === "emon");

  if (loading) {
    return <p className="text-sm text-ink-muted">Loading board…</p>;
  }

  if (error) {
    return (
      <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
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

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[1.35rem] bg-gradient-to-br from-lavender-soft via-[#f7f0fb] to-gold-soft/50 px-4 py-4 shadow-soft sm:px-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-lavender-deep">
          Soft leaderboard
        </p>
        <h2 className="mt-1 font-display text-xl text-ink sm:text-2xl">
          {ahead
            ? `${firstName(ahead)} leads today`
            : "Neck and neck — keep going"}
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Wins across streak, stars, Frog, and today&apos;s plan
          {planDate ? ` · ${planDate}` : ""}.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {people.map((p) => {
            const wins = winCounts[p.role] ?? 0;
            const isMe = me?.role === p.role;
            const leading = ahead?.role === p.role;
            return (
              <div
                key={p.id}
                className={[
                  "rounded-2xl bg-white/80 px-3 py-3 ring-1",
                  leading
                    ? "ring-gold shadow-card"
                    : "ring-lavender-soft/80",
                ].join(" ")}
              >
                <div className="flex items-center gap-2">
                  <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-lavender text-sm font-bold text-white">
                    {p.avatarDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.avatarDataUrl}
                        alt=""
                        className="absolute inset-0 h-full w-full max-w-none object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        {firstName(p).slice(0, 1)}
                      </span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {firstName(p)}
                      {isMe ? " · you" : ""}
                      {leading ? " · ahead" : ""}
                    </p>
                    <p className="text-[11px] font-semibold text-lavender-deep">
                      {wins} categor{wins === 1 ? "y" : "ies"}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <ul className="space-y-2.5">
        {rows.map(({ cat, scored, winnerRole, tie }) => (
          <li
            key={cat.id}
            className="rounded-2xl bg-card px-4 py-3 shadow-card ring-1 ring-lavender-soft/80"
          >
            <div className="mb-2.5 flex items-baseline justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-ink">{cat.label}</p>
                <p className="text-[11px] text-ink-muted">{cat.hint}</p>
              </div>
              <p className="text-[11px] font-semibold text-lavender-deep">
                {tie
                  ? "Tie"
                  : winnerRole
                    ? `${firstName(people.find((p) => p.role === winnerRole)!)} leads`
                    : "—"}
              </p>
            </div>
            <div className="space-y-2">
              {scored
                .slice()
                .sort((a, b) => b.value - a.value)
                .map(({ person, value }) => {
                  const max = Math.max(1, ...scored.map((s) => s.value));
                  const width = Math.round((value / max) * 100);
                  const lead = winnerRole === person.role && !tie;
                  return (
                    <div key={person.id} className="min-w-0">
                      <div className="mb-0.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink">
                          {firstName(person)}
                          {lead ? " ★" : ""}
                        </span>
                        <span className="tabular-nums text-ink-muted">
                          {cat.format(value)}
                          {cat.id === "today" && person.today.total
                            ? ` · ${person.today.done}/${person.today.total}`
                            : ""}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-lavender-soft/80">
                        <div
                          className={[
                            "h-full rounded-full transition-[width] duration-500",
                            lead ? "bg-lavender" : "bg-lavender-mid/80",
                          ].join(" ")}
                          style={{ width: `${width}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </li>
        ))}
      </ul>

      <p className="px-1 text-center text-[11px] leading-relaxed text-ink-muted">
        Soft scoreboard — cheer each other, don&apos;t keep score forever.
      </p>
    </div>
  );
}
