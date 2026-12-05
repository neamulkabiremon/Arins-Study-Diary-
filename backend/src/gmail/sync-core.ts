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

export type GmailSyncResult = {
  email: string;
  scanned: number;
  added: number;
  skipped: number;
  unparsed: number;
  aiLabeled: number;
  repaired: number;
};

function textCardMark(note: string): string | null {
  const m = note.match(/card \*{2,}\d{4}/i);
  return m ? m[0] : null;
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

/** Sync Money/Bank label for one connected user into the ledger. */
export async function syncGmailBankForUser(opts: {
  userId: string;
  person: MoneyPerson;
}): Promise<GmailSyncResult> {
  const { accessToken, email } = await accessTokenForUser(opts.userId);
  const listed = await listLabelMessages(accessToken, GMAIL_BANK_LABEL, 100);
  const txCol = await moneyTransactions();
  let added = 0;
  let skipped = 0;
  let unparsed = 0;
  let aiLabeled = 0;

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

  let repaired = 0;

  for (const item of listed) {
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

    const existing = await txCol.findOne({
      source: "gmail",
      externalId: item.id,
    });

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

    // Keep credit-card markers in the note so ledger stays correct after edits/reload.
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
      const amountWrong =
        Math.abs(Number(existing.amountTk) - parsed.amountTk) >= 1;
      const ledgerWrong = (existing.ledger || "bank") !== ledger;
      const dateWrong = existing.date !== parsed.date;
      // Repair truncated comma-amounts / wrong bank tagging on prior syncs.
      if (
        amountWrong ||
        ledgerWrong ||
        dateWrong ||
        (ledger === "credit_card" && !/credit card/i.test(existing.note || ""))
      ) {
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
              updatedAt: now,
            },
          },
        );
        repaired += 1;
      } else {
        skipped += 1;
      }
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
      externalId: item.id,
      gmailEmail: email,
      needsReview,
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
  };
}
