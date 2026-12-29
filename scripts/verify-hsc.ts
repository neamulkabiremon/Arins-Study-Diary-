import { mergeTracker } from "../src/lib/hsc-merge";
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
const first = initialTracker(),
  second = initialTracker();
const checked = { done: "2026-12-29", reviews: ["2026-12-29"], scores: [] };
first.entries["en2-1"] = checked;
assert.deepEqual(mergeTracker(null, initialTracker(), first), first);
assert.deepEqual(mergeTracker(null, first, initialTracker()), first);
second.entries["physics1-0"] = checked;
const both = mergeTracker(null, first, second)!;
assert.equal(Object.keys(both.entries).length, 2);
const undone = structuredClone(both);
undone.entries["en2-1"] = { reviews: [], scores: [] };
const other = structuredClone(both);
other.entries["physics1-0"].priority = true;
const result = mergeTracker(both, undone, other)!;
assert.equal(result.entries["en2-1"].done, undefined);
assert.equal(result.entries["physics1-0"].priority, true);
first.extra.en2 = ["My chapter"];
second.extra.en2 = ["Other chapter"];
const offset = papers.find((p) => p.id === "en2")!.chapters.length;
first.entries["en2-" + offset] = checked;
assert.deepEqual(
  mergeTracker(null, first, second)?.entries["en2-" + (offset + 1)],
  checked,
);
console.log("HSC sync checks passed");
