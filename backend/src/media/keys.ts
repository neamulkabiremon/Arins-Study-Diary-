import { ObjectId } from "../mongo.js";

export function extForMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "jpg";
}

export function buildMediaS3Key(opts: {
  kind: "notebook" | "fulfillment" | "receipt";
  ownerId: string;
  fileId: string;
  mimeType: string;
  planDate?: string;
}): string {
  const ext = extForMime(opts.mimeType);
  if (opts.kind === "fulfillment") {
    return `fulfillment/${opts.ownerId}/${opts.fileId}.${ext}`;
  }
  if (opts.kind === "receipt") {
    return `receipts/${opts.ownerId}/${opts.fileId}.${ext}`;
  }
  const day = opts.planDate || "unknown";
  return `notebooks/${day}/${opts.ownerId}/${opts.fileId}.${ext}`;
}

export function newMediaObjectId(): ObjectId {
  return new ObjectId();
}
