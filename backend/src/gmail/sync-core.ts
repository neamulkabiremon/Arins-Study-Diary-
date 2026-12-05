import { parseBracEmail } from "./brac-parse.js";
import { getMessage, listLabelMessages, refreshAccessToken } from "./client.js";
import { aiLabelTransaction, shouldAskAi } from "./ai-label.js";
import {
  merchantsSimilar,
  resolveLearnedCategory,
} from "../money-labels.js";
import { gmailConnections, moneyTransactions } from "../mongo.js";
import { budgetMonthKey } from "../money-month.js";
import { normalizeLedger } from "../money-ledger.js";
import type { MoneyKind, MoneyPerson } from "../types.js";

export const GMAIL_BANK_LABEL = "Money/Bank";

/** Bump when parser semantics change; old gmail rows may be repaired. */
const PARSE_VERSION = 3;

/** Keep under Gmail "units per minute per user" (messages.get is expensive). */
const LIST_MAX = 50;
const REPAIR_MAX = 20;
/** Tiny amounts from the old comma-truncation bug (9 from 9,958 / 1 from 1,765). */
const TRUNCATION_AMOUNT_MAX = 50;
const FETCH_GAP_MS = 120;

export type GmailSyncResult = {
  email: string;
  scanned: number;
  added: number;
  skipped: number;
  unparsed: number;
  aiLabeled: number;
  repaired: number;
  quotaHit?: boolean;
  message?: string;
};

function textCardMark(note: string): string | null {
  const m = note.match(/card \*{2,}\d{4}/i);
  return m ? m[0] : null;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === "object" && "statusCode" in err
      ? Number((err as { statusCode: unknown }).statusCode)
      : 0;
  return (
    status === 429 ||
    /quota exceeded|rate limit|units per minute/i.test(msg)
  );
}

