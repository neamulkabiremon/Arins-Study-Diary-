import { NextRequest, NextResponse } from "next/server";
import { resolveApiBase } from "@/lib/api-base";

/**
 * Google redirects here. We forward code+state to Lambda, then send user to Money.
 */
export async function GET(req: NextRequest) {
  const api = resolveApiBase();
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/plugins?gmail=error&reason=${encodeURIComponent(oauthError)}`,
    );
  }
  if (!api || !code || !state) {
    return NextResponse.redirect(
      `${origin}/plugins?gmail=error&reason=${encodeURIComponent(
        !api ? "api_base_missing" : "missing_code_or_state",
      )}`,
    );
  }

  try {
    const res = await fetch(`${api}/gmail/oauth/callback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      email?: string;
    };
    if (!res.ok) {
      return NextResponse.redirect(
        `${origin}/plugins?gmail=error&reason=${encodeURIComponent(
          data.error || `callback_${res.status}`,
        )}`,
      );
    }
    return NextResponse.redirect(
      `${origin}/plugins?gmail=connected&email=${encodeURIComponent(
        data.email || "",
      )}`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "network";
    return NextResponse.redirect(
      `${origin}/plugins?gmail=error&reason=${encodeURIComponent(msg)}`,
    );
  }
}
