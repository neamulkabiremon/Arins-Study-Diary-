import { NextRequest, NextResponse } from "next/server";

/**
 * Google redirects here. We forward code+state to Lambda, then send user to Money.
 */
export async function GET(req: NextRequest) {
  const api = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${origin}/money?gmail=error&reason=${encodeURIComponent(oauthError)}`,
    );
  }
  if (!api || !code || !state) {
    return NextResponse.redirect(`${origin}/money?gmail=error&reason=missing`);
  }

  try {
    const res = await fetch(`${api}/gmail/oauth/callback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state }),
    });
    const data = await res.json();
    if (!res.ok) {
      return NextResponse.redirect(
        `${origin}/money?gmail=error&reason=${encodeURIComponent(
          data.error || "callback_failed",
        )}`,
      );
    }
    return NextResponse.redirect(
      `${origin}/money?gmail=connected&email=${encodeURIComponent(
        data.email || "",
      )}`,
    );
  } catch {
    return NextResponse.redirect(`${origin}/money?gmail=error&reason=network`);
  }
}
