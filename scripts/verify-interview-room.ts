import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { getDb } from "../backend/src/mongo";
import { reserve, snapshot } from "../backend/src/routes/studio-meter";
import { prompt } from "../backend/src/routes/narrate";
async function test() {
  assert(/^mongodb:\/\/127\.0\.0\.1:\d+$/.test(process.env.MONGODB_URI ?? ""));
  assert(process.env.MONGODB_DB_NAME === "studio_test");
  const id = randomUUID();
  const col = (await getDb()).collection<{
    _id: string;
    policy?: { minutes: number; cents: number; premium: boolean };
    month?: string;
    day?: string;
    seconds?: number;
    micro?: number;
  }>("interview_meter");
  try {
    assert(
      prompt.safeParse({
        track: "interview",
        language: "en",
        alternate: false,
        premium: true,
        text: "Good morning.",
      }).success,
    );
    assert(await reserve(id, 0, 125, true));
    assert.equal(snapshot(await col.findOne({ _id: id })).micro, 3750);
    await col.updateOne(
      { _id: id },
      { $set: { policy: { minutes: 1, cents: 10, premium: false } } },
    );
    assert(!(await reserve(id, 0, 10, true)));
    assert.equal(
      (
        await Promise.all(Array.from({ length: 10 }, () => reserve(id, 15, 0)))
      ).filter(Boolean).length,
      4,
    );
    assert(!(await reserve(id, 1, 0)));
    assert.equal(snapshot(await col.findOne({ _id: id })).seconds, 60);
    await col.updateOne({ _id: id }, { $set: { day: "2000-01-01" } });
    assert(!(await reserve(id, 40, 0)));
    assert(await reserve(id, 30, 0));
    await col.updateOne({ _id: id }, { $set: { month: "2000-01" } });
    assert(await reserve(id, 0, 20));
    assert.equal(snapshot(await col.findOne({ _id: id })).micro, 320);
    console.log(
      "Passed voice controls, simultaneous reservations and daily/monthly rollover",
    );
  } finally {
    await col.deleteOne({ _id: id });
  }
}
test().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
