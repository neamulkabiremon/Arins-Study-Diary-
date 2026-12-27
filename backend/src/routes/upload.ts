import { Readable } from "stream";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { dhakaTomorrowString } from "../dates.js";
import { json, parseJsonBody } from "../http.js";
import {
  canWriteGridFs,
  canWriteS3,
  photoStorageMode,
} from "../media/config.js";
import { buildMediaS3Key, extForMime, newMediaObjectId } from "../media/keys.js";
import { putMediaObject, sha256Hex } from "../media/s3.js";
import { ObjectId, mediaObjects, photoBucket, plans } from "../mongo.js";
import { uploadBodySchema } from "../schema.js";

const MAX_BYTES = 8 * 1024 * 1024;

const bodySchema = uploadBodySchema.extend({
  stageOnly: z.boolean().optional(),
  /** YYYY-MM-DD Asia/Dhaka — defaults to tomorrow (Plan tomorrow flow). */
  planDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** notebook links to plan; fulfillment + receipt are standalone proofs/images. */
  kind: z.enum(["notebook", "fulfillment", "receipt"]).optional().default("notebook"),
});

/**
 * Dual-write notebook/receipt/fulfillment photos:
 * - gridfs / dual → Mongo GridFS (legacy id)
 * - s3 / dual → private S3
 * Logical fileId stays a stable ObjectId string for existing clients.
 */
export async function handleUpload(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = bodySchema.parse(parseJsonBody(event));
  const bytes = Buffer.from(body.data, "base64");
  if (bytes.length > MAX_BYTES) {
    return json(400, { error: "File too large (max 8 MB)" }, event);
  }

  const kind = body.kind ?? "notebook";
  const planDate = body.planDate ?? dhakaTomorrowString();
  const writeGs = canWriteGridFs();
  const writeS3 = canWriteS3();
  if (!writeGs && !writeS3) {
    return json(
      500,
      { error: "Photo storage is not configured (PHOTO_STORAGE / MEDIA_BUCKET)." },
      event,
    );
  }

  const sha256 = sha256Hex(bytes);
  const ext = extForMime(body.mimeType);
  const mode = photoStorageMode();
  let fileId: string;
  let gridFsId: string | null = null;

  if (writeGs) {
    const bucket = await photoBucket();
    const filename =
      kind === "fulfillment"
        ? `fulfillment/${user.id}/${Date.now()}.${ext}`
        : kind === "receipt"
          ? `receipts/${user.id}/${Date.now()}.${ext}`
          : `notebooks/${planDate}/${user.id}/${Date.now()}.${ext}`;
    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        ownerId: user.id,
        planDate: kind === "notebook" ? planDate : undefined,
        mimeType: body.mimeType,
        contentType: body.mimeType,
        folder:
          kind === "fulfillment"
            ? `fulfillment/${user.id}`
            : kind === "receipt"
              ? `receipts/${user.id}`
              : `notebooks/${planDate}`,
        kind,
        sha256,
      },
    });
    await new Promise<void>((resolve, reject) => {
      Readable.from(bytes)
        .pipe(uploadStream)
        .on("finish", () => resolve())
        .on("error", reject);
    });
    fileId = String(uploadStream.id);
    gridFsId = fileId;
  } else {
    fileId = String(newMediaObjectId());
  }

  let s3Key: string | null = null;
  if (writeS3) {
    s3Key = buildMediaS3Key({
      kind,
      ownerId: user.id,
      fileId,
      mimeType: body.mimeType,
      planDate: kind === "notebook" ? planDate : undefined,
    });
    await putMediaObject({
      key: s3Key,
      body: bytes,
      mimeType: body.mimeType,
      metadata: {
        ownerId: user.id,
        kind,
        mimeType: body.mimeType,
        gridFsId: gridFsId || "",
        fileId,
        sha256,
        planDate: kind === "notebook" ? planDate : "",
      },
    });
  }

  const storage =
    writeGs && writeS3 ? "dual" : writeS3 ? "s3" : "gridfs";
  const now = new Date();
  const oid = ObjectId.createFromHexString(fileId);

  if (s3Key || body.stageOnly) {
    await (
      await mediaObjects()
    ).updateOne(
      { _id: oid },
      {
        $set: {
          ownerId: user.id,
          kind,
          mimeType: body.mimeType,
          s3Key: s3Key ?? "",
          sha256,
          bytes: bytes.length,
          gridFsId,
          storage,
          planDate: kind === "notebook" ? planDate : null,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }

  if (kind === "notebook" && !body.stageOnly) {
    await (
      await plans()
    ).updateOne(
      { ownerId: user.id, planDate },
      {
        $set: {
          ownerId: user.id,
          planDate,
          photoFileId: fileId,
          photoStorage: storage,
          photoS3Key: s3Key,
          photoSha256: sha256,
          updatedAt: now,
        },
        $setOnInsert: {
          confirmed: false,
          tasks: [],
          createdAt: now,
        },
      },
      { upsert: true },
    );
  }

  return json(
    200,
    {
      path: fileId,
      fileId,
      planDate: kind === "notebook" ? planDate : null,
      kind,
      storage,
      s3Key,
      sha256,
      folder:
        kind === "fulfillment"
          ? `fulfillment/${user.id}`
          : kind === "receipt"
            ? `receipts/${user.id}`
            : `notebooks/${planDate}`,
      filename: s3Key || `${fileId}.${ext}`,
      signedUrl: null,
      mode,
    },
    event,
  );
}
