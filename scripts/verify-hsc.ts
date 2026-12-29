import assert from "node:assert/strict";
import {
  chapters,
  stats,
  initialTracker,
  papers,
  subjects,
  until,
  queue,
} from "../src/lib/hsc";
const d = initialTracker(),
  units = papers.flatMap((p) => chapters(d, p));
assert.equal(subjects.length, 7);
assert.equal(papers.length, 13);
assert.equal(until(d.deadline, "2026-12-29"), 6);
assert.equal(new Set(units.map((u) => u.key)).size, units.length);
assert.equal(stats(units).coverage, 0);
const a = units[0].e;
a.done = "2026-12-29";
a.reviews = [a.done, a.done, a.done];
a.scores.push({ date: a.done, kind: "AI", points: 5, total: 5, ref: "MCQ" });
assert.equal(stats(units).tested, 0);
assert.equal(stats(units).marks, null);
a.scores.push({ date: a.done, kind: "Paper", points: 3, total: 10, ref: "Q1" });
assert.equal(stats(units).marks, 30);
assert.equal(stats(units).remaining, 4 * (units.length - 1));
a.scores.push({ date: a.done, kind: "Paper", points: 9, total: 10, ref: "Q2" });
assert.equal(stats(units).marks, 90);
assert(!queue(units).includes(units[0]));
a.hidden = true;
assert.equal(stats(units).tested, 0);
assert.equal(stats(units).total, units.length - 1);
console.log("HSC checks passed", units.length);
