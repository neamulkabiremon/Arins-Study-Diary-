import assert from "node:assert/strict";
import { interviewBank } from "../backend/src/interview-bank";
import {
  essentials,
  interviewOrder,
  coreAnswers,
} from "../src/lib/interview-plan";
const ids = interviewBank.map((_, i) => i);
const order = interviewOrder(ids);
assert.deepEqual(order.slice(0, 10), essentials);
assert.deepEqual(
  [...order].sort((a, b) => a - b),
  ids,
);
assert.deepEqual(
  essentials.map((i) => interviewBank[i].q),
  [
    "Introduce yourself?",
    "Walk me through your education since secondary school?",
    "What do you do now?",
    "Why do you need a master’s degree?",
    "Why France?",
    "Why not continue your studies in Bangladesh?",
    "Which university and exact programme are you discussing today?",
    "Why this programme specifically?",
    "Who will fund your studies?",
    "What are your short-term goals after graduation?",
  ],
);
for (const id of essentials) assert(coreAnswers[id].every(Boolean));
import { interviewExample, exampleCount } from "../src/lib/interview-examples";
import { dailyInterview, rehearsals } from "../src/lib/interview-plan";
assert.equal(exampleCount, ids.length);
for (const i of ids) {
  const { answer, tip } = interviewExample(i);
  assert(answer.trim() && tip.trim() && !answer.includes("["));
}
for (const r of rehearsals) {
  assert.equal(new Set(r.ids).size, 10);
  assert(r.ids.every((i) => ids.includes(i)));
}
assert.deepEqual(dailyInterview(ids, [], [], []), [0, 25, 3]);
assert.deepEqual(dailyInterview(ids, [140], [140], [140, 0]), [140, 25, 3]);
assert.equal(new Set(dailyInterview(ids, ids, ids, ids)).size, 3);
console.log(
  exampleCount,
  "examples, daily selection and focused rehearsals passed",
);
