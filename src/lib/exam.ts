import type { ExtractedTaskDraft } from "./types";
import { blockTitle } from "./schedule";
export type Chapter = {
  name: string;
  state: "New" | "Weak" | "Revised";
  review: string;
};
export type Exam = {
  id: string;
  name: string;
  date: string;
  start: string;
  chapters: Chapter[];
  scores: number[];
  mistakes: string[];
  lesson: string;
  from: string;
  until: string;
  days: number[];
};
export function examRows(exams: Exam[], date: string): ExtractedTaskDraft[] {
  const rows: ExtractedTaskDraft[] = [];
  const add = (title: string) =>
    rows.push({
      clientId: "exam-" + rows.length,
      title,
      tags: ["HSC"],
      isFrog: rows.length === 0,
      uncertain: false,
    });
  for (const e of [...exams].sort((a, b) => a.date.localeCompare(b.date))) {
    if (date < e.start || date > e.date) continue;
    const due = e.chapters
      .filter((c) => c.state !== "Revised" || (c.review && c.review <= date))
      .sort((a, b) => Number(b.state === "Weak") - Number(a.state === "Weak"));
    if (due.length) add(e.name + " · Revise " + due[0].name);
    if (
      e.lesson &&
      e.from &&
      e.until &&
      e.days.includes(new Date(date + "T12:00:00Z").getUTCDay())
    )
      add(blockTitle(e.lesson, e.from, e.until));
    if (e.mistakes.length) add(e.name + " · Review mistakes");
  }
  return rows.slice(0, 30);
}
export function readExams(owner: string): Exam[] {
  try {
    return JSON.parse(localStorage.getItem("frogo-exams-" + owner) || "[]");
  } catch {
    return [];
  }
}