function shiftDay(isoDay: string, delta: number): string {
  const d = new Date(`${isoDay}T12:00:00+06:00`);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

async function accessTokenForUser(userId: string): Promise<{
  accessToken: string;
  email: string;
  refreshToken: string;
}> {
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
  return {
    accessToken: refreshed.access_token,
    email: conn.email,
    refreshToken: conn.refreshToken,
  };
}

function needsRepair(existing: {
  amountTk?: number;
  ledger?: string | null;
  note?: string | null;
  gmailParseVersion?: number | null;
}): boolean {
  if ((existing.gmailParseVersion || 0) < PARSE_VERSION) return true;
  // Old comma-truncation bug left tiny amounts (5 from 5,434 / 3 from 3,990).
  if (
    Number(existing.amountTk) > 0 &&
    Number(existing.amountTk) < TRUNCATION_AMOUNT_MAX
  ) {
    return true;
  }
  // Mis-labeled mobile top-ups / "miler" junk from subject "Mobile Biller"
  if (
    /miler|mobile\s*biller|bill\s*payment\s+for\s+mob/i.test(
      String(existing.note || ""),
    )
  ) {
    return true;
  }
  return false;
}

/** Sync Money/Bank label for one connected user into the ledger. */
export async function syncGmailBankForUser(opts: {
  userId: string;
  person: MoneyPerson;
}): Promise<GmailSyncResult> {
  const { accessToken, email } = await accessTokenForUser(opts.userId);
  const listed = await listLabelMessages(accessToken, GMAIL_BANK_LABEL, LIST_MAX);
  const txCol = await moneyTransactions();
  let added = 0;
  let skipped = 0;
  let unparsed = 0;
  let aiLabeled = 0;
  let repaired = 0;
  let quotaHit = false;

  // Also re-fetch older gmail rows that still look comma-truncated / mislabeled,
  // even when they fell outside the latest LIST_MAX inbox window.
  const staleBad = await txCol
    .find({
      person: opts.person,
      source: "gmail",
      externalId: { $exists: true, $ne: null },
      $or: [
        { amountTk: { $gt: 0, $lt: TRUNCATION_AMOUNT_MAX } },
        { gmailParseVersion: { $lt: PARSE_VERSION } },
        { note: { $regex: /miler|mobile\s*biller/i } },
      ],
    })
    .project({ externalId: 1 })
    .sort({ updatedAt: -1 })
    .limit(REPAIR_MAX)
    .toArray();

  const listedIds = new Set(listed.map((m) => m.id));
  const repairExtra = staleBad
    .map((r) => String(r.externalId || ""))
    .filter((id) => id && !listedIds.has(id))
    .slice(0, REPAIR_MAX);

  const ids = [...listed.map((m) => m.id), ...repairExtra];
  const existingRows = ids.length
    ? await txCol
        .find({ source: "gmail", externalId: { $in: ids } })
        .toArray()
    : [];
  const byExternal = new Map(
    existingRows.map((r) => [String(r.externalId), r]),
  );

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
        person: opts.person,
        kind: parsed.kind,
        date: { $in: days },
      })
      .project({ amountTk: 1, note: 1 })
      .limit(80)
      .toArray();
    const label = `${parsed.merchant || ""} ${parsed.note}`;
    const tol = Math.max(10, Math.round(parsed.amountTk * 0.06));
    for (const row of near) {
      const delta = Math.abs(Number(row.amountTk) - parsed.amountTk);
      if (delta > tol) continue;
      if (delta <= 3) return true;
      if (merchantsSimilar(label, row.note || "")) return true;
    }
    return false;
  }

  // Fetch only: (1) brand-new ids, (2) repair candidates (inbox + DB-stale).
  const toFetch: { id: string; mode: "new" | "repair" }[] = [];
  let repairSlots = REPAIR_MAX;
  for (const item of listed) {
    const existing = byExternal.get(item.id);
    if (!existing) {
      toFetch.push({ id: item.id, mode: "new" });
      continue;
    }
    if (repairSlots > 0 && needsRepair(existing)) {
      toFetch.push({ id: item.id, mode: "repair" });
      repairSlots -= 1;
    } else {
      skipped += 1;
    }
  }
  for (const id of repairExtra) {
    if (repairSlots <= 0) break;
    if (toFetch.some((j) => j.id === id)) continue;
    const existing = byExternal.get(id);
    if (!existing || !needsRepair(existing)) continue;
    toFetch.push({ id, mode: "repair" });
    repairSlots -= 1;
  }

  for (let i = 0; i < toFetch.length; i += 1) {
    const job = toFetch[i];
    if (i > 0) await sleep(FETCH_GAP_MS);

    let msg: Awaited<ReturnType<typeof getMessage>>;
    try {
      msg = await getMessage(accessToken, job.id);
    } catch (err) {
      if (isQuotaError(err)) {
        quotaHit = true;
        skipped += toFetch.length - i;
        break;
      }
      throw err;
    }

    const parsed = parseBracEmail({
      subject: msg.subject,
      body: msg.body,
      internalDateIso: msg.internalDateIso,
    });
    if (!parsed) {
      unparsed += 1;
      continue;
    }

    const existing = byExternal.get(job.id);

    let displayName = (parsed.merchant || parsed.note || "Bank transaction")
      .replace(/^Review ·\s*/i, "")
      .replace(/^BRAC credit card\s*·\s*/i, "")
      .replace(/·\s*card \*{2,}\d{4}.*$/i, "")
      .replace(/·\s*৳[\d,.]+.*$/i, "")
      .trim();

    let learned = await resolveLearnedCategory({
      person: opts.person,
      kind: parsed.kind,
      merchant: parsed.merchant,
      note: displayName,
      fallback: parsed.category,
    });
    let category = learned.category;
    let needsReview = learned.fromLearning ? false : parsed.needsReview;

    if (
      shouldAskAi({
        needsReview,
        category,
        label: displayName,
      })
    ) {
      const ai = await aiLabelTransaction({
        person: opts.person,
        kind: parsed.kind,
        amountTk: parsed.amountTk,
        merchant: parsed.merchant,
        note: displayName,
        subject: msg.subject,
      });
      if (ai && ai.confidence >= 0.55) {
        category = ai.category;
        displayName = ai.label || displayName;
        needsReview = ai.confidence < 0.75;
        aiLabeled += 1;
      }
    }

    const cardMark = textCardMark(parsed.note);
    const noteCore =
      parsed.ledger === "credit_card"
        ? ["BRAC credit card", displayName, cardMark]
            .filter(Boolean)
            .join(" · ")
        : displayName;
    const note = needsReview ? `Review · ${noteCore}` : noteCore;
    const ledger = normalizeLedger({
      kind: parsed.kind,
      category,
      note,
      ledger: parsed.ledger,
    });
    const now = new Date();
    const monthKey = budgetMonthKey({
      date: parsed.date,
      kind: parsed.kind,
      category,
    });

    if (existing) {
      await txCol.updateOne(
        { _id: existing._id },
        {
          $set: {
            amountTk: parsed.amountTk,
            category: category as never,
            note,
            date: parsed.date,
            monthKey,
            ledger,
            needsReview,
            gmailParseVersion: PARSE_VERSION,
            updatedAt: now,
          },
        },
      );
      repaired += 1;
      continue;
    }

    if (await alreadyBookedElsewhere(parsed)) {
      skipped += 1;
      continue;
    }

    await txCol.insertOne({
      person: opts.person,
      kind: parsed.kind,
      amountTk: parsed.amountTk,
      category: category as never,
      note,
      date: parsed.date,
      monthKey,
      ledger,
      receiptFileId: null,
      source: "gmail",
      externalId: job.id,
      gmailEmail: email,
      needsReview,
      gmailParseVersion: PARSE_VERSION,
      createdBy: opts.userId,
      createdAt: now,
      updatedAt: now,
    });
    added += 1;
  }

  const connCol = await gmailConnections();
  await connCol.updateOne(
    { userId: opts.userId },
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

  return {
    email,
    scanned: listed.length,
    added,
    skipped,
    unparsed,
    aiLabeled,
    repaired,
    quotaHit,
    message: quotaHit
      ? "Gmail rate limit hit — synced what we could. Wait ~1 minute and sync again for the rest."
      : undefined,
  };
}
