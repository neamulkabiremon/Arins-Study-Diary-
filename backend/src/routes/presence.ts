import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { ObjectId } from "../mongo.js";
import { requireUser } from "../auth.js";
import { json } from "../http.js";
import { users } from "../mongo.js";

export async function handlePresence(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const col = await users();
  const now = new Date();
  await col.updateOne(
    { _id: new ObjectId(user.id) },
    { $set: { lastActive: now } },
  );
  return json(200, { ok: true, lastActive: now.toISOString() }, event);
}
