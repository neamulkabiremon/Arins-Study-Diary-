import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireRole } from "../auth.js";
import { flagsFromUser, resolveFeatureFlags } from "../feature-flags.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, users } from "../mongo.js";
import { adminFeatureFlagsSchema } from "../schema.js";

export async function handleSetFeatureFlags(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const body = adminFeatureFlagsSchema.parse(parseJsonBody(event));

  let _id: ObjectId;
  try {
    _id = new ObjectId(body.userId);
  } catch {
    return json(400, { error: "Invalid user id." }, event);
  }

  const col = await users();
  const existing = await col.findOne({ _id });
  if (!existing) {
    return json(404, { error: "User not found." }, event);
  }

  const features = resolveFeatureFlags({...flagsFromUser(existing),...body.features});
  await col.updateOne({ _id }, { $set: { featureFlags: features } });

  return json(
    200,
    {
      ok: true,
      userId: body.userId,
      role: existing.role,
      features,
    },
    event,
  );
}
