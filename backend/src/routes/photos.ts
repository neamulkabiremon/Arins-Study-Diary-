import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json } from "../http.js";
import { ObjectId, photoBucket, plans, users } from "../mongo.js";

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
    const partnerRole = user.role === "arin" ? "emon" : "arin";
    const partner = await (await users()).findOne({ role: partnerRole });
    if (!partner) {
      return json(404, { error: "Partner not found" }, event);
    }
    ownerId = String(partner._id);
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
    .project({ planDate: 1, photoFileId: 1, tasks: 1 })
    .sort({ planDate: -1 })
    .toArray();

  return json(
    200,
    {
      month,
      items: rows.map((r) => ({
        planDate: r.planDate,
        photoFileId: r.photoFileId,
        taskCount: Array.isArray(r.tasks) ? r.tasks.length : 0,
      })),
    },
    event,
  );
}

/** Returns a base64 data URL — owner or partner (invite-only duo). */
export async function handleGetPhoto(
  event: APIGatewayProxyEventV2,
  fileId: string,
) {
  const user = await requireUser(event);
  let _id: ObjectId;
  try {
    _id = new ObjectId(fileId);
  } catch {
    return json(400, { error: "Invalid file id" }, event);
  }

  const bucket = await photoBucket();
  const files = await bucket.find({ _id }).toArray();
  const meta = files[0];
  if (!meta) {
    return json(404, { error: "Photo not found" }, event);
  }
  const ownerId = meta.metadata?.ownerId as string | undefined;
  if (ownerId && ownerId !== user.id) {
    const partnerRole = user.role === "arin" ? "emon" : "arin";
    const partner = await (await users()).findOne({ role: partnerRole });
    if (!partner || String(partner._id) !== ownerId) {
      return json(403, { error: "Forbidden" }, event);
    }
  }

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
    },
    event,
  );
}
