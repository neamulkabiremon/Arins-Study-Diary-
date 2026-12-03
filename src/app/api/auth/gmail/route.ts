import { NextRequest, NextResponse } from "next/server";
import { resolveApiBase } from "@/lib/api-base";

/**
 * Starts Gmail OAuth. Proxies to Lambda for a signed state + Google URL.
 * Requires Authorization: Bearer <diary JWT>.
 */
export async function GET(req: NextRequest) {
  const api = resolveApiBase();
  if (!api) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_API_BASE_URL is not set." },
      { status: 500 },
    );
  }
  const auth = req.headers.get("authorization") || "";
  const res = await fetch(`${api}/gmail/auth-url`, {
    headers: { Authorization: auth },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    return NextResponse.json(
      { error: data.error || "Could not start Gmail connect." },
      { status: res.status },
    );
  }
  return NextResponse.json(data);
}
