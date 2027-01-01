import assert from "node:assert/strict";
import { units } from "../src/lib/french-a1";
assert.equal(units.length, 30);
for (const u of units) {
  assert(u.rule && u.name && u.task);
  assert.equal(u.pairs.length, 5);
  assert(u.pairs.every((p) => p.length === 2 && p.every(Boolean)));
  assert.equal(new Set(u.pairs.map((p) => p[1])).size, 5);
}
assert.equal(new Set(units.flatMap((u) => u.pairs.map((p) => p[0]))).size, 150);
console.log("30 units, 150 expressions, 30 reviews");
import { studyDay, endOfDay } from "../src/lib/french-plan";
const days = Array.from({ length: 180 }, (_, i) => studyDay(i + 1));
if (
  new Set(days).size !== 120 ||
  days.filter((_, i) => endOfDay(i + 1)).length !== 120 ||
  days.some((n, i) => n !== Math.floor(i / 6) * 4 + [1, 1, 2, 3, 3, 4][i % 6])
)
  throw Error("Incorrect A1 pacing");
console.log("120 study-day boundaries passed");
