import { formatInTimeZone } from "date-fns-tz";
import { ObjectId, type Collection, type Document } from "mongodb";
import { DHAKA_TZ, dhakaDateString } from "../dates.js";
import { flagsFromUser } from "../feature-flags.js";
import { awards, getDb, plans, users } from "../mongo.js";
import {
  computeEndOfDayScore,
  LOW_COMPLETION_MIN_TASKS,
  LOW_COMPLETION_PENALTY,
} from "../scoring.js";
import { computeStreak } from "../streak.js";
import type { UserRole } from "../types.js";
import { personalizeMail, type DayTaskFact } from "./personalize.js";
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
  mood?: string | null;
  diaryEnabled: boolean;
  partnerName: string;
} | null> {
  try {
    const col = await users();
    const doc = await col.findOne({ _id: new ObjectId(ownerId) });
    if (!doc?.email) return null;
    const display =
      doc.displayName || (doc.role === "arin" ? "Arin" : "Emon");
    const today = dhakaDateString();
    const flags = flagsFromUser(doc);
    const partnerRole = doc.role === "arin" ? "emon" : "arin";
    const partner = await col.findOne({ role: partnerRole });
    const partnerDisplay =
      partner?.displayName || (partnerRole === "arin" ? "Arin" : "Emon");
    return {
      email: String(doc.email).toLowerCase(),
      firstName: display.split(/\s+/)[0] || display,
      role: doc.role,
      mood: doc.moodDate === today ? doc.moodToday : null,
      diaryEnabled: flags.diary,
      partnerName: partnerDisplay.split(/\s+/)[0] || partnerDisplay,
    };
  } catch {
    return null;
  }
}

function asDayTasks(
  tasks: Array<{ title: string; completed?: boolean; isFrog?: boolean }>,
): DayTaskFact[] {
  return (tasks ?? []).map((t) => ({
    title: t.title,
    completed: Boolean(t.completed),
    isFrog: Boolean(t.isFrog),
  }));
}

function isDuplicateKey(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: unknown }).code === 11000
  );
}

/** Claim the mail_log key before Bedrock so concurrent ticks don't double-spend AI. */
async function reserveMailKey(
  log: Collection<Document>,
  doc: Record<string, unknown>,
): Promise<boolean> {
  try {
    await log.insertOne({
      ...doc,
      ok: false,
      reserved: true,
      createdAt: new Date(),
    });
    return true;
  } catch (err) {
    if (isDuplicateKey(err)) return false;
    throw err;
  }
}

async function finalizeMailKey(
  log: Collection<Document>,
  key: string,
  patch: Record<string, unknown>,
) {
  await log.updateOne(
    { key },
    {
      $set: {
        ...patch,
        reserved: false,
        finalizedAt: new Date(),
      },
    },
  );
}

/** Every minute: timed nudges + midday check-in + 11pm wrap — for EVERY user with a plan. */
export async function tickTaskReminders(now = new Date()): Promise<{
  checked: number;
  sent: number;
  middaySent: number;
  nightlySent: number;
}> {
  const reminders = await sendTimedReminders(now);
  const midday = await sendMiddayCheckIns(now);
  const nightly = await sendNightlyDigests(now);
  return {
    checked: reminders.checked,
    sent: reminders.sent,
    middaySent: midday.sent,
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
    if (!profile || !profile.diaryEnabled) continue;
    const dayTasks = asDayTasks(plan.tasks ?? []);

    for (const task of plan.tasks ?? []) {
      checked += 1;
      if (task.completed) continue;
      const startMin = parseTaskStartMinutes(task.title);
      if (startMin == null) continue;

      const startAt = dhakaDateTime(planDate, startMin);
      const remindAt = new Date(startAt.getTime() - 15 * 60 * 1000);
      if (now < remindAt || now >= startAt) continue;

      const key = `reminder:${planDate}:${task.id}`;
      const reserved = await reserveMailKey(log, {
        key,
        type: "task_reminder",
        planDate,
        taskId: task.id,
        ownerId: plan.ownerId,
        role: profile.role,
        to: profile.email,
      });
      if (!reserved) continue;

      const hourBd = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
      const personalized = await personalizeMail({
        kind: "reminder",
        firstName: profile.firstName,
        role: profile.role,
        planDate,
        taskTitle: task.title,
        taskTags: Array.isArray(task.tags) ? task.tags.map(String) : [],
        isFrog: Boolean(task.isFrog),
        mood: profile.mood,
        dayTasks,
        done: dayTasks.filter((t) => t.completed).length,
        total: dayTasks.length,
        frogTitle: dayTasks.find((t) => t.isFrog)?.title ?? null,
        missedTitles: dayTasks.filter((t) => !t.completed).map((t) => t.title),
        partnerName: profile.partnerName,
        hourBd,
      });

      const mail = taskReminderEmail({
        taskTitle: task.title,
        startMinutes: startMin,
        firstFive: task.firstFiveMinutes,
        tags: task.tags,
        quote,
        isFrog: Boolean(task.isFrog),
        firstName: profile.firstName,
        mood: profile.mood,
        personalized,
        dayTasks,
        diaryUrl: process.env.DIARY_APP_URL,
      });

      const result = await sendMail({ to: profile.email, ...mail });
      await finalizeMailKey(log, key, {
        subject: mail.subject,
        ok: result.ok,
        skipped: result.skipped ?? false,
        error: result.error ?? null,
      });
      if (result.ok) sent += 1;
    }
  }

  return { checked, sent };
}

/**
 * ~4:00–4:02 PM Asia/Dhaka — Duo-style question check-in for Arin AND Emon
 * if they still have open tasks.
 */
