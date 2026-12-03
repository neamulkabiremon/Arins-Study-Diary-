/** Current SAM HttpApi (arins-study-diary-api). Safe to use from client + server. */
export const LIVE_API_BASE =
  "https://m3n9pd01f3.execute-api.us-east-1.amazonaws.com";

/**
 * Resolve the diary API base URL. Remaps the retired gateway id that Vercel
 * still has in NEXT_PUBLIC_API_BASE_URL.
 */
export function resolveApiBase(
  configured = process.env.NEXT_PUBLIC_API_BASE_URL,
): string {
  let base = (configured || "").replace(/\/+$/, "");
  if (!base || /du61kyjc83\.execute-api/.test(base)) {
    base = LIVE_API_BASE;
  }
  return base;
}
