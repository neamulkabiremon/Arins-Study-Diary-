import {countsForStudy} from "../scoring.js";
import { formatInTimeZone } from "date-fns-tz";
import { ObjectId, type Collection, type Document } from "mongodb";
import {
  DHAKA_TZ,
  dhakaDateString,
  dhakaTomorrowString,
  weekStartMonday,
} from "../dates.js";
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
  dayPartGreetingEmail,
  nightlyDigestEmail,
  planConfirmNudgeEmail,
  taskReminderEmail,
  weekUsDigestEmail,
} from "./templates.js";
import { resolveNudgePrefs } from "../routes/nudge-prefs.js";
import { EXTRA_DATE_COST } from "../reward-rules.js";
import { getWallet } from "../wallet.js";

import {inQuietHours} from "../notification-policy.js";
async function ownerProfile(ownerId: string): Promise<{
  email: string;
  firstName: string;
  role: UserRole;
  mood?: string | null;
  diaryEnabled: boolean;
  prefs:ReturnType<typeof resolveNudgePrefs>;
  partnerName: string;
} | null> {
  try {
    const col = await users();
    const doc = await col.findOne({ _id: new ObjectId(ownerId) });
    if (!doc?.email || (doc.role === "member" && doc.verifiedEmail !== doc.email)) return null;
    const { displayNameFor, getPartnerDoc } = await import("../partner.js");
    const display = displayNameFor(doc);
    const today = dhakaDateString();
    const flags = flagsFromUser(doc);
    const partner = await getPartnerDoc(ownerId, doc.role);
    const partnerDisplay = partner
      ? displayNameFor(partner)
      : "partner";
    return {
      email: String(doc.email).toLowerCase(),
      firstName: display.split(/\s+/)[0] || display,
      role: doc.role,
      mood: doc.moodDate === today ? doc.moodToday : null,
      diaryEnabled: flags.diary,
      prefs:resolveNudgePrefs(doc.nudgePrefs),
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
  softWarnSent: number;
  nightlySent: number;
  planNudgeSent: number;
  weekDigestSent: number;
  morningSent: number;
  goodNightSent: number;
}> {
  const reminders = await sendTimedReminders(now);
  const morning = await sendDayPartGreetings(now, "morning");
  const midday = await sendMiddayCheckIns(now);
  const softWarn = await sendLowCompletionSoftNudges(now);
  const goodNight = await sendDayPartGreetings(now, "night");
  const nightly = await sendNightlyDigests(now);
  const planNudge = await sendPlanConfirmNudges(now);
  const weekDigest = await sendSundayUsDigests(now);
  return {
    checked: reminders.checked,
    sent: reminders.sent,
    middaySent: midday.sent,
    softWarnSent: softWarn.sent,
    nightlySent: nightly.sent,
    planNudgeSent: planNudge.sent,
    weekDigestSent: weekDigest.sent,
    morningSent: morning.sent,
    goodNightSent: goodNight.sent,
  };
}

/**
 * 20:00–20:02 Asia/Dhaka — one email if tomorrow’s plan isn’t confirmed.
 * Partner nudge only when BOTH opted in (never surprise-spam).
 */
async function sendPlanConfirmNudges(now: Date): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  if (hour !== 20 || minute > 2) return { sent: 0 };

  const tomorrowDate = dhakaTomorrowString(now);

  const userCol = await users();
  const planCol = await plans();
  const db = await getDb();
  const log = db.collection("mail_log");
  const duo = userCol.find({$or:[{"nudgePrefs.planConfirmEmail":true},{role:{$in:["arin","emon"]}}]});
  let sent = 0;

  for await (const doc of duo) {
    const flags = flagsFromUser(doc);
    if (!flags.diary) continue;
    const prefs = resolveNudgePrefs(doc.nudgePrefs);
    if (!prefs.planConfirmEmail) continue;

    const ownerId = String(doc._id);
    const tomorrowPlan = await planCol.findOne({
      ownerId,
      planDate: tomorrowDate,
    });
    if (tomorrowPlan?.confirmed) continue;

    const profile = await ownerProfile(ownerId);
    if (!profile) continue;

    const selfKey = `plan-nudge:${tomorrowDate}:${ownerId}`;
    const reserved = await reserveMailKey(log, {
      key: selfKey,
      type: "plan_confirm_nudge",
      planDate: tomorrowDate,
      ownerId,
      role: profile.role === "emon" ? "emon" : "arin",
      to: profile.email,
    });
    if (reserved) {
      const mail = planConfirmNudgeEmail({
        firstName: profile.firstName,
        partnerName: profile.partnerName,
        diaryUrl: process.env.DIARY_APP_URL,
      });
      const result = await sendMail({ to: profile.email, ...mail });
      await finalizeMailKey(log, selfKey, {
        subject: mail.subject,
        ok: result.ok,
        skipped: result.skipped ?? false,
        error: result.error ?? null,
      });
      if (result.ok) sent += 1;
    }

    // Partner nudge — only if both opted in
    if (!prefs.partnerNudgeOptIn) continue;
    if (!doc.partnerId || doc.partnerId === ownerId || !ObjectId.isValid(doc.partnerId)) continue;
    const partner = await userCol.findOne({_id:new ObjectId(doc.partnerId),partnerId:ownerId});
    if (!partner) continue;
    const partnerPrefs = resolveNudgePrefs(partner.nudgePrefs);
    if (!partnerPrefs.partnerNudgeOptIn) continue;
    if (!partner.email || (partner.role === "member" && partner.verifiedEmail !== partner.email)) continue;

    const partnerKey = `plan-nudge-partner:${tomorrowDate}:${ownerId}`;
    const partnerReserved = await reserveMailKey(log, {
      key: partnerKey,
      type: "plan_confirm_partner_nudge",
      planDate: tomorrowDate,
      ownerId,
      role: partner.role,
      to: String(partner.email).toLowerCase(),
    });
    if (!partnerReserved) continue;

    const partnerName =
      (partner.displayName || "friend").split(/\s+/)[0] || "friend";
    const mail = planConfirmNudgeEmail({
      firstName: profile.firstName,
      partnerName,
      forPartner: true,
      diaryUrl: process.env.DIARY_APP_URL,
    });
    const result = await sendMail({
      to: String(partner.email).toLowerCase(),
      ...mail,
    });
    await finalizeMailKey(log, partnerKey, {
      subject: mail.subject,
      ok: result.ok,
      skipped: result.skipped ?? false,
      error: result.error ?? null,
    });
    if (result.ok) sent += 1;
  }

  return { sent };
}

/**
 * Duo soft wake / soft goodnight — Bangla role copy.
 * Morning 7:00–7:02 · Night 22:00–22:02 Asia/Dhaka.
 * Sends even without a confirmed plan (plan context when available).
 */
async function sendDayPartGreetings(
  now: Date,
  part: "morning" | "night",
): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  const targetHour = part === "morning" ? 7 : 22;
  if (hour !== targetHour || minute > 2) return { sent: 0 };

  const planDate = dhakaDateString(now);
  const tomorrowDate = dhakaTomorrowString(now);
  const userCol = await users();
  const planCol = await plans();
  const db = await getDb();
  const log = db.collection("mail_log");
  const duo = await userCol.find({ role: { $in: ["arin", "emon"] } }).toArray();
  let sent = 0;

  for (const doc of duo) {
    const flags = flagsFromUser(doc);
    if (!flags.diary || !doc.email) continue;
    const prefs = resolveNudgePrefs(doc.nudgePrefs);
    if (!prefs.dayPartEmail) continue;

    const ownerId = String(doc._id);
    const profile = await ownerProfile(ownerId);
    if (!profile) continue;

    const key = `day-part:${part}:${planDate}:${ownerId}`;
    const reserved = await reserveMailKey(log, {
      key,
      type: part === "morning" ? "good_morning" : "good_night",
      planDate,
      ownerId,
      role: profile.role === "emon" ? "emon" : "arin",
      to: profile.email,
    });
    if (!reserved) continue;

    const todayPlan = await planCol.findOne({
      ownerId,
      planDate,
      confirmed: true,
    });
    const dayTasks = todayPlan ? asDayTasks(todayPlan.tasks ?? []) : [];
    const frog = dayTasks.find((t) => t.isFrog);
    const done = dayTasks.filter((t) => t.completed).length;

    let tomorrowLocked = false;
    if (part === "night") {
      const tomorrowPlan = await planCol.findOne({
        ownerId,
        planDate: tomorrowDate,
      });
      tomorrowLocked = Boolean(tomorrowPlan?.confirmed);
    }

    const mail = dayPartGreetingEmail({
      part,
      firstName: profile.firstName,
      role: profile.role === "emon" ? "emon" : "arin",
      partnerName: profile.partnerName,
      planDate,
      frogTitle: frog?.title ?? null,
      done: dayTasks.length ? done : undefined,
      total: dayTasks.length || undefined,
      tomorrowLocked,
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

/** Sunday 10:00–10:02 Asia/Dhaka — Us this week digest. */
async function sendSundayUsDigests(now: Date): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  const weekday = formatInTimeZone(now, DHAKA_TZ, "i"); // 1=Mon … 7=Sun
  if (weekday !== "7" || hour !== 10 || minute > 2) return { sent: 0 };

  const today = dhakaDateString(now);
  const weekStart = weekStartMonday(today);
  const userCol = await users();
  const planCol = await plans();
  const awardCol = await awards();
  const db = await getDb();
  const log = db.collection("mail_log");
  const duo = await userCol.find({ role: { $in: ["arin", "emon"] } }).toArray();
  if (duo.length < 1) return { sent: 0 };

  const lines: string[] = [];
  for (const u of duo) {
    const id = String(u._id);
    const name = (u.displayName || u.role).split(/\s+/)[0] || u.role;
    const weekPlans = await planCol
      .find({
        ownerId: id,
        planDate: { $gte: weekStart, $lte: today },
        confirmed: true,
      })
      .toArray();
    let done = 0;
    let total = 0;
    for (const p of weekPlans) {
      for (const t of p.tasks ?? []) {
        total += 1;
        if (t.completed) done += 1;
      }
    }
    const stars = await awardCol.countDocuments({
      ownerId: id,
      studyStar: true,
      awardDate: { $gte: weekStart, $lte: today },
    });
    const streak = await computeStreak(id, today);
    const wallet = await getWallet(id);
    lines.push(
      `${name}: ${done}/${total} tasks · ${stars} stars · streak ${streak} · ${wallet.balance} pts (date ~${EXTRA_DATE_COST})`,
    );
  }

  let sent = 0;
  for (const u of duo) {
    const flags = flagsFromUser(u);
    if (!flags.diary || !u.email || (u.role === "member" && u.verifiedEmail !== u.email)) continue;
    const ownerId = String(u._id);
    const key = `week-us:${weekStart}:${ownerId}`;
    const reserved = await reserveMailKey(log, {
      key,
      type: "week_us_digest",
      weekStart,
      ownerId,
      role: u.role,
      to: String(u.email).toLowerCase(),
    });
    if (!reserved) continue;
    const firstName = (u.displayName || u.role).split(/\s+/)[0] || "friend";
    const mail = weekUsDigestEmail({
      firstName,
      weekStart,
      lines,
      diaryUrl: process.env.DIARY_APP_URL,
    });
    const result = await sendMail({
      to: String(u.email).toLowerCase(),
      ...mail,
    });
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

async function sendTimedReminders(now: Date): Promise<{
  checked: number;
  sent: number;
}> {
  const today = dhakaDateString(now);
  const clock=formatInTimeZone(now,DHAKA_TZ,"HH:mm");
  const dates=clock>="23:45"?[today,dhakaTomorrowString(now)]:[today];
  const col = await plans();
  const dayPlans = await col.find({ planDate:{$in:dates}, confirmed: true }).toArray();
  if (!dayPlans.length) return { checked: 0, sent: 0 };

  const db = await getDb();
  const log = db.collection("mail_log");

  let checked = 0;
  let sent = 0;

  for (const plan of dayPlans) {
    const planDate=plan.planDate;
    const quote=quoteForDate(planDate);
    const profile = await ownerProfile(plan.ownerId);
    if(!profile?.prefs.taskEmail||profile.prefs.pauseTaskUntil>=dhakaDateString(now)||inQuietHours(clock,profile.prefs.quietStart,profile.prefs.quietEnd))continue;
    if (!profile || !profile.diaryEnabled) continue;
    const dayTasks = asDayTasks(plan.tasks ?? []);

    for (const task of plan.tasks ?? []) {
      checked += 1;
      if (task.completed||task.remind===false) continue;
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
        role: profile.role === "emon" ? "emon" : "arin",
        to: profile.email,
      });
      if (!reserved) continue;

      const hourBd = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
      const personalized = await personalizeMail({
        kind: "reminder",
        firstName: profile.firstName,
        role: profile.role === "emon" ? "emon" : "arin",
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

      const current=await col.findOne({_id:plan._id, tasks:{$elemMatch:{id:task.id,title:task.title,completed:false,remind:{$ne:false}}}},{projection:{_id:1}});
      if(!current)continue;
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
      role: profile.role === "emon" ? "emon" : "arin",
      to: profile.email,
    });
    if (!reserved) continue;

    const streak = await computeStreak(plan.ownerId, planDate);
    const frog = dayTasks.find((t) => t.isFrog);
    const personalized = await personalizeMail({
      kind: "midday",
      firstName: profile.firstName,
      role: profile.role === "emon" ? "emon" : "arin",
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

/**
 * 21:00–21:02 Asia/Dhaka — soft emotional nudge if still under 3 ✓
 * (plan had ≥3). Pip cry GIF; 11pm still applies the −50 wrap.
 */
async function sendLowCompletionSoftNudges(
  now: Date,
): Promise<{ sent: number }> {
  const hour = Number(formatInTimeZone(now, DHAKA_TZ, "H"));
  const minute = Number(formatInTimeZone(now, DHAKA_TZ, "m"));
  if (hour !== 21 || minute > 2) return { sent: 0 };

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

    const dayTasks = asDayTasks((plan.tasks ?? []).filter(countsForStudy));
    const done = dayTasks.filter((t) => t.completed).length;
    if (
      !profile.prefs.penalties || dayTasks.length < LOW_COMPLETION_MIN_TASKS ||
      done >= LOW_COMPLETION_MIN_TASKS
    ) {
      continue;
    }

    const key = `soft-warn:${planDate}:${plan.ownerId}`;
    const reserved = await reserveMailKey(log, {
      key,
      type: "low_completion_soft_warn",
      planDate,
      ownerId: plan.ownerId,
      role: profile.role === "emon" ? "emon" : "arin",
      to: profile.email,
    });
    if (!reserved) continue;

    const frog = dayTasks.find((t) => t.isFrog);
    const missed = dayTasks.filter((t) => !t.completed).map((t) => t.title);
    const streak = await computeStreak(plan.ownerId, planDate);

    const personalized = await personalizeMail({
      kind: "nightly",
      firstName: profile.firstName,
      role: profile.role === "emon" ? "emon" : "arin",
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
    });

    const mail = nightlyDigestEmail({
      planDate,
      firstName: profile.firstName,
      tasks: dayTasks,
      streak,
      personalized: {
        ...personalized,
        subject:
          personalized.subject ||
          `${profile.firstName}, Pip’s a little teary — ${LOW_COMPLETION_MIN_TASKS}+ ✓ before 11?`,
        hook:
          personalized.hook ||
          `Only ${done}/${dayTasks.length} done. A couple more ✓ before 11pm keeps the −${LOW_COMPLETION_PENALTY} away — Pip’s rooting for you.`,
        cta:
          personalized.cta ||
          "Open Today, pick the smallest unfinished task, and give Pip a reason to smile.",
        buttonLabel: personalized.buttonLabel || "আজকের লিস্ট",
      },
      diaryUrl: process.env.DIARY_APP_URL,
      variant: "soft_warn",
      lowCompletionPenalty: {
        penalty: LOW_COMPLETION_PENALTY,
        minTasks: LOW_COMPLETION_MIN_TASKS,
        completed: done,
      },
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
      role: profile.role === "emon" ? "emon" : "arin",
      to: profile.email,
    });
    if (!reserved) continue;

    const dayTasks = asDayTasks((plan.tasks ?? []).filter(countsForStudy));
    const done = dayTasks.filter((t) => t.completed).length;
    const frog = dayTasks.find((t) => t.isFrog);
    const missed = dayTasks.filter((t) => !t.completed).map((t) => t.title);
    const streak = await computeStreak(plan.ownerId, planDate);

    // Close the day score: <3 completed (plan had ≥3) → −50 pts
    const endScore = computeEndOfDayScore(plan.tasks ?? [],profile.prefs.penalties);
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
      role: profile.role === "emon" ? "emon" : "arin",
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
    role: profile.role === "emon" ? "emon" : "arin",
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
    role: profile.role === "emon" ? "emon" : "arin",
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
  tasks: Array<{ title: string;remind?:boolean }>,
): Array<{ title: string; remindClock: string; startClock: string }> {
  const lines: Array<{
    title: string;
    remindClock: string;
    startClock: string;
  }> = [];
  for (const task of tasks) {
    if(task.remind===false)continue;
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
