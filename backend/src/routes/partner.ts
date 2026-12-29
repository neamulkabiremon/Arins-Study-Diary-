import { createHash, randomBytes } from "node:crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, partnerInvites, users } from "../mongo.js";
import { getPartner } from "../partner.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hashCode(code: string) {
  return createHash("sha256").update(code.trim().toLowerCase()).digest("hex");
}

function appBaseUrl() {
  return (
    process.env.DIARY_APP_URL?.replace(/\/+$/, "") ||
    "https://www.frogoday.com"
  );
}

const acceptSchema = z.object({
  code: z.string().min(8).max(64),
});

/** POST /partner/invite — create a fresh invite link (revokes prior pending). */
export async function handleCreatePartnerInvite(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  if (user.partnerId || user.partner) {
    return json(409, { error: "You already have a partner." }, event);
  }

  const code = randomBytes(12).toString("base64url");
  const codeHash = hashCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  const col = await partnerInvites();

  // Revoke any open invites from this user
  await col.updateMany(
    {
      inviterId: user.id,
      usedAt: null,
      revokedAt: null,
    },
    { $set: { revokedAt: now } },
  );

  await col.insertOne({
    codeHash,
    inviterId: user.id,
    createdAt: now,
    expiresAt,
    usedBy: null,
    usedAt: null,
    revokedAt: null,
  });

  const link = `${appBaseUrl()}/join/${code}`;
  return json(
    200,
    {
      code,
      link,
      expiresAt: expiresAt.toISOString(),
    },
    event,
  );
}

/** GET /partner/invite — current pending invite (code not re-shown). */
export async function handleGetPartnerInvite(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const partner = await getPartner(user.id, user.role);
  if (partner) {
    return json(
      200,
      {
        partner,
        invite: null,
      },
      event,
    );
  }

  const pending = await (
    await partnerInvites()
  ).findOne(
    {
      inviterId: user.id,
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { sort: { createdAt: -1 } },
  );

  return json(
    200,
    {
      partner: null,
      invite: pending
        ? {
            expiresAt: pending.expiresAt.toISOString(),
            createdAt: pending.createdAt.toISOString(),
            // Code is only returned at create time
            hasPending: true,
          }
        : null,
    },
    event,
  );
}

/** DELETE /partner/invite — revoke pending invite. */
export async function handleRevokePartnerInvite(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const now = new Date();
  await (
    await partnerInvites()
  ).updateMany(
    { inviterId: user.id, usedAt: null, revokedAt: null },
    { $set: { revokedAt: now } },
  );
  return json(200, { ok: true }, event);
}

/** POST /partner/accept { code } — join someone's invite. */
export async function handleAcceptPartnerInvite(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  if (user.role === "arin" || user.role === "emon") {
    return json(
      400,
      { error: "Legacy duo accounts are already paired." },
      event,
    );
  }
  if (user.partnerId || user.partner) {
    return json(409, { error: "You already have a partner." }, event);
  }

  const { code } = acceptSchema.parse(parseJsonBody(event));
  const codeHash = hashCode(code);
  const now = new Date();
  const inviteCol = await partnerInvites();

  const claimed = await inviteCol.findOneAndUpdate(
    {
      codeHash,
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now },
      inviterId: { $ne: user.id },
    },
    { $set: { usedAt: now, usedBy: user.id } },
    { returnDocument: "after" },
  );

  if (!claimed) {
    return json(
      400,
      { error: "Invite is invalid, expired, or already used." },
      event,
    );
  }

  const userCol = await users();
  const inviterId = claimed.inviterId;

  // Link both only if neither already has a partner
  const inviterOk = await userCol.findOneAndUpdate(
    {
      _id: new ObjectId(inviterId),
      $or: [{ partnerId: null }, { partnerId: { $exists: false } }],
    },
    { $set: { partnerId: user.id, pairedAt: now } },
    { returnDocument: "after" },
  );
  if (!inviterOk) {
    await inviteCol.updateOne(
      { _id: claimed._id },
      { $set: { usedAt: null, usedBy: null, revokedAt: now } },
    );
    return json(409, { error: "That person already has a partner." }, event);
  }

  const meOk = await userCol.findOneAndUpdate(
    {
      _id: new ObjectId(user.id),
      $or: [{ partnerId: null }, { partnerId: { $exists: false } }],
    },
    { $set: { partnerId: inviterId, pairedAt: now } },
    { returnDocument: "after" },
  );
  if (!meOk) {
    await userCol.updateOne(
      { _id: new ObjectId(inviterId) },
      { $unset: { partnerId: "", pairedAt: "" } },
    );
    await inviteCol.updateOne(
      { _id: claimed._id },
      { $set: { usedAt: null, usedBy: null, revokedAt: now } },
    );
    return json(409, { error: "You already have a partner." }, event);
  }

  const partner = await getPartner(user.id, user.role);
  return json(200, { ok: true, partner }, event);
}

/** DELETE /partner — unlink duo (both sides). */
export async function handleUnlinkPartner(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  if (user.role === "arin" || user.role === "emon") {
    return json(
      400,
      { error: "Legacy duo accounts stay linked." },
      event,
    );
  }

  const partner = await getPartner(user.id, user.role);
  const userCol = await users();
  await userCol.updateOne(
    { _id: new ObjectId(user.id) },
    { $unset: { partnerId: "", pairedAt: "", frogAccess: "", "nudgePrefs.shareTasks": "" } },
  );
  if (partner) {
    await userCol.updateOne(
      { _id: new ObjectId(partner.id) },
      { $unset: { partnerId: "", pairedAt: "", frogAccess: "", "nudgePrefs.shareTasks": "" } },
    );
  }
  return json(200, { ok: true }, event);
}
