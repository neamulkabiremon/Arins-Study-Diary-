import type { Unit, Mock } from "./hsc";
import { schedule, examDate } from "./january";

export type Evidence = {
  id: string;
  chapter: string;
  title: string;
  type: "Textbook" | "College" | "Board";
  ref: string;
  text: string;
};
export const libraryKey = (owner: string) =>
  "practice:" + owner + ":question-library";
export function rankTopics(units: Unit[], sources: Evidence[]) {
  return units
    .map((unit) => {
      const scores = unit.e.scores.filter(
        (a) => a.total > 0 && a.points >= 0 && a.points <= a.total,
      );
      const paper = scores.filter((a) => a.kind === "Paper").at(-1);
      const quiz = scores
        .filter(
          (a) => a.kind === "AI" && a.total >= 10 && !a.ref.startsWith("Retry"),
        )
        .at(-1);
      const weak = [paper, quiz]
        .filter((a) => a && a.points / a.total < 0.8)
        .sort((a, b) => a!.points / a!.total - b!.points / b!.total)[0];
      const count = new Set(
        sources
          .filter(
            (s) =>
              s.chapter === unit.key &&
              s.title === unit.title &&
              s.type === "College",
          )
          .map((s) => s.ref.trim().toLowerCase()),
      ).size;
      const risk = weak
        ? 100 + Math.round(100 * (1 - weak.points / weak.total))
        : 0;
      const weight =
        risk +
        (unit.e.priority ? 60 : 0) +
        Math.min(3, count) * 12 +
        (!paper && !quiz ? 15 : 0) +
        (!unit.e.done ? 5 : 0);
      const reason = [
        weak
          ? (weak.kind === "Paper" ? "Paper" : "Quiz") +
            " " +
            weak.points +
            "/" +
            weak.total
          : !paper && !quiz
            ? "No scored test yet"
            : "Practice target met",
        unit.e.priority ? "Starred" : "",
        count ? count + " saved college references" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      return { unit, weight, reason };
    })
    .sort((a, b) => b.weight - a.weight);
}
export function tomorrowPlan(
  today: string,
  units: Unit[],
  sources: Evidence[],
) {
  const next = schedule.find((s) => examDate(s.day) > today);
  if (!next) return;
  const ranked = rankTopics(
    units
      .filter((u) => u.p.id === next.id)
      .sort((a, b) => {
        const index = (u: Unit) => {
          const i = next.units.indexOf(u.index + 1);
          return i < 0 ? 999 : i;
        };
        return index(a) - index(b);
      }),
    sources,
  );
  const focus = ranked[0];
  if (!focus) return;
  const { unit } = focus;
  return {
    focus,
    title:
      unit.p.subject +
      " " +
      (unit.p.part || "") +
      " · " +
      unit.title +
      " · " +
      (next.id.startsWith("en") || next.id.startsWith("bn")
        ? "Write one answer, check and revise"
        : "10 MCQs + one written problem, correct each mistake"),
  };
}
export function mockResult(mock: Mock) {
  const total = mock.parts.reduce((s, p) => s + p.max, 0),
    score = mock.parts.reduce((s, p) => s + p.earned, 0);
  const weakest = [...mock.parts].sort(
    (a, b) => a.earned / a.max - b.earned / b.max,
  )[0];
  return {
    score,
    total,
    weakest,
    gap: Math.max(0, total / 2 - score),
  };
}

export function citedPlan(
  raw: string,
  evidence: { id: number; text: string }[],
) {
  const data = JSON.parse(
    raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1),
  );
  if (
    !Array.isArray(data.skills) ||
    !data.skills.length ||
    data.skills.length > 3 ||
    ![data.plan, data.exercise, data.check, data.limits].every(
      (v) => typeof v === "string" && v.trim(),
    )
  )
    throw Error("Incomplete analysis");
  const skills = data.skills.map(
    ({ id, quote, skill }: { id: number; quote: string; skill: string }) => {
      const record = evidence.find((e) => e.id === id);
      if (
        !record ||
        typeof skill !== "string" ||
        !skill.trim() ||
        typeof quote !== "string" ||
        quote.trim().length < 5 ||
        !record.text.includes(quote)
      )
        throw Error("Unsupported reference");
      return "- [" + id + "] " + skill + " · “" + quote + "”";
    },
  );
  return [
    skills.join("\n"),
    "**৩০ মিনিটের পরিকল্পনা** " + data.plan,
    "**অনুশীলন** " + data.exercise,
    "**যাচাই** " + data.check,
    "**সীমাবদ্ধতা** " + data.limits,
  ].join("\n\n");
}
