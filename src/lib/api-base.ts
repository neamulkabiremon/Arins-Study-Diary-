/** Canonical public API (Mumbai / ap-south-1 custom domain). */
export const LIVE_API_BASE = "https://api.frogoday.com";

/** Retired gateway hosts still baked into some Vercel / local / PWA caches. */
const RETIRED_API_HOSTS = [
  "m3n9pd01f3.execute-api.us-east-1.amazonaws.com",
  "du61kyjc83.execute-api.us-east-1.amazonaws.com",
];

/**
 * Resolve the diary API base URL. Remaps retired Virginia gateway ids so
 * clients reach the live Mumbai stack.
 */
export function resolveApiBase(
  configured = process.env.NEXT_PUBLIC_API_BASE_URL,
): string {
  let base = (configured || "").replace(/\/+$/, "");
  if (!base || RETIRED_API_HOSTS.some((h) => base.includes(h))) {
    base = LIVE_API_BASE;
  }
  return base;
}
