import { formatInTimeZone } from "date-fns-tz";
import { ObjectId } from "mongodb";
import { DHAKA_TZ, dhakaDateString } from "../dates.js";
import { getDb, plans, users } from "../mongo.js";
import { computeStreak } from "../streak.js";
import type { UserRole } from "../types.js";
import { personalizeMail } from "./personalize.js";
import { quoteForDate } from "./quotes.js";
import {
  dhakaDateTime,
  formatClock,
  parseTaskStartMinutes,
} from "./parse-task-time.js";
import { sendMail } from "./smtp.js";
import {
  dayCompleteEmail,
  nightlyDigestEmail,
  taskReminderEmail,
} from "./templates.js";

async function ownerProfile(ownerId: string): Promise<{
  email: string;
  firstName: string;
  role: UserRole;
} | null> {
  try {
    const col = await users();
    const doc = await col.findOne({ _id: new ObjectId(ownerId) });
    if (!doc?.email) return null;
    const display =
      doc.displayName || (doc.role === "arin" ? "Arin" : "Emon");
    return {
      email: String(doc.email).toLowerCase(),
      firstName: display.split(/\s+/)[0] || display,
      role: doc.role,
    };
  } catch {
    return null;
  }
}

/** Every minute: 15-min task nudges + 11pm BD evening wrap. */
export async function tickTaskReminders(now = new Date()): Promise<{
  checked: number;
  sent: number;
  nightlySent: number;
}> {
  const reminders = await sendTimedReminders(now);
  const nightly = await sendNightlyDigests(now);
  return {
    checked: reminders.checked,
    sent: reminders.sent,
    nightlySent: nightly.sent,
  };
}

async function sendTimedReminders(now: Date): Promise<{
  checked: number;
  sent: number;
}> {
  const planDate = dhakaDateString(now);
  const col = await plans();
  const dayPlans = await col.find({ planDate, confirmed: true }).toArray();
  if (!dayPlans.length) return { checked: 0, sent: 0 };

  const db = await getDb();
  const log = db.collection("mail_log");
  const quote = quoteForDate(planDate);
  let checked = 0;
  let sent = 0;

  for (const plan of dayPlans) {
    const profile = await ownerProfile(plan.ownerId);
    if (!profile) continue;

    for (const task of plan.tasks ?? []) {
      checked += 1;
      if (task.completed) continue;
      const startMin = parseTaskStartMinutes(task.title);
      if (startMin == null) continue;

      const startAt = dhakaDateTime(planDate, startMin);
      const remindAt = new Date(startAt.getTime() - 15 * 60 * 1000);
      if (now < remindAt || now >= startAt) continue;

      const key = `reminder:${planDate}:${task.id}`;
      const existing = await log.findOne({ key });
      if (existing) continue;

      const personalized = await personalizeMail({
        kind: "reminder",
        firstName: profile.firstName,
        role: profile.role,
        taskTitle: task.title,
        isFrog: Boolean(task.isFrog),
      });

      const mail = taskReminderEmail({
        taskTitle: task.title,
        startMinutes: startMin,
        firstFive: task.firstFiveMinutes,
        tags: task.tags,
        quote,
        isFrog: Boolean(task.isFrog),
        firstName: profile.firstName,
        personalized,
        diaryUrl: process.env.DIARY_APP_URL,
      });

      const result = await sendMail({ to: profile.email, ...mail });
      await log.insertOne({
        key,
        type: "task_reminder",
        planDate,
        taskId: task.id,
        ownerId: plan.ownerId,
        to: profile.email,
        subject: mail.subject,
        ok: result.ok,
        skipped: result.skipped ?? false,
        error: result.error ?? null,
        createdAt: new Date(),
      });
      if (result.ok) sent += 1;
    }
  }

  return { checked, sent };
}

/**
 * 11:00–11:02 PM Asia/Dhaka: email each user their day wrap
 * (Frog + task list with done/missed). Idempotent via mail_log.
 */
