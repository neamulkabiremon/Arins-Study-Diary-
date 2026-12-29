import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { quizSchema } from "../src/routes/hsc-quiz.js";
for (const n of [1, 5, 10, 20, 30]) {
  const draft = {
    id: randomUUID(),
    date: "2026-12-29",
    mode: "Exam",
    started: Date.now(),
    items: Array.from({ length: n }, (_, i) => ({
      q: String(i),
      correct: 1,
      options: ["A", "B", "C", "D"],
      why: "Explanation",
    })),
    flags: Array(n).fill(false),
    answers: Array(n).fill(-1),
    submitted: false,
  };
  const final = {
    ...draft,
    submitted: true,
    answers: Array(n).fill(1),
    finished: Date.now(),
  };
  assert(quizSchema.safeParse(draft).success);
  assert(quizSchema.safeParse(final).success);
  for (const bad of [
    { flags: [] },
    { answers: draft.answers },
    { answers: Array(n).fill(4) },
    { items: [...draft.items, ...draft.items] },
  ])
    assert(!quizSchema.safeParse({ ...final, ...bad }).success);
}
console.log("Quiz drafts and completed attempts passed");