async function sendMiddayCheckIns(now: Date): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  if (hour !== 16 || minute > 2) return { sent: 0 };

  const planDate = dhakaDateString(now);
  const col = await plans();
  const dayPlans = await col.find({ planDate, confirmed: true }).toArray();
  if (!dayPlans.length) return { sent: 0 };

  const db = await getDb();
  const log = db.collection("mail_log");
  let sent = 0;

  for (const plan of dayPlans) {
    const profile = await ownerProfile(plan.ownerId);
    if (!profile || !profile.diaryEnabled) continue;
    const dayTasks = asDayTasks(plan.tasks ?? []);
    const open = dayTasks.filter((t) => !t.completed);
    if (!open.length) continue;

    const key = `midday:${planDate}:${plan.ownerId}`;
    const reserved = await reserveMailKey(log, {
      key,
      type: "midday_checkin",
      planDate,
      ownerId: plan.ownerId,
      role: profile.role,
      to: profile.email,
    });
    if (!reserved) continue;

    const streak = await computeStreak(plan.ownerId, planDate);
    const frog = dayTasks.find((t) => t.isFrog);
    const personalized = await personalizeMail({
      kind: "midday",
      firstName: profile.firstName,
      role: profile.role,
      planDate,
      strategy: "question",
      done: dayTasks.length - open.length,
      total: dayTasks.length,
      frogTitle: frog?.title ?? null,
      streak,
      missedTitles: open.map((t) => t.title),
      dayTasks,
      mood: profile.mood,
      partnerName: profile.partnerName,
      hourBd: hour,
    });

    const mail = nightlyDigestEmail({
      planDate,
      firstName: profile.firstName,
      tasks: dayTasks,
      streak,
      personalized,
      variant: "midday",
      diaryUrl: process.env.DIARY_APP_URL,
    });

    const result = await sendMail({ to: profile.email, ...mail });
    await finalizeMailKey(log, key, {
      subject: mail.subject,
      ok: result.ok,
      skipped: result.skipped ?? false,
      error: result.error ?? null,
    });
    if (result.ok) sent += 1;
  }

  return { sent };
}

/** 11:00–11:02 PM Asia/Dhaka — evening wrap for each user with a plan. */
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
    if (!profile || !profile.diaryEnabled) continue;

    const key = `nightly:${planDate}:${plan.ownerId}`;
    const reserved = await reserveMailKey(log, {
      key,
      type: "nightly_digest",
      planDate,
      ownerId: plan.ownerId,
      role: profile.role,
      to: profile.email,
    });
    if (!reserved) continue;

    const dayTasks = asDayTasks(plan.tasks ?? []);
    const done = dayTasks.filter((t) => t.completed).length;
    const frog = dayTasks.find((t) => t.isFrog);
    const missed = dayTasks.filter((t) => !t.completed).map((t) => t.title);
    const streak = await computeStreak(plan.ownerId, planDate);

    // Close the day score: <3 completed (plan had ≥3) → −50 pts
    const endScore = computeEndOfDayScore(plan.tasks ?? []);
    const dayScore = Math.round(endScore.total * 100) / 100;
    const awardCol = await awards();
    await awardCol.updateOne(
      { ownerId: plan.ownerId, awardDate: planDate },
      {
        $set: {
          ownerId: plan.ownerId,
          awardDate: planDate,
          score: dayScore,
          studyStar: endScore.studyStar,
          fullPlan: endScore.fullPlan,
          lowCompletionPenalty: endScore.penalty,
          updatedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );

    const personalized = await personalizeMail({
      kind: "nightly",
      firstName: profile.firstName,
      role: profile.role,
      planDate,
      done,
      total: dayTasks.length,
      frogTitle: frog?.title ?? null,
      streak,
      missedTitles: missed,
      dayTasks,
      mood: profile.mood,
      partnerName: profile.partnerName,
      hourBd: hour,
      pointsEarned: dayScore,
    });

    const mail = nightlyDigestEmail({
      planDate,
      firstName: profile.firstName,
      tasks: dayTasks,
      streak,
      personalized,
      diaryUrl: process.env.DIARY_APP_URL,
      lowCompletionPenalty:
        endScore.penalty > 0
          ? {
              penalty: LOW_COMPLETION_PENALTY,
              minTasks: LOW_COMPLETION_MIN_TASKS,
              completed: done,
            }
          : null,
      dayScore,
    });

    const result = await sendMail({ to: profile.email, ...mail });
    await finalizeMailKey(log, key, {
      subject: mail.subject,
      ok: result.ok,
      skipped: result.skipped ?? false,
      error: result.error ?? null,
      dayScore,
      lowCompletionPenalty: endScore.penalty,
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
  if (!profile || !profile.diaryEnabled) return;

  const db = await getDb();
  const log = db.collection("mail_log");
  const key = `congrats:${opts.planDate}:${opts.ownerId}`;
  const reserved = await reserveMailKey(log, {
    key,
    type: "day_complete",
    planDate: opts.planDate,
    ownerId: opts.ownerId,
    role: profile.role,
    to: profile.email,
  });
  if (!reserved) return;

  const dayTasks = opts.taskTitles.map((title) => ({
    title,
    completed: true,
    isFrog: title === opts.frogTitle,
  }));

  const personalized = await personalizeMail({
    kind: "congrats",
    firstName: profile.firstName,
    role: profile.role,
    planDate: opts.planDate,
    frogTitle: opts.frogTitle,
    pointsEarned: opts.pointsEarned,
    done: opts.taskTitles.length,
    total: opts.taskTitles.length,
    dayTasks,
    partnerName: profile.partnerName,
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
  await finalizeMailKey(log, key, {
    subject: mail.subject,
    ok: result.ok,
    skipped: result.skipped ?? false,
    error: result.error ?? null,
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
