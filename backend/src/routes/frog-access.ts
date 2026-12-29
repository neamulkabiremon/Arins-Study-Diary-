import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, users } from "../mongo.js";
import { getPartnerDoc } from "../partner.js";
import type { UserDoc } from "../types.js";

export function frogAccess(owner: UserDoc, viewer: string) {
  const grant = owner.frogAccess;
  if (owner.nudgePrefs?.shareTasks === true)
    return { state: "shared", id: "preferences" };
  if (!grant || grant.viewer !== viewer) return { state: "private", id: null };
  return { state: grant.state, id: grant.id };
}
const schema = z.object({
  action: z.enum(["request", "cancel", "approve", "decline", "stop"]),
  partner: z.string(),
  id: z.string().nullable(),
});
export async function changeFrogAccess(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const input = schema.safeParse(parseJsonBody(event));
  if (!input.success) return json(400, { error: "Invalid request" }, event);
  const { action, partner, id } = input.data;
  const other = await getPartnerDoc(user.id, user.role);
  const col = await users();
  const me = await col.findOne({ _id: new ObjectId(user.id) });
  if (!me || !other || String(other._id) !== partner || partner === user.id)
    return json(403, { error: "Partner unavailable" }, event);
  const requesting = action === "request" || action === "cancel";
  const owner = requesting ? other : me;
  const viewer = requesting ? user.id : partner;
  const access = frogAccess(owner, viewer);
  const stale = () =>
    json(409, { error: "Sharing changed. Refresh Together." }, event);
  if (id !== access.id) return stale();
  const filter = {
    _id: owner._id,
    partnerId: owner.partnerId ?? null,
    pairedAt: owner.pairedAt ?? null,
    "frogAccess.state": owner.frogAccess?.state ?? null,
    "frogAccess.id": owner.frogAccess?.id ?? null,
  };
  if (action === "request") {
    if (access.state !== "private") return stale();
    const result = await col.updateOne(
      { ...filter, "nudgePrefs.shareTasks": { $ne: true } },
      { $set: { frogAccess: { id: randomUUID(), viewer, state: "pending" } } },
    );
    if (!result.matchedCount) return stale();
  } else {
    if (access.state !== (action === "stop" ? "shared" : "pending"))
      return stale();
    const result = await col.updateOne(
      filter,
      action === "approve"
        ? { $set: { "frogAccess.state": "shared" } }
        : action === "stop" && id === "preferences"
          ? {
              $unset: { frogAccess: "" },
              $set: { "nudgePrefs.shareTasks": false },
            }
          : { $unset: { frogAccess: "" } },
    );
    if (!result.matchedCount) return stale();
  }
  return json(200, { ok: true }, event);
}
