import {
  parseBracTransactions,
  txFingerprint,
  type ParsedBankTx,
} from "./brac-parse.js";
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
const PARSE_VERSION = 7;

/** Keep under Gmail "units per minute per user" (messages.get is expensive). */
const LIST_MAX = 60;
const REPAIR_MAX = 40;
/** Tiny amounts from the old comma-truncation bug (9 from 9,958 / 1 from 1,765). */
const TRUNCATION_AMOUNT_MAX = 50;
/** Near-certain truncation artifacts (first digit before a thousands comma). */
const TRUNCATION_DIGIT_MAX = 20;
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

/** Gmail message id, stripping multi-charge `#fingerprint` suffix. */
function baseMessageId(externalId: string): string {
  const i = externalId.indexOf("#");
  return i >= 0 ? externalId.slice(0, i) : externalId;
}

function externalIdFor(messageId: string, parsed: ParsedBankTx): string {
  return `${messageId}#${txFingerprint(parsed)}`;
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

function isTruncatedArtifact(amountTk: number): boolean {
  const n = Number(amountTk);
  return Number.isFinite(n) && n > 0 && n < TRUNCATION_DIGIT_MAX;
}

function needsRepair(existing: {
  amountTk?: number;
  ledger?: string | null;
  note?: string | null;
  gmailParseVersion?: number | null;
}): boolean {
  if ((existing.gmailParseVersion || 0) < PARSE_VERSION) return true;
  if (isTruncatedArtifact(Number(existing.amountTk))) return true;
  if (
    Number(existing.amountTk) > 0 &&
    Number(existing.amountTk) < TRUNCATION_AMOUNT_MAX &&
    (existing.ledger === "credit_card" ||
      /credit card/i.test(String(existing.note || "")))
  ) {
    return true;
  }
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

  const staleBad = await txCol
    .find({
      person: opts.person,
      source: "gmail",
      externalId: { $exists: true, $ne: null },
      $or: [
        { amountTk: { $gt: 0, $lt: TRUNCATION_DIGIT_MAX } },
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
  const repairExtra = [
    ...new Set(
      staleBad
        .map((r) => baseMessageId(String(r.externalId || "")))
        .filter((id) => id && !listedIds.has(id)),
    ),
  ].slice(0, REPAIR_MAX);

  const messageIds = [...listed.map((m) => m.id), ...repairExtra];

  // Load any rows for these messages (legacy bare id OR id#fingerprint)
  const existingRows = messageIds.length
    ? await txCol
        .find({
          source: "gmail",
          $or: messageIds.flatMap((id) => [
            { externalId: id },
            { externalId: { $regex: `^${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}#` } },
          ]),
        })
        .toArray()
    : [];
  const byExternal = new Map(
    existingRows.map((r) => [String(r.externalId), r]),
  );
  const rowsByMessage = new Map<string, typeof existingRows>();
  for (const row of existingRows) {
    const mid = baseMessageId(String(row.externalId || ""));
    const list = rowsByMessage.get(mid) || [];
    list.push(row);
    rowsByMessage.set(mid, list);
  }

  async function alreadyBookedElsewhere(
    parsed: ParsedBankTx,
    ignoreExternalIds: Set<string>,
  ): Promise<boolean> {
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
      .project({ amountTk: 1, note: 1, externalId: 1 })
      .limit(100)
      .toArray();
    const label = `${parsed.merchant || ""} ${parsed.note}`;
    const tol = Math.max(10, Math.round(parsed.amountTk * 0.06));
    for (const row of near) {
      if (ignoreExternalIds.has(String(row.externalId || ""))) continue;
      const delta = Math.abs(Number(row.amountTk) - parsed.amountTk);
      if (delta > tol) continue;
      if (delta <= 3) return true;
      if (merchantsSimilar(label, row.note || "")) return true;
    }
    return false;
  }

  const toFetch: { id: string; mode: "new" | "repair" }[] = [];
  let repairSlots = REPAIR_MAX;
  for (const item of listed) {
    const rows = rowsByMessage.get(item.id) || [];
    if (!rows.length) {
      toFetch.push({ id: item.id, mode: "new" });
      continue;
    }
    if (repairSlots > 0 && rows.some((r) => needsRepair(r))) {
      toFetch.push({ id: item.id, mode: "repair" });
      repairSlots -= 1;
    } else {
      skipped += 1;
    }
  }
  for (const id of repairExtra) {
    if (repairSlots <= 0) break;
    if (toFetch.some((j) => j.id === id)) continue;
    const rows = rowsByMessage.get(id) || [];
    if (!rows.length || !rows.some((r) => needsRepair(r))) continue;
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

    const parsedList = parseBracTransactions({
      subject: msg.subject,
      body: msg.body,
      internalDateIso: msg.internalDateIso,
    });
    if (!parsedList.length) {
      unparsed += 1;
      continue;
    }

    const msgRows = rowsByMessage.get(job.id) || [];
    const legacyBare = msgRows.find((r) => String(r.externalId) === job.id);
    const ownedIds = new Set(msgRows.map((r) => String(r.externalId)));

    for (const parsed of parsedList) {
      const extId = externalIdFor(job.id, parsed);
      ownedIds.add(extId);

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

      // Prefer exact fingerprint, then merchant-similar tiny/legacy row, then any
      // leftover truncated row for this Gmail message (fixes 9→9958 / 1→1765).
      const tinyOrLegacy = msgRows.find((r) => {
        const id = String(r.externalId || "");
        if (id === extId) return false;
        if (!isTruncatedArtifact(Number(r.amountTk)) && id !== job.id) {
          return false;
        }
        if (id === job.id) return true;
        return merchantsSimilar(
          `${parsed.merchant} ${parsed.note}`,
          String(r.note || ""),
        );
      });

      const existing =
        byExternal.get(extId) ||
        (legacyBare &&
        Math.abs(Number(legacyBare.amountTk) - parsed.amountTk) <= 3
          ? legacyBare
          : undefined) ||
        tinyOrLegacy;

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
              externalId: extId,
              ...(parsed.balanceAfterTk != null
                ? { balanceAfterTk: parsed.balanceAfterTk }
                : {}),
              gmailParseVersion: PARSE_VERSION,
              updatedAt: now,
            },
          },
        );
        const oldId = String(existing.externalId || "");
        byExternal.set(extId, {
          ...existing,
          amountTk: parsed.amountTk,
          externalId: extId,
          note,
        });
        if (oldId && oldId !== extId) byExternal.delete(oldId);
        // Mark as fixed so we don't reuse the same tiny row for another charge
        const idx = msgRows.findIndex(
          (r) => String(r._id) === String(existing._id),
        );
        if (idx >= 0) {
          msgRows[idx] = {
            ...msgRows[idx],
            amountTk: parsed.amountTk,
            externalId: extId,
            note,
          };
        }
        repaired += 1;
        continue;
      }

      if (await alreadyBookedElsewhere(parsed, ownedIds)) {
        // Correct amount already exists under another label — drop leftover truncation row
        const orphan = msgRows.find(
          (r) =>
            isTruncatedArtifact(Number(r.amountTk)) &&
            merchantsSimilar(
              `${parsed.merchant} ${parsed.note}`,
              String(r.note || ""),
            ),
        );
        if (orphan) {
          await txCol.deleteOne({ _id: orphan._id });
          byExternal.delete(String(orphan.externalId || ""));
          repaired += 1;
        } else {
          skipped += 1;
        }
        continue;
      }

      const insert = {
        person: opts.person,
        kind: parsed.kind,
        amountTk: parsed.amountTk,
        category: category as never,
        note,
        date: parsed.date,
        monthKey,
        ledger,
        receiptFileId: null,
        source: "gmail" as const,
        externalId: extId,
        gmailEmail: email,
        needsReview,
        ...(parsed.balanceAfterTk != null
          ? { balanceAfterTk: parsed.balanceAfterTk }
          : {}),
        gmailParseVersion: PARSE_VERSION,
        createdBy: opts.userId,
        createdAt: now,
        updatedAt: now,
      };
      const { insertedId } = await txCol.insertOne(insert);
      byExternal.set(extId, { _id: insertedId, ...insert });
      added += 1;
    }

    // Nuke leftover comma-truncation artifacts for this message (1 Tk, 3 Tk, 9 Tk…)
    const leftoverTinies = msgRows.filter((r) =>
      isTruncatedArtifact(Number(r.amountTk)),
    );
    for (const orphan of leftoverTinies) {
      // Skip if we already rewrote this row to a fingerprint with a real amount
      const current = byExternal.get(String(orphan.externalId || ""));
      if (current && !isTruncatedArtifact(Number(current.amountTk))) continue;
      const stillTiny = await txCol.findOne({ _id: orphan._id });
      if (!stillTiny || !isTruncatedArtifact(Number(stillTiny.amountTk))) {
        continue;
      }
      await txCol.deleteOne({ _id: orphan._id });
      byExternal.delete(String(orphan.externalId || ""));
      repaired += 1;
    }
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
