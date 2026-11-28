import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaDateString } from "../dates.js";
import { json, parseJsonBody } from "../http.js";
import { awards, ObjectId, users } from "../mongo.js";
import { moodSchema } from "../schema.js";

export async function handleSetMood(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { mood } = moodSchema.parse(parseJsonBody(event));
  const today = dhakaDateString();
  const now = new Date();

  const awardCol = await awards();
  await awardCol.updateOne(
    { ownerId: user.id, awardDate: today },
    {
      $set: {
        ownerId: user.id,
        awardDate: today,
        mood,
        updatedAt: now,
      },
      $setOnInsert: {
        score: 0,
        studyStar: false,
        fullPlan: false,
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const userCol = await users();
  await userCol.updateOne(
    { _id: new ObjectId(user.id) },
    {
      $set: {
        moodToday: mood,
        moodDate: today,
        lastActive: now,
      },
    },
  );

  return json(200, { ok: true, mood, date: today }, event);
}
