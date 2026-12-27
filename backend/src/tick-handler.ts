import type { Handler } from "aws-lambda";
import { log } from "./log.js";

/** Dedicated EventBridge entry — keeps API Lambda free of tick concurrency. */
export const handler: Handler = async () => {
  const started = Date.now();
  const { tickTaskReminders } = await import("./mail/reminders.js");
  const result = await tickTaskReminders();

  let gmailAuto: Record<string, unknown> = { ran: false };
  try {
    const { tickGmailBankAutoSync } = await import("./gmail/auto-sync.js");
    gmailAuto = await tickGmailBankAutoSync();
  } catch (err) {
    log.error("tick.gmail_auto_sync", {
      message: err instanceof Error ? err.message : String(err),
    });
    gmailAuto = { ran: false, error: true };
  }

  try {
    const {cleanRemovedMemberMedia}=await import("./routes/account-data.js");
    await cleanRemovedMemberMedia();
    const {plans}=await import("./mongo.js");
    await (await plans()).updateMany({"lastRemoval.at":{$lt:new Date(Date.now()-30000)}},{$unset:{lastRemoval:""}});
  }catch{log.error("tick.media_cleanup",{message:"Pending member cleanup will retry"});}
  log.info("tick.schedule", {
    ...result,
    gmailAuto,
    ms: Date.now() - started,
  });
  return { ok: true, source: "schedule", ...result, gmailAuto };
};
