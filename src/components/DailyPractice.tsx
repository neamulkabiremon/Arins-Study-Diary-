"use client";
import { studyDay } from "@/lib/french-plan";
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
  tasks.sort((a, b) => a.rank - b.rank);
  const list = tasks.slice(0, 3);
  if (!list.length && !due) return null;
  return (
    <section className="rounded-3xl bg-emerald-950 p-5 space-y-3 text-white">
      <p className="text-xs tracking-widest uppercase text-emerald-100">
        Today · {list.reduce((s, t) => s + t.mins, 0) + (due ? 5 : 0)} min plan
      </p>
      <h2 className="font-display text-2xl text-white">
        {getSessionUser()?.displayName?.split(" ")[0] || "Your"} · Study plan
      </h2>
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
      {due > 0 && (
        <button className="text-left min-h-11 underline" onClick={onReview}>
          Recall {Math.min(5, due)} due cards · 5 min →
        </button>
      )}
    </section>
  );
}
