import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { SignJWT, jwtVerify } from "jose";
import { requireUser } from "../auth.js";
import {
  buildGoogleAuthUrl,
  exchangeCodeForTokens,
  gmailProfile,
  refreshAccessToken,
} from "../gmail/client.js";
import { GMAIL_BANK_LABEL, syncGmailBankForUser } from "../gmail/sync-core.js";
import { json, parseJsonBody } from "../http.js";
import { gmailConnections } from "../mongo.js";
import type { MoneyPerson } from "../types.js";

const STATE_SECRET = () =>
  new TextEncoder().encode(
    process.env.APP_JWT_SECRET || "dev-gmail-oauth-state",
  );

async function signOAuthState(userId: string, role: string) {
  return new SignJWT({ userId, role, purpose: "gmail_oauth" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(STATE_SECRET());
}

async function verifyOAuthState(state: string) {
  const { payload } = await jwtVerify(state, STATE_SECRET());
  if (payload.purpose !== "gmail_oauth" || typeof payload.userId !== "string") {
    throw Object.assign(new Error("Invalid OAuth state"), { statusCode: 400 });
  }
  return {
    userId: payload.userId,
    role: String(payload.role || "emon") as MoneyPerson,
  };
}

export async function handleGmailStatus(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const col = await gmailConnections();
  const conn = await col.findOne({ userId: user.id });
  return json(
    200,
    {
      connected: Boolean(conn?.refreshToken),
      email: conn?.email ?? null,
      label: GMAIL_BANK_LABEL,
      lastSyncAt: conn?.lastSyncAt?.toISOString() ?? null,
      lastSyncAdded: conn?.lastSyncAdded ?? 0,
      lastSyncSkipped: conn?.lastSyncSkipped ?? 0,
      lastAutoSyncDhakaDate: conn?.lastAutoSyncDhakaDate ?? null,
      autoSync: "daily ~07:00 Asia/Dhaka",
    },
    event,
  );
}

export async function handleGmailAuthUrl(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const state = await signOAuthState(user.id, user.role);
  const url = buildGoogleAuthUrl(state);
  return json(200, { url }, event);
}

export async function handleGmailOAuthCallback(event: APIGatewayProxyEventV2) {
  const body = parseJsonBody(event) as { code?: string; state?: string };
  if (!body.code || !body.state) {
    return json(400, { error: "Missing code or state." }, event);
  }
  const { userId, role } = await verifyOAuthState(body.state);
  const tokens = await exchangeCodeForTokens(body.code);
  if (!tokens.refresh_token) {
    return json(
      400,
      {
        error:
          "Google did not return a refresh token. Disconnect the app in Google Account → revoke access, then Connect again.",
      },
      event,
    );
  }
  const profile = await gmailProfile(tokens.access_token);
  const now = new Date();
  const col = await gmailConnections();
  await col.updateOne(
    { userId },
    {
      $set: {
        userId,
        role,
        email: profile.emailAddress,
        refreshToken: tokens.refresh_token,
        accessToken: tokens.access_token,
        accessTokenExpiresAt: new Date(
          Date.now() + (tokens.expires_in || 3600) * 1000,
        ),
        label: GMAIL_BANK_LABEL,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  return json(
    200,
    { ok: true, email: profile.emailAddress, label: GMAIL_BANK_LABEL },
    event,
  );
}

export async function handleGmailDisconnect(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const col = await gmailConnections();
  await col.deleteOne({ userId: user.id });
  return json(200, { ok: true }, event);
}

export async function handleGmailSync(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const person: MoneyPerson = user.role === "arin" ? "arin" : "emon";
  try {
    const result = await syncGmailBankForUser({
      userId: user.id,
      person,
    });
    return json(
      200,
      {
        ok: true,
        email: result.email,
        label: GMAIL_BANK_LABEL,
        scanned: result.scanned,
        added: result.added,
        skipped: result.skipped,
        unparsed: result.unparsed,
        aiLabeled: result.aiLabeled,
        repaired: result.repaired,
        quotaHit: Boolean(result.quotaHit),
        message: result.message,
      },
      event,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status =
      err && typeof err === "object" && "statusCode" in err
        ? Number((err as { statusCode: unknown }).statusCode)
        : 500;
    if (status === 429 || /rate limit|quota exceeded/i.test(msg)) {
      return json(
        429,
        {
          error:
            "Gmail rate limit — too many reads in one minute. Wait about a minute, then Sync again.",
        },
        event,
      );
    }
    throw err;
  }
}

/** Kept for token refresh helper used elsewhere if needed. */
export async function refreshStoredGmailToken(userId: string) {
  const col = await gmailConnections();
  const conn = await col.findOne({ userId });
  if (!conn?.refreshToken) {
    throw Object.assign(new Error("Gmail not connected."), { statusCode: 400 });
  }
  const refreshed = await refreshAccessToken(conn.refreshToken);
  await col.updateOne(
    { userId },
    {
      $set: {
        accessToken: refreshed.access_token,
        accessTokenExpiresAt: new Date(
          Date.now() + refreshed.expires_in * 1000,
        ),
        updatedAt: new Date(),
      },
    },
  );
  return refreshed.access_token;
}
