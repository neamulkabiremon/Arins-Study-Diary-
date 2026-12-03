import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { SignJWT, jwtVerify } from "jose";
import { requireUser } from "../auth.js";
import { parseBracEmail } from "../gmail/brac-parse.js";
import {
  buildGoogleAuthUrl,
  exchangeCodeForTokens,
  getMessage,
  gmailProfile,
  listLabelMessages,
  refreshAccessToken,
} from "../gmail/client.js";
import { json, parseJsonBody } from "../http.js";
import { gmailConnections, moneyTransactions } from "../mongo.js";
import { budgetMonthKey } from "../money-month.js";
import type { MoneyPerson } from "../types.js";

const LABEL = "Money/Bank";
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

async function accessTokenForUser(userId: string): Promise<{
  accessToken: string;
  email: string;
}> {
  const col = await gmailConnections();
  const conn = await col.findOne({ userId });
  if (!conn?.refreshToken) {
    throw Object.assign(new Error("Gmail not connected."), { statusCode: 400 });
  }
  const refreshed = await refreshAccessToken(conn.refreshToken);
  const expiresAt = new Date(Date.now() + refreshed.expires_in * 1000);
  await col.updateOne(
    { userId },
    {
      $set: {
        accessToken: refreshed.access_token,
        accessTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      },
    },
  );
  return { accessToken: refreshed.access_token, email: conn.email };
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
      label: LABEL,
      lastSyncAt: conn?.lastSyncAt?.toISOString() ?? null,
      lastSyncAdded: conn?.lastSyncAdded ?? 0,
      lastSyncSkipped: conn?.lastSyncSkipped ?? 0,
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
        label: LABEL,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  return json(
    200,
    { ok: true, email: profile.emailAddress, label: LABEL },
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
  const { accessToken, email } = await accessTokenForUser(user.id);

  const listed = await listLabelMessages(accessToken, LABEL, 100);
  const txCol = await moneyTransactions();
  let added = 0;
  let skipped = 0;
  let unparsed = 0;

  function normalizeBlob(s: string): string {
    return s
      .toLowerCase()
      .replace(/review\s*·/g, " ")
      .replace(/brac\s+(card|debit|credit card|withdrawal)/g, " ")
      .replace(/[\[\]]/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function tokens(s: string): Set<string> {
    return new Set(
      normalizeBlob(s)
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !/^(the|and|for|usd|bdt)$/.test(t)),
    );
  }

  function similarName(a: string, b: string): boolean {
    const ta = tokens(a);
    const tb = tokens(b);
    if (!ta.size || !tb.size) return false;
    let hit = 0;
    for (const t of ta) if (tb.has(t)) hit += 1;
    const ratio = hit / Math.min(ta.size, tb.size);
    return hit >= 1 && ratio >= 0.4;
  }

  /** Skip if SMS/manual already booked same spend (FX noise ±5% or ±8 Tk). */
  async function alreadyBookedElsewhere(parsed: {
    kind: string;
    amountTk: number;
    date: string;
    note: string;
    merchant: string | null;
  }): Promise<boolean> {
    const day = parsed.date;
    const near = await txCol
      .find({
        person,
        kind: parsed.kind,
        date: {
          $gte: day,
          // same calendar day only — bank alerts are same-day
          $lte: day,
        },
      })
      .project({ amountTk: 1, note: 1, source: 1, externalId: 1 })
      .limit(40)
      .toArray();
    const label = `${parsed.merchant || ""} ${parsed.note}`;
    for (const row of near) {
      const delta = Math.abs(row.amountTk - parsed.amountTk);
      const tol = Math.max(8, Math.round(parsed.amountTk * 0.05));
      if (delta > tol) continue;
      if (similarName(label, row.note || "")) return true;
    }
    return false;
  }

  for (const item of listed) {
    const existing = await txCol.findOne({
      source: "gmail",
      externalId: item.id,
    });
    if (existing) {
      skipped += 1;
      continue;
    }

    const msg = await getMessage(accessToken, item.id);
    const parsed = parseBracEmail({
      subject: msg.subject,
      body: msg.body,
      internalDateIso: msg.internalDateIso,
    });
    if (!parsed) {
      unparsed += 1;
      continue;
    }

    if (await alreadyBookedElsewhere(parsed)) {
      skipped += 1;
      continue;
    }

    const now = new Date();
    const monthKey = budgetMonthKey({
      date: parsed.date,
      kind: parsed.kind,
      category: parsed.category,
    });
    // Prefer a clean display name in note (user can edit on Money).
    const displayName = (parsed.merchant || parsed.note || "Bank transaction")
      .replace(/^Review ·\s*/i, "")
      .trim();
    const note = parsed.needsReview
      ? `Review · ${displayName}`
      : displayName;
    await txCol.insertOne({
      person,
      kind: parsed.kind,
      amountTk: parsed.amountTk,
      category: parsed.category as never,
      note,
      date: parsed.date,
      monthKey,
      receiptFileId: null,
      source: "gmail",
      externalId: item.id,
      gmailEmail: email,
      needsReview: parsed.needsReview,
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    });
    added += 1;
  }

  const connCol = await gmailConnections();
  await connCol.updateOne(
    { userId: user.id },
    {
      $set: {
        lastSyncAt: new Date(),
        lastSyncAdded: added,
        lastSyncSkipped: skipped,
        lastSyncUnparsed: unparsed,
        updatedAt: new Date(),
      },
    },
  );

  return json(
    200,
    {
      ok: true,
      email,
      label: LABEL,
      scanned: listed.length,
      added,
      skipped,
      unparsed,
    },
    event,
  );
}
