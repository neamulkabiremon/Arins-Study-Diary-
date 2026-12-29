import assert from "node:assert/strict";
import { chapters, initialTracker, papers, type Mock } from "../src/lib/hsc";
import {
  mockResult,
  tomorrowPlan,
  rankTopics,
} from "../src/lib/college-practice";
import { mergeTracker } from "../src/lib/hsc-merge";
const base = initialTracker();
const units = papers.flatMap((p) => chapters(base, p));
const next = () => tomorrowPlan("2027-01-03", units, [])?.focus.unit.key;
assert.equal(next(), "ict-2");
const target = units.find((u) => u.key === "ict-0")!;
target.e.scores.push({
  date: "2026-12-29",
  kind: "AI",
  points: 2,
  total: 10,
  ref: "Exam MCQ",
});
assert.equal(next(), target.key);
target.e.scores.push({
  date: "2026-12-29",
  kind: "AI",
  points: 10,
  total: 10,
  ref: "Retry MCQ",
});
assert.equal(rankTopics(units, [])[0].unit.key, target.key);
assert.equal(tomorrowPlan("2027-01-04", units, [])?.focus.unit.p.id, "en1");
assert.equal(tomorrowPlan("2027-01-25", units, []), undefined);
const m: Mock = {
  id: "a",
  date: "2027-01-01",
  paper: "physics1",
  parts: [
    { name: "Written", earned: 8, max: 50 },
    { name: "MCQ", earned: 5, max: 25 },
    { name: "Practical", earned: 13, max: 25 },
  ],
};
const res = mockResult(m);
assert.equal(res.score, 26);
assert.equal(res.gap, 24);
assert.equal(res.weakest.name, "Written");
const merged = mergeTracker(
  base,
  { ...base, mocks: [m] },
  { ...base, mocks: [{ ...m, id: "b" }] },
);
assert.equal(merged?.mocks?.length, 2);
console.log(
  "Passed exam dates, priority, retries, mock component gaps and concurrent sync",
);
import { citedPlan } from "../src/lib/college-practice";
const evidence = [{ id: 1, text: "Binary uses two digits." }];
const citation = (quote: string, id: number) =>
  JSON.stringify({
    skills: [{ id, quote, skill: "Binary" }],
    plan: "Study",
    exercise: "Practice",
    check: "Compare",
    limits: "One source",
  });
assert(citedPlan(citation("Binary uses", 1), evidence).includes("Binary uses"));
assert.throws(() => citedPlan(citation("Fabricated quote", 1), evidence));
assert.throws(() => citedPlan(citation("Binary uses", 2), evidence));
