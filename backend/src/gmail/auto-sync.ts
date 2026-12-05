import { formatInTimeZone } from "date-fns-tz";
import { DHAKA_TZ, dhakaDateString } from "../dates.js";
import { log } from "../log.js";
import { gmailConnections } from "../mongo.js";
import type { MoneyPerson } from "../types.js";
import { syncGmailBankForUser } from "./sync-core.js";

/**
 * Once per Asia/Dhaka morning (07:00–07:04), sync every connected Gmail inbox.
 * Idempotent via lastAutoSyncDhakaDate on gmail_connections.
 */
export async function tickGmailBankAutoSync(now = new Date()): Promise<{
  ran: boolean;
  hour: number;
  synced: number;
  added: number;
  errors: number;
}> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  // ~5 minute window so the 1-min EventBridge tick catches it.
  if (hour !== 7 || minute > 4) {
    return { ran: false, hour, synced: 0, added: 0, errors: 0 };
  }

  const today = dhakaDateString(now);
  const col = await gmailConnections();
  const conns = await col
    .find({ refreshToken: { $type: "string" } })
    .limit(20)
    .toArray();

  let synced = 0;
  let added = 0;
  let errors = 0;

  for (const conn of conns) {
    if (conn.lastAutoSyncDhakaDate === today) continue;
    const person: MoneyPerson = conn.role === "arin" ? "arin" : "emon";
    try {
      const result = await syncGmailBankForUser({
        userId: conn.userId,
        person,
      });
      await col.updateOne(
        { userId: conn.userId },
        {
          $set: {
            lastAutoSyncDhakaDate: today,
            lastAutoSyncAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );
      synced += 1;
      added += result.added;
      log.info("gmail.auto_sync.ok", {
        userId: conn.userId,
        email: result.email,
        added: result.added,
        aiLabeled: result.aiLabeled,
      });
    } catch (err) {
      errors += 1;
      log.error("gmail.auto_sync.fail", {
        userId: conn.userId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { ran: true, hour, synced, added, errors };
}
