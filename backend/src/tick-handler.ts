import type { Handler } from "aws-lambda";

/** Dedicated EventBridge entry — keeps API Lambda free of tick concurrency. */
export const handler: Handler = async () => {
  const { tickTaskReminders } = await import("./mail/reminders.js");
  const result = await tickTaskReminders();
  console.log("[mail] scheduled reminder tick", result);
  return { ok: true, source: "schedule", ...result };
};
