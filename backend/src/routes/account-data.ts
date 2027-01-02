import type { APIGatewayProxyEventV2 } from "aws-lambda";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { getDb, users, ObjectId } from "../mongo.js";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { mediaBucket } from "../media/config.js";

const owned = [
  "study_snapshots",
  "practice_tracks",
  "daily_plans",
  "daily_awards",
  "reward_claims",
  "wishlist_items",
  "frog_projects",
  "frog_conversations",
  "frog_memories",
  "evening_closes",
];
const authored = ["date_plans", "encouragement_notes"];
const filters = (id: string): Array<[string, Record<string, string>]> => [
  ["interview_meter",{_id:id}],
  ...owned.map(
    (name) => [name, { ownerId: id }] as [string, Record<string, string>],
  ),
  ...authored.map(
    (name) => [name, { authorId: id }] as [string, Record<string, string>],
  ),
];

export async function accountData(event: APIGatewayProxyEventV2) {
  const me = await requireUser(event);
  const db = await getDb(),
    col = await users(),
    _id = new ObjectId(me.id);
  const doc = await col.findOne({ _id });
  if (!doc) return json(401, { error: "Sign in again." }, event);
  if (event.requestContext.http.method === "GET") {
    const records: Record<string, unknown> = {
      profile: {
        email: doc.email,
        name: doc.displayName,
        created: doc.createdAt,
        preferences: doc.nudgePrefs,
        productivity: doc.productivity,
      },
    };
    for (const [name, query] of filters(me.id)) {
      records[name] = await db
        .collection(name)
        .find(query, {
          projection: {
            lastRemoval: 0,
            photoS3Key: 0,
            fulfillPhotoS3Key: 0,
            paymentNumber: 0,
          },
        })
        .toArray();
    }
    if (Buffer.byteLength(JSON.stringify(records)) > 5_000_000)
      return json(
        413,
        {
          error:
            "This account exceeds the single download limit. Export tasks separately from Review.",
        },
        event,
      );
    return json(200, records, event);
  }
  if (me.role !== "member")
    return json(
      403,
      { error: "This account is managed by the administrator." },
      event,
    );
  const input = z
    .object({
      password: z.string().min(1).max(128),
      confirmation: z.literal("DELETE"),
    })
    .parse(parseJsonBody(event));
  if (!(await bcrypt.compare(input.password, doc.passwordHash)))
    return json(403, { error: "Check your current password." }, event);
  const session = db.client.startSession();
  try {
    await session.withTransaction(async () => {
      const removed = await col.deleteOne(
        { _id, role: "member", passwordHash: doc.passwordHash },
        { session },
      );
      if (removed.deletedCount !== 1)
        throw new Error("Account changed during request");
      await col.updateMany(
        { partnerId: me.id },
        { $unset: { partnerId: "", pairedAt: "", frogAccess: "", "nudgePrefs.shareTasks": "" } },
        { session },
      );
      for (const [name, query] of filters(me.id))
        await db.collection(name).deleteMany(query, { session });
      await db
        .collection("partner_invites")
        .deleteMany(
          { $or: [{ inviterId: me.id }, { usedBy: me.id }] },
          { session },
        );
      await db
        .collection("gmail_connections")
        .deleteMany({ userId: me.id }, { session });
      await db
        .collection("mail_log")
        .deleteMany(
          { ownerId: me.id },
          { session },
        );
      await db
        .collection("removed_member_media")
        .insertOne({ ownerId: me.id, createdAt: new Date() }, { session });
    });
  } finally {
    await session.endSession();
  }
  return json(200, { deleted: true }, event);
}

// Bound physical file removal per tick. A failed S3 request leaves its index for retry.
export async function cleanRemovedMemberMedia() {
  const db = await getDb(),
    jobs = db.collection("removed_member_media");
  const job = await jobs.findOne({}, { sort: { createdAt: 1 } });
  if (!job || !ObjectId.isValid(job.ownerId)) return;
  const ownerId = String(job.ownerId);
  if (await (await users()).findOne({ _id: new ObjectId(ownerId) })) return;
  const media = db.collection("media_objects");
  const batch = await media.find({ ownerId }).limit(8).toArray();
  const bucket = mediaBucket();
  const client = new S3Client({});
  for (const row of batch) {
    if (row.s3Key) {
      if (!bucket || !row.s3Key.includes("/" + ownerId + "/"))
        throw new Error("Unexpected member media path");
      await client.send(
        new DeleteObjectCommand({ Bucket: bucket, Key: row.s3Key }),
      );
    }
    await media.deleteOne({ _id: row._id, ownerId });
  }
  const files = db.collection("notebook_photos.files");
  const list = await files
    .find({ "metadata.ownerId": ownerId })
    .limit(8)
    .toArray();
  for (const file of list) {
    await db
      .collection("notebook_photos.chunks")
      .deleteMany({ files_id: file._id });
    await files.deleteOne({ _id: file._id, "metadata.ownerId": ownerId });
  }
  if (!batch.length && !list.length) await jobs.deleteOne({ _id: job._id });
}
