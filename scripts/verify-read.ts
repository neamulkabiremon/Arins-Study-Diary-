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
