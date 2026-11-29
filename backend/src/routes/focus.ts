import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, users } from "../mongo.js";
import { focusSchema } from "../schema.js";

export async function handleFocus(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = focusSchema.parse(parseJsonBody(event));
  const col = await users();
  const now = new Date();

  if (body.action === "clear") {
    await col.updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { focusStatus: null, lastActive: now } },
    );
    return json(200, { ok: true, focusStatus: null }, event);
  }

  if (!body.taskId || !body.minutes) {
    return json(
      400,
      { error: "Start focus needs taskId and minutes (2, 25, or 50)." },
      event,
    );
  }

  const endsAt = new Date(now.getTime() + body.minutes * 60 * 1000);
  const focusStatus = {
    taskId: body.taskId,
    taskTitle: body.taskTitle ?? null,
    minutes: body.minutes,
    endsAt,
    startedAt: now,
  };

  await col.updateOne(
    { _id: new ObjectId(user.id) },
    { $set: { focusStatus, lastActive: now } },
  );

  return json(
    200,
    {
      ok: true,
      focusStatus: {
        ...focusStatus,
        endsAt: endsAt.toISOString(),
        startedAt: now.toISOString(),
      },
    },
    event,
  );
}
