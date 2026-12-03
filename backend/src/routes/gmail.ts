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
import {
  merchantsSimilar,
  resolveLearnedCategory,
} from "../money-labels.js";
import { gmailConnections, moneyTransactions } from "../mongo.js";
import { budgetMonthKey } from "../money-month.js";
import type { MoneyKind, MoneyPerson } from "../types.js";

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

  function shiftDay(isoDay: string, delta: number): string {
    const d = new Date(`${isoDay}T12:00:00+06:00`);
    d.setDate(d.getDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  /**
   * Never double-book: skip if manual/SMS/Gmail already has same spend
   * (same ±1 day, amount within FX noise, similar merchant/name).
   */
  async function alreadyBookedElsewhere(parsed: {
    kind: MoneyKind;
    amountTk: number;
    date: string;
    note: string;
    merchant: string | null;
  }): Promise<boolean> {
    const days = [
      shiftDay(parsed.date, -1),
      parsed.date,
      shiftDay(parsed.date, 1),
    ];
    const near = await txCol
      .find({
        person,
        kind: parsed.kind,
        date: { $in: days },
      })
      .project({ amountTk: 1, note: 1, source: 1 })
      .limit(80)
      .toArray();
    const label = `${parsed.merchant || ""} ${parsed.note}`;
    const tol = Math.max(10, Math.round(parsed.amountTk * 0.06));
    for (const row of near) {
      const delta = Math.abs(Number(row.amountTk) - parsed.amountTk);
      if (delta > tol) continue;
      // Exact/near amount same day with empty/weak names still counts as dup
      // when within ±3 Tk (manual SMS + Gmail same charge).
      if (delta <= 3) return true;
      if (merchantsSimilar(label, row.note || "")) return true;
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

    const displayName = (parsed.merchant || parsed.note || "Bank transaction")
      .replace(/^Review ·\s*/i, "")
      .trim();

    const learned = await resolveLearnedCategory({
      person,
      kind: parsed.kind,
      merchant: parsed.merchant,
      note: displayName,
      fallback: parsed.category,
    });
    const category = learned.category;
    const needsReview = learned.fromLearning ? false : parsed.needsReview;
    const note = needsReview ? `Review · ${displayName}` : displayName;

    const now = new Date();
    const monthKey = budgetMonthKey({
      date: parsed.date,
      kind: parsed.kind,
      category,
    });
    await txCol.insertOne({
      person,
      kind: parsed.kind,
      amountTk: parsed.amountTk,
      category: category as never,
      note,
      date: parsed.date,
      monthKey,
      receiptFileId: null,
      source: "gmail",
      externalId: item.id,
      gmailEmail: email,
      needsReview,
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