async function sendNightlyDigests(now: Date): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  if (hour !== 23 || minute > 2) return { sent: 0 };

  const planDate = dhakaDateString(now);
  const col = await plans();
  const dayPlans = await col.find({ planDate, confirmed: true }).toArray();
  if (!dayPlans.length) return { sent: 0 };

  const db = await getDb();
  const log = db.collection("mail_log");
  let sent = 0;

  for (const plan of dayPlans) {
    const profile = await ownerProfile(plan.ownerId);
    if (!profile) continue;

    const key = `nightly:${planDate}:${plan.ownerId}`;
    const existing = await log.findOne({ key });
    if (existing) continue;

    const tasks = (plan.tasks ?? []).map((t) => ({
      title: t.title,
      completed: Boolean(t.completed),
      isFrog: Boolean(t.isFrog),
      tags: t.tags,
    }));
    const done = tasks.filter((t) => t.completed).length;
    const frog = tasks.find((t) => t.isFrog);
    const missed = tasks.filter((t) => !t.completed).map((t) => t.title);
    const streak = await computeStreak(plan.ownerId, planDate);

    const personalized = await personalizeMail({
      kind: "nightly",
      firstName: profile.firstName,
      role: profile.role,
      done,
      total: tasks.length,
      frogTitle: frog?.title ?? null,
      streak,
      missedTitles: missed,
    });

    const mail = nightlyDigestEmail({
      planDate,
      firstName: profile.firstName,
      tasks,
      streak,
      personalized,
      diaryUrl: process.env.DIARY_APP_URL,
    });

    const result = await sendMail({ to: profile.email, ...mail });
    await log.insertOne({
      key,
      type: "nightly_digest",
      planDate,
      ownerId: plan.ownerId,
      to: profile.email,
      subject: mail.subject,
      ok: result.ok,
      skipped: result.skipped ?? false,
      error: result.error ?? null,
      createdAt: new Date(),
    });
    if (result.ok) sent += 1;
  }

  return { sent };
}

/** Called when a user finishes every task on today's plan. */
export async function sendDayCompleteMail(opts: {
  ownerId: string;
  planDate: string;
  pointsEarned: number;
  frogTitle?: string | null;
  taskTitles: string[];
}): Promise<void> {
  const profile = await ownerProfile(opts.ownerId);
  if (!profile) return;

  const db = await getDb();
  const log = db.collection("mail_log");
  const key = `congrats:${opts.planDate}:${opts.ownerId}`;
  const existing = await log.findOne({ key });
  if (existing) return;

  const personalized = await personalizeMail({
    kind: "congrats",
    firstName: profile.firstName,
    role: profile.role,
    frogTitle: opts.frogTitle,
    pointsEarned: opts.pointsEarned,
    done: opts.taskTitles.length,
    total: opts.taskTitles.length,
  });

  const mail = dayCompleteEmail({
    planDate: opts.planDate,
    firstName: profile.firstName,
    pointsEarned: opts.pointsEarned,
    frogTitle: opts.frogTitle,
    taskTitles: opts.taskTitles,
    personalized,
    diaryUrl: process.env.DIARY_APP_URL,
  });

  const result = await sendMail({ to: profile.email, ...mail });
  await log.insertOne({
    key,
    type: "day_complete",
    planDate: opts.planDate,
    ownerId: opts.ownerId,
    to: profile.email,
    subject: mail.subject,
    ok: result.ok,
    skipped: result.skipped ?? false,
    error: result.error ?? null,
    createdAt: new Date(),
  });
}

export function buildReminderSchedule(
  planDate: string,
  tasks: Array<{ title: string }>,
): Array<{ title: string; remindClock: string; startClock: string }> {
  const lines: Array<{
    title: string;
    remindClock: string;
    startClock: string;
  }> = [];
  for (const task of tasks) {
    const startMin = parseTaskStartMinutes(task.title);
    if (startMin == null) continue;
    const remindMin = startMin - 15;
    const remindClock =
      remindMin >= 0
        ? formatClock(remindMin)
        : formatClock(((remindMin % (24 * 60)) + 24 * 60) % (24 * 60));
    lines.push({
      title: task.title,
      remindClock,
      startClock: formatClock(startMin),
    });
  }
  return lines;
}
