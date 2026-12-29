import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser, type AuthUser } from "../auth.js";
import { json } from "../http.js";
import { preferSignedUrl } from "../media/config.js";
import { signMediaUrl } from "../media/sign.js";
import {
  ObjectId,
  claims,
  mediaObjects,
  moneyTransactions,
  photoBucket,
  plans,
  users,
} from "../mongo.js";

/** Month grid of confirmed notebook photos (own or partner via ?who=partner). */
export async function handlePhotoGallery(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const qs = event.queryStringParameters ?? {};
  const month =
    qs.month && /^\d{4}-\d{2}$/.test(qs.month)
      ? qs.month
      : new Date().toISOString().slice(0, 7);
  let ownerId = user.id;
  if (qs.who === "partner") {
    const { getPartner } = await import("../partner.js");
    const partner = await getPartner(user.id, user.role);
    if (!partner) {
      return json(404, { error: "Partner not found" }, event);
    }
    const doc=await (await users()).findOne({_id:new ObjectId(partner.id)});
    if(!doc||doc.nudgePrefs?.shareNotebook !== true)return json(200,{month,items:[]},event);
    ownerId = partner.id;
  }

  const start = `${month}-01`;
  const end = `${month}-31`;
  const rows = await (
    await plans()
  )
    .find({
      ownerId,
      confirmed: true,
      photoFileId: { $nin: [null, ""] },
      planDate: { $gte: start, $lte: end },
    })
    .project({ planDate: 1, photoFileId: 1, photoS3Key: 1, tasks: 1 })
    .sort({ planDate: -1 })
    .toArray();

  return json(
    200,
    {
      month,
      items: rows.map((r) => ({
        planDate: r.planDate,
        photoFileId: r.photoFileId,
        photoS3Key: r.photoS3Key ?? null,
        taskCount: Array.isArray(r.tasks) ? r.tasks.length : 0,
      })),
    },
    event,
  );
}

async function assertCanViewOwner(user: AuthUser, ownerId: string | undefined,fileId:string) {
  if (!ownerId) return false;
  if (ownerId === user.id) return true;
  const { getPartner } = await import("../partner.js");
  const partner = await getPartner(user.id, user.role);
  if(!partner||partner.id!==ownerId)return false;
  const owner=await (await users()).findOne({_id:new ObjectId(ownerId)});
  if(!owner||owner.nudgePrefs?.shareNotebook !== true)return false;
  return !!await (await plans()).findOne({ownerId,confirmed:true,photoFileId:fileId},{projection:{_id:1}});
}

async function resolveS3Key(fileId: string): Promise<{
  s3Key: string | null;
  ownerId: string | null;
  mimeType: string;
}> {
  try {
    const oid = ObjectId.createFromHexString(fileId);
    const media = await (await mediaObjects()).findOne({ _id: oid });
    if (media?.s3Key) {
      return {
        s3Key: media.s3Key,
        ownerId: media.ownerId,
        mimeType: media.mimeType || "image/jpeg",
      };
    }
  } catch {
    /* not an ObjectId */
  }

  const plan = await (
    await plans()
  ).findOne({ photoFileId: fileId }, { projection: { ownerId: 1, photoS3Key: 1 } });
  if (plan?.photoS3Key) {
    return {
      s3Key: plan.photoS3Key,
      ownerId: plan.ownerId,
      mimeType: "image/jpeg",
    };
  }

  const claim = await (
    await claims()
  ).findOne(
    { fulfillPhotoId: fileId },
    { projection: { ownerId: 1, fulfillPhotoS3Key: 1 } },
  );
  if (claim?.fulfillPhotoS3Key) {
    return {
      s3Key: claim.fulfillPhotoS3Key,
      ownerId: claim.ownerId,
      mimeType: "image/jpeg",
    };
  }

  const tx = await (
    await moneyTransactions()
  ).findOne(
    { receiptFileId: fileId },
    { projection: { createdBy: 1, receiptS3Key: 1 } },
  );
  if (tx?.receiptS3Key) {
    return {
      s3Key: tx.receiptS3Key,
      ownerId: (tx.createdBy as string) || null,
      mimeType: "image/jpeg",
    };
  }

  return { s3Key: null, ownerId: null, mimeType: "image/jpeg" };
}

/**
 * Dual-read: prefer short-lived CloudFront/S3 signed URL; fall back to GridFS data URL.
 * Auth: owner or duo partner.
 */
export async function handleGetPhoto(
  event: APIGatewayProxyEventV2,
  fileId: string,
) {
  const user = await requireUser(event);
  let _id: ObjectId;
  try {
    _id = ObjectId.createFromHexString(fileId);
  } catch {
    return json(400, { error: "Invalid file id." }, event);
  }

  const resolved = await resolveS3Key(fileId);

  if (preferSignedUrl() && resolved.s3Key) {
    if (!(await assertCanViewOwner(user, resolved.ownerId ?? undefined,fileId))) {
      return json(403, { error: "Forbidden" }, event);
    }
    const signed = await signMediaUrl(resolved.s3Key);
    if (signed) {
      return json(
        200,
        {
          mimeType: resolved.mimeType,
          url: signed.url,
          expiresAt: signed.expiresAt,
          via: signed.via,
          dataUrl: null,
        },
        event,
      );
    }
  }

  // GridFS fallback (legacy + dual until migrate completes)
  const bucket = await photoBucket();
  const files = await bucket.find({ _id }).toArray();
  const meta = files[0];
  if (!meta) {
    return json(404, { error: "Photo not found" }, event);
  }
  const ownerId = meta.metadata?.ownerId as string | undefined;
  if (!(await assertCanViewOwner(user, ownerId,fileId))) {
    return json(403, { error: "Forbidden" }, event);
  }

  // If GridFS exists but S3 key was missing from index, try derived dual key via media doc only.
  // (Phase 3 migrate fills media_objects / photoS3Key.)

  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    bucket
      .openDownloadStream(_id)
      .on("data", (c: Buffer) => chunks.push(c))
      .on("error", reject)
      .on("end", () => resolve());
  });

  const buffer = Buffer.concat(chunks);
  const mime =
    (meta.metadata?.mimeType as string | undefined) || "image/jpeg";
  return json(
    200,
    {
      mimeType: mime,
      dataUrl: `data:${mime};base64,${buffer.toString("base64")}`,
      url: null,
      expiresAt: null,
      via: "gridfs",
    },
    event,
  );
}
