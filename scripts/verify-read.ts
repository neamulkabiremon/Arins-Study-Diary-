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
