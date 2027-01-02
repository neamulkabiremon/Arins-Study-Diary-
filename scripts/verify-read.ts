import { books } from "../src/lib/reading";
import { library } from "../backend/src/read-schema";
import assert from "node:assert/strict";
assert.equal(books.length, 10);
const rows = books.map(({ id, topic, ...guide }) => {
  assert(topic);
  return { id, guide };
});
assert(library.parse(rows));
assert(!library.safeParse([rows[0], rows[0]]).success);
assert(!library.safeParse([{ id: "invalid", reviews: [] }]).success);
console.log(books.length, "books validated");
import { courses } from "../src/lib/book-lessons";
for (const { id } of books) {
  const extra = courses[id];
  assert(extra?.length >= 10, id);
  assert.equal(new Set(extra.map((x) => x.name)).size, extra.length);
  library.parse([
    {
      id,
      extra,
      cursor: 0,
      journal: { "0": { response: "Done", done: "2027-01-01" } },
    },
  ]);
}
console.log(Object.values(courses).flat().length, "lessons");
assert(
  library.safeParse([
    {
      id: "atomic",
      view: "Lessons",
      journal: {
        0: {
          response: "",
          mastery: { attempts: 1, due: "2027-01-01", level: 1 },
        },
      },
    },
  ]).success,
);
import { awsBank } from "../backend/src/aws-bank";
const singles = awsBank.filter(
  (q) => q.options.filter((o) => o.correct).length === 1,
);
const longest = singles.filter(
  (q) =>
    q.options[0].text.length >
    Math.max(...q.options.slice(1).map((o) => o.text.length)),
);
console.log(longest.length, "longest correct of", singles.length);
assert(longest.length < 22);
assert(awsBank.every((q) => q.options.every((o) => o.text && o.why)));
