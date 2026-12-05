import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";

export type PhotoStorageMode = "gridfs" | "s3" | "dual";

export function photoStorageMode(): PhotoStorageMode {
  const raw = (process.env.PHOTO_STORAGE || "").toLowerCase().trim();
  if (raw === "s3" || raw === "gridfs" || raw === "dual") return raw;
  // Default: dual when bucket configured, else gridfs (safe rollback).
  return mediaBucket() ? "dual" : "gridfs";
}

export function mediaBucket(): string | null {
  const b = process.env.MEDIA_BUCKET?.trim();
  return b || null;
}

export function cloudFrontDomain(): string | null {
  const d = process.env.CLOUDFRONT_DOMAIN?.trim();
  return d || null;
}

export function cloudFrontKeyPairId(): string | null {
  const id = process.env.CLOUDFRONT_KEY_PAIR_ID?.trim();
  return id || null;
}

/** PEM private key; deploy may store with literal \n escapes. */
function normalizePem(raw: string): string {
  return raw.includes("\\n") ? raw.replace(/\\n/g, "\n") : raw;
}

let cachedPrivateKey: string | null | undefined;

/**
 * CloudFront signing private key from env PEM or SSM SecureString.
 * Cached for the Lambda lifetime.
 */
export async function cloudFrontPrivateKeyPem(): Promise<string | null> {
  if (cachedPrivateKey !== undefined) return cachedPrivateKey;

  const inline = process.env.CLOUDFRONT_PRIVATE_KEY?.trim();
  if (inline) {
    cachedPrivateKey = normalizePem(inline);
    return cachedPrivateKey;
  }

  const ssmName = process.env.CLOUDFRONT_PRIVATE_KEY_SSM?.trim();
  if (!ssmName) {
    cachedPrivateKey = null;
    return null;
  }

  try {
    const ssm = new SSMClient({
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
    });
    const out = await ssm.send(
      new GetParameterCommand({ Name: ssmName, WithDecryption: true }),
    );
    const val = out.Parameter?.Value?.trim();
    cachedPrivateKey = val ? normalizePem(val) : null;
    return cachedPrivateKey;
  } catch {
    cachedPrivateKey = null;
    return null;
  }
}

export function mediaSignTtlSeconds(): number {
  const n = Number(process.env.MEDIA_URL_TTL_SECONDS || "900");
  return Number.isFinite(n) && n >= 60 && n <= 86_400 ? Math.floor(n) : 900;
}

export function canWriteS3(): boolean {
  const mode = photoStorageMode();
  return Boolean(mediaBucket()) && (mode === "s3" || mode === "dual");
}

export function canWriteGridFs(): boolean {
  const mode = photoStorageMode();
  return mode === "gridfs" || mode === "dual";
}

export function preferSignedUrl(): boolean {
  const mode = photoStorageMode();
  return Boolean(mediaBucket()) && (mode === "s3" || mode === "dual");
}
