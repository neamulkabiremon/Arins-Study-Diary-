"use client";
import { studyDay } from "@/lib/french-plan";
import { useState } from "react";
import type { Reading } from "@/lib/reading";
import { store } from "@/lib/practice";
import Link from "next/link";
import { read, after } from "@/lib/practice";
import { chapters, dailyChapters, papers, type Tracker } from "@/lib/hsc";
import type { Lesson } from "@/lib/french-sync";
import { getSessionUser } from "@/lib/session";
import type { usePracticeFlags } from "./PracticeLinks";

export default function DailyPractice({
  owner,
  flags,
  due,
  onReview,
}: {
  owner: string;
  flags: ReturnType<typeof usePracticeFlags>["flags"];
  due: number;
  onReview: () => void;
}) {
  const key = "practice:" + owner + ":",
    arin = getSessionUser()?.role === "arin";
  const [budget, set] = useState(() => read<number>(key + "minutes", 60)),
    [pin, prefer] = useState(() => read<string>(key + "pin", ""));
  const minutes = (v: number) => {
    if (Number.isInteger(v) && v >= 5 && v <= 240) {
      set(v);
      store(key + "minutes", v);
    }
  };
  const tasks: {
    label: string;
    href: string;
    detail: string;
    mins: number;
    rank: number;
  }[] = [];
  if (flags.hsc) {
    const data = read<Tracker | null>(key + "hsc2027", null);
    const pick =
      data &&
      dailyChapters(
        papers.flatMap((p) => chapters(data, p)),
        data.deadline,
        after(0),
      )[0];
    tasks.push({
      label: pick ? pick.u.p.subject + " · " + pick.u.title : "HSC science",
      href:
        "/practice/hsc" +
        (pick ? "?chapter=" + encodeURIComponent(pick.u.key) : ""),
      detail: pick?.reason || "Find your next chapter",
      mins: 20,
      rank: arin ? 2 : 8,
    });
  }
  if (flags.french) {
    const saved = read<Lesson[]>(key + "french:account", []);
    const day =
      Array.from({ length: 180 }, (_, i) => i + 1).find((n) => {
        const l = saved.find((v) => v.day === n);
        return !l || !l.reading || !l.speaking || !l.listening || !l.writing;
      }) || 180;
    tasks.push({
      label:
        saved.filter(
          (l) =>
            l.day <= 180 && l.reading && l.writing && l.speaking && l.listening,
        ).length === 180
          ? "French · Towards A2"
          : "French A1 · Study day " + studyDay(day),
      href: "/practice/french?resume=1",
      detail: "Listen, speak, read and write",
      mins: 60,
      rank: 4,
    });
  }
  for (const track of ["interview", "awsExam"] as const)
    if (flags[track]) {
      const draft = read<{
        mode: string;
        pos: number;
        rows: unknown[];
        until?: number;
      } | null>(key + track, null);
      const summary = read<{ weak: number; next: number } | null>(
        key + track + ":summary",
        null,
      );
      const detail = draft
        ? draft.mode +
          " · " +
          (draft.pos + 1) +
          "/" +
          draft.rows.length +
          " · local draft"
        : track === "interview"
          ? "Three questions · Speak, check and retry"
          : summary?.weak
            ? "Review " + summary.weak + " weak answers"
            : "Ten practice questions";
      tasks.push({
        label:
          (draft ? "Resume " : "") +
          (track === "interview" ? "France interview" : "AWS GenAI"),
        href: "/practice/" + track + (draft ? "" : "?daily=1"),
        detail,
        mins: draft?.until
          ? Math.max(1, Math.ceil((draft.until - Date.now()) / 60000))
          : 15,
        rank: draft?.until
          ? 0
          : draft
            ? 1
            : summary?.weak
              ? 3
              : track === "interview"
                ? 5
                : 6,
      });
    }
  const shelf = read<Reading[]>(key + "books", []);
  const pending =
    shelf.find((b) =>
      Object.values(b.journal ?? {}).some(
        (x) => x.mastery && x.mastery.due <= after(0),
      ),
    ) ?? shelf.find((b) => b.reviews?.some((x) => x.due <= after(0)));
  const recent = read(key + "books:last", "");
  const lesson =
    pending &&
    Object.values(pending.journal ?? {}).some(
      (x) => x.mastery && x.mastery.due <= after(0),
    );
  tasks.push({
    label: "Read",
    href: pending
      ? "/read?book=" + pending.id + (lesson ? "&lessonReview=1" : "&recall=1")
      : recent
        ? "/read?book=" + encodeURIComponent(recent)
        : "/read",
    detail: pending
      ? lesson
        ? "Revisit a lesson"
        : "Test your memory"
      : recent
        ? "Continue your book"
        : "Choose your first book",
    rank: pending ? 2 : 7,
    mins: 5,
  });
  const tag = (t: (typeof tasks)[number]) => t.href.split("?")[0];
  const priority = (t: (typeof tasks)[number]) =>
    tag(t) === pin && t.rank > 1 ? 1.5 : t.rank;
  tasks.sort((a, b) => priority(a) - priority(b));
  const list: typeof tasks = [];
  let left = budget;
  for (const [i, t] of tasks.entries()) {
    if (!left || list.length === 4) break;
    const mins =
      t.rank === 0
        ? Math.min(left, t.mins)
        : Math.min(
            left,
            t.mins,
            Math.max(
              5,
              Math.floor(left / (i === 0 && tasks.length > 1 ? 2 : 1) / 5) * 5,
            ),
          );
    if (mins < 5 && t.rank !== 0) continue;
    list.push({
      ...t,
      mins,
      detail:
        mins < t.mins
          ? t.rank === 0
            ? "Timed mock · " + t.mins + " min on clock"
            : t.rank === 1
              ? "Resume until your time is up"
              : tag(t) === "/practice/french"
                ? "Short block · start with listening"
                : "Short block · pause and resume later"
          : t.detail,
    });
    left -= mins;
  }
  const cards = due && left >= 5 ? 5 : 0;

  if (!list.length && !due) return null;
  return (
    <section className="rounded-3xl bg-emerald-950 p-5 space-y-3 text-white">
      <p className="text-xs tracking-widest uppercase text-emerald-100">
        Today · {list.reduce((s, t) => s + t.mins, 0) + cards} min plan
      </p>
      <h2 className="font-display text-2xl text-white">
        {getSessionUser()?.displayName?.split(" ")[0] || "Your"} · Study plan
      </h2>
      <div className="flex flex-wrap gap-2">
        {[10, 30, 60, 90].map((n) => (
          <button
            key={n}
            aria-pressed={budget === n}
            className="rounded-xl bg-white/10 aria-pressed:bg-white aria-pressed:text-emerald-950 min-h-11 px-3"
            onClick={() => minutes(n)}
          >
            {n}m
          </button>
        ))}
        <details className="w-full">
          <summary className="cursor-pointer py-2">
            Adjust time & priority
          </summary>
          <label>
            Minutes (5–240)
            <input
              className="field w-full text-ink"
              type="number"
              min={5}
              max={240}
              key={budget}
              defaultValue={budget}
              onBlur={(e) => minutes(+e.target.value)}
            />
          </label>
          <label>
            Prioritize after active sessions
            <select
              className="field w-full text-ink"
              value={pin}
              onChange={(e) => {
                prefer(e.target.value);
                store(key + "pin", e.target.value);
              }}
            >
              <option value="">Automatic</option>
              {tasks.map((t) => (
                <option key={tag(t)} value={tag(t)}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm">
            These blocks are suggested time limits. Timed mocks keep their own
            clock.
          </p>
        </details>
      </div>
      {list.map((t, i) => (
        <Link
          href={t.href}
          prefetch={false}
          key={t.href}
          className={
            "flex gap-3 items-center justify-between p-3 rounded-xl " +
            (i ? "bg-white/10 text-white" : "bg-emerald-50 text-emerald-950")
          }
        >
          <span>
            <strong className="block">{t.label}</strong>
            <small>{t.detail}</small>
          </span>
          <span className="text-sm shrink-0">{t.mins} min →</span>
        </Link>
      ))}
      {cards > 0 && (
        <button className="text-left min-h-11 underline" onClick={onReview}>
          Recall {Math.min(5, due)} due cards · 5 min →
        </button>
      )}
    </section>
  );
}
