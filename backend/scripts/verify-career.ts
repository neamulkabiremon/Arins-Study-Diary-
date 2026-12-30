import assert from "node:assert/strict";
import { awsBank } from "../src/aws-bank.js";
import { interviewBank } from "../src/interview-bank.js";
import { flagsFromUser } from "../src/feature-flags.js";
assert.equal(new Set(interviewBank.map((q) => q.q)).size, 200);
assert.equal(new Set(interviewBank.map((q) => q.category)).size, 17);
assert.equal(new Set(awsBank.map((q) => q.q)).size, 75);
assert.equal(new Set(awsBank.map((q) => q.task)).size, 20);
assert.deepEqual(
  [1, 2, 3, 4, 5].map(
    (d) => awsBank.filter((q) => q.task.startsWith(d + ".")).length,
  ),
  [23, 20, 15, 9, 8],
);
for (const q of awsBank) {
  assert.equal(new Set(q.options.map((o) => o.text)).size, 4);
  assert(q.options.every((o) => o.text && o.why));
  assert(q.options.some((o) => o.correct) && q.options.some((o) => !o.correct));
}
for (const role of ["arin", "emon"] as const) {
  assert(flagsFromUser({ role }).interview && flagsFromUser({ role }).awsExam);
  assert(
    !flagsFromUser({ role, featureFlags: { interview: false } }).interview,
  );
}
console.log("Career practice checks passed");
for (const role of ["arin", "emon"] as const) {
  for (const hsc of [true, false]) {
    const flags = flagsFromUser({ role, featureFlags: { hsc } });
    assert.equal(flags.hsc, hsc);
    assert(flags.interview && flags.awsExam);
  }
}
import { mockBank } from "../src/aws-mock.js";
assert.equal(mockBank.length, 75);
assert.equal(new Set([...awsBank, ...mockBank].map((v) => v.q)).size, 150);
for (const item of mockBank) {
  assert.equal(item.options.length, 4);
  assert.equal(item.options.filter((o) => o.correct).length, 1);
  assert(item.options.every((o) => o.text && o.why));
}
