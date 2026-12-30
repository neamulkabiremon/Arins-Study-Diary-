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
