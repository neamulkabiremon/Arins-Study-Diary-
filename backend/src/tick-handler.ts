import type { Handler } from "aws-lambda";
import { log } from "./log.js";

/** Dedicated EventBridge entry — keeps API Lambda free of tick concurrency. */
export const handler: Handler = async () => {
  const started = Date.now();
  const { tickTaskReminders } = await import("./mail/reminders.js");
  const result = await tickTaskReminders();
  log.info("tick.schedule", { ...result, ms: Date.now() - started });
  return { ok: true, source: "schedule", ...result };
};
