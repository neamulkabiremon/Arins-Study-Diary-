import { createHash } from "node:crypto";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl as getS3PresignedUrl } from "@aws-sdk/s3-request-presigner";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { mediaBucket, mediaSignTtlSeconds } from "./config.js";

let client: S3Client | null = null;

function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
    });
  }
  return client;
}

export function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

export async function putMediaObject(opts: {
  key: string;
  body: Buffer;
  mimeType: string;
  metadata: Record<string, string>;
}): Promise<{ etag?: string }> {
  const bucket = mediaBucket();
  if (!bucket) throw new Error("MEDIA_BUCKET not configured");
  // S3 metadata values must be ASCII
  const metadata: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.metadata)) {
    metadata[k] = String(v).replace(/[^\x20-\x7E]/g, "_").slice(0, 200);
  }
  const out = await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: opts.key,
      Body: opts.body,
      ContentType: opts.mimeType,
      Metadata: metadata,
      CacheControl: "private, max-age=31536000, immutable",
    }),
  );
  return { etag: out.ETag };
}

export async function headMediaObject(key: string): Promise<boolean> {
  const bucket = mediaBucket();
  if (!bucket) return false;
  try {
    await s3().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/** Direct S3 presigned GET — fallback when CloudFront signing is not configured. */
export async function presignS3Get(key: string): Promise<{
  url: string;
  expiresAt: string;
}> {
  const bucket = mediaBucket();
  if (!bucket) throw new Error("MEDIA_BUCKET not configured");
  const ttl = mediaSignTtlSeconds();
  const url = await getS3PresignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: ttl },
  );
  return {
    url,
    expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
  };
}
