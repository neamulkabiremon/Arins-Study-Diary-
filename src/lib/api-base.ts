/** Current SAM HttpApi (arins-study-diary-api stack output). */
export const LIVE_API_BASE =
  "https://du61kyjc83.execute-api.us-east-1.amazonaws.com";

/** Retired gateway id still baked into some Vercel / local env values. */
const RETIRED_API_HOST = "m3n9pd01f3.execute-api.us-east-1.amazonaws.com";

/**
 * Resolve the diary API base URL. Remaps the retired gateway id so clients
 * reach the S3/CloudFront media stack.
 */
export function resolveApiBase(
  configured = process.env.NEXT_PUBLIC_API_BASE_URL,
): string {
  let base = (configured || "").replace(/\/+$/, "");
  if (!base || base.includes(RETIRED_API_HOST)) {
    base = LIVE_API_BASE;
  }
  return base;
}
