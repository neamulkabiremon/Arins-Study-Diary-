import { getSignedUrl } from "@aws-sdk/cloudfront-signer";
import {
  cloudFrontDomain,
  cloudFrontKeyPairId,
  cloudFrontPrivateKeyPem,
  mediaSignTtlSeconds,
} from "./config.js";
import { headMediaObject, presignS3Get } from "./s3.js";

export async function signMediaUrl(key: string): Promise<{
  url: string;
  expiresAt: string;
  via: "cloudfront" | "s3";
} | null> {
  if (!(await headMediaObject(key))) return null;

  const domain = cloudFrontDomain();
  const keyPairId = cloudFrontKeyPairId();
  const privateKey = await cloudFrontPrivateKeyPem();
  const ttl = mediaSignTtlSeconds();
  const expiresAt = new Date(Date.now() + ttl * 1000);

  if (domain && keyPairId && privateKey) {
    const url = getSignedUrl({
      url: `https://${domain}/${key.split("/").map(encodeURIComponent).join("/")}`,
      keyPairId,
      privateKey,
      dateLessThan: expiresAt.toISOString(),
    });
    return { url, expiresAt: expiresAt.toISOString(), via: "cloudfront" };
  }

  // Safe fallback: private bucket + short-lived S3 presign (no public CF).
  const s3 = await presignS3Get(key);
  return { ...s3, via: "s3" };
}
