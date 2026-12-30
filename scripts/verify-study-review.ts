import assert from "node:assert/strict";
import { reviewPrompt, reviewed } from "../src/lib/study-review";
const model = "global.anthropic.claude-opus-4-6-v1";
const items = [
  {
    q: "2 + 2?",
    options: ["3", "4", "5", "6"],
    correct: 1,
    why: "private rationale",
  },
];
const input = reviewPrompt(items, "Math", "");
assert(!input.includes("private rationale"));
assert(!input.includes('"correct"'));
const answer = { i: 0, answer: 1, why: "Two pairs make four." };
const raw = JSON.stringify([answer]);
assert.equal(reviewed(items, raw, model)[0].why, answer.why);
assert.throws(() => reviewed(items, raw, "global.anthropic.claude-sonnet-4-6"));
assert.throws(() => reviewed(items, "[]", model));
for (const invalid of [{ i: 1 }, { answer: 2 }, { answer: -1 }, { why: "" }]) {
  assert.throws(() =>
    reviewed(items, JSON.stringify([{ ...answer, ...invalid }]), model),
  );
}
console.log("Independent review safeguards passed");
const reasons = ["One too few", "Two pairs", "One too many", "Three pairs"];
const reviewedWithReasons = reviewed(
  items,
  JSON.stringify([{ ...answer, reasons }]),
  model,
)[0];
assert.deepEqual(JSON.parse(reviewedWithReasons.why), [answer.why, reasons]);
assert.equal(
  reviewed(
    items,
    JSON.stringify([{ ...answer, reasons: reasons.slice(1) }]),
    model,
  )[0].why,
  answer.why,
);
