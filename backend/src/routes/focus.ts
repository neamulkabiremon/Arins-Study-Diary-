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

  const minutes = body.minutes ?? 25;
  if (![2, 15, 25, 50].includes(minutes)) {
    return json(400, { error: "minutes must be 2, 15, 25, or 50." }, event);
  }

  const taskId = (body.taskId || "free").trim() || "free";
  const endsAt = new Date(now.getTime() + minutes * 60 * 1000);
  const focusStatus = {
    taskId,
    taskTitle: body.taskTitle ?? (taskId === "free" ? "Studying" : null),
    minutes,
    endsAt,
    startedAt: now,
    note: body.note?.trim() || null,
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
