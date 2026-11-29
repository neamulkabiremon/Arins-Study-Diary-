import { Readable } from "stream";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { dhakaTomorrowString } from "../dates.js";
import { json, parseJsonBody } from "../http.js";
import { photoBucket, plans } from "../mongo.js";
import { uploadBodySchema } from "../schema.js";

const MAX_BYTES = 8 * 1024 * 1024;

const bodySchema = uploadBodySchema.extend({
  /** YYYY-MM-DD Asia/Dhaka — defaults to tomorrow (Plan tomorrow flow). */
  planDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** notebook links to plan; fulfillment + receipt are standalone proofs/images. */
  kind: z.enum(["notebook", "fulfillment", "receipt"]).optional().default("notebook"),
});

function extFor(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "jpg";
}

/**
 * Stores notebook photos in MongoDB GridFS (no S3 required for this private app).
 * Path shape: notebooks/{planDate}/{ownerId}/{timestamp}.{ext}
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
  const ext = extFor(body.mimeType);
  const filename =
    kind === "fulfillment"
      ? `fulfillment/${user.id}/${Date.now()}.${ext}`
      : kind === "receipt"
        ? `receipts/${user.id}/${Date.now()}.${ext}`
      : `notebooks/${planDate}/${user.id}/${Date.now()}.${ext}`;

  const bucket = await photoBucket();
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
    },
  });

  await new Promise<void>((resolve, reject) => {
    Readable.from(bytes)
      .pipe(uploadStream)
      .on("finish", () => resolve())
      .on("error", reject);
  });

  const fileId = String(uploadStream.id);

  if (kind === "notebook") {
    // Link photo only to the planDate being planned (today OR tomorrow).
    // Do not stamp the photo onto the other day — that left Today showing a new
    // notebook with yesterday's tasks (and blanked previews after replace).
    const col = await plans();
    const now = new Date();
    await col.updateOne(
      { ownerId: user.id, planDate },
      {
        $set: {
          ownerId: user.id,
          planDate,
          photoFileId: fileId,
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
      folder:
        kind === "fulfillment"
          ? `fulfillment/${user.id}`
          : kind === "receipt"
            ? `receipts/${user.id}`
          : `notebooks/${planDate}`,
      filename,
      signedUrl: null,
    },
    event,
  );
}
