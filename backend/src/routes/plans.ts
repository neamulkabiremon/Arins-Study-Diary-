import { randomUUID } from "crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaTomorrowString } from "../dates.js";
import { flagsFromUser } from "../feature-flags.js";
import { json, parseJsonBody } from "../http.js";
import { ObjectId, plans, users, mediaObjects } from "../mongo.js";
import { confirmPlanSchema } from "../schema.js";
import type { StudyTaskDoc } from "../types.js";

export async function handleConfirmPlan(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const userDoc = await (await users()).findOne({ _id: new ObjectId(user.id) });
  if (userDoc && !flagsFromUser(userDoc).diary) {
    return json(
      403,
      { error: "Diary / Plan is turned off for this account in Admin." },
      event,
    );
  }
  const parsed = confirmPlanSchema.parse(parseJsonBody(event));
  const planDate = parsed.planDate ?? dhakaTomorrowString();

  let taskInputs = parsed.tasks.map((t, i) => ({ ...t, sort: i }));
  if (!taskInputs.some((t) => t.isFrog)) {
    taskInputs = taskInputs.map((t, i) => ({ ...t, isFrog: i === 0 }));
  } else {
    let seen = false;
    taskInputs = taskInputs.map((t) => {
      if (!t.isFrog) return t;
      if (seen) return { ...t, isFrog: false };
      seen = true;
      return t;
    });
  }

  const { parseTaskStartMinutes } = await import("../mail/parse-task-time.js");
  const sortedInputs = [...taskInputs].sort((a, b) => {
    const am = parseTaskStartMinutes(a.title);
    const bm = parseTaskStartMinutes(b.title);
    if (am == null && bm == null) return a.sort - b.sort;
    if (am == null) return 1;
    if (bm == null) return -1;
    return am - bm;
  });

  const col = await plans();

  // Preserve completed flags when re-confirming the same day's plan (same titles)
  const existing = await col.findOne({ ownerId: user.id, planDate });
  if (
    parsed.draftOnly &&
    (existing?.confirmed || planDate !== dhakaTomorrowString())
  ) {
    return json(
      409,
      {
        error: "Tomorrow changed or already has a plan. Refresh to review it.",
      },
      event,
    );
  }
  const revision = parsed.expectedRevision;
  if (
    revision !== undefined &&
    revision !== (existing?.confirmed ? existing.updatedAt.toISOString() : null)
  )
    return json(
      409,
      {
        error:
          "Plan changed elsewhere. Reload the saved plan before replacing it.",
      },
      event,
    );
  const titles = taskInputs.map((t) => t.title.toLowerCase());
  if (new Set(titles).size !== titles.length)
    return json(
      400,
      { error: "Give duplicate tasks different titles or times." },
      event,
    );
  const prevById = new Map(existing?.tasks.map((t) => [t.id, t]));
  const used = new Set<string>();
  const prevByTitle = new Map(
    (existing?.tasks ?? []).map((t) => [t.title.trim().toLowerCase(), t]),
  );

  const tasks: StudyTaskDoc[] = sortedInputs.map((t, i) => {
    const prev = t.clientId
      ? prevById.get(t.clientId)
      : prevByTitle.get(t.title.trim().toLowerCase());
    if (prev && used.has(prev.id))
      throw Object.assign(new Error("Duplicate task"), { statusCode: 400 });
    if (prev) used.add(prev.id);
    return {
      ...prev,
      remind: t.remind ?? prev?.remind ?? true,
      id: prev?.id ?? randomUUID(),
      title: t.title,
      tags: t.tags,
      isFrog: t.isFrog,
      firstFiveMinutes: t.firstFiveMinutes ?? null,
      completed: prev?.completed ?? false,
      completedAt: prev?.completedAt ?? null,
      uncertain: t.uncertain ?? false,
      sortOrder: i,
    };
  });

  const now = new Date();
  // Keep the GridFS photo from /upload when confirm omits photoPath
  const nextPhotoId =
    parsed.photoPath !== undefined && parsed.photoPath !== null
      ? parsed.photoPath
      : (existing?.photoFileId ?? null);
  const photo =
    nextPhotoId &&
    nextPhotoId !== existing?.photoFileId &&
    ObjectId.isValid(nextPhotoId)
      ? await (
          await mediaObjects()
        ).findOne({
          _id: new ObjectId(nextPhotoId),
          ownerId: user.id,
          kind: "notebook",
          planDate,
        })
      : null;
  if (nextPhotoId && nextPhotoId !== existing?.photoFileId && !photo)
    return json(400, { error: "Choose a notebook photo for this day." }, event);
  const write = await col
    .updateOne(
      {
        ownerId: user.id,
        planDate,
        ...(existing
          ? { _id: existing._id, updatedAt: existing.updatedAt }
          : { updatedAt: { $exists: false } }),
      },
      {
        $set: {
          ownerId: user.id,
          planDate,
          photoFileId: nextPhotoId,
          ...(photo
            ? {
                photoStorage: photo.storage,
                photoS3Key: photo.s3Key || null,
                photoSha256: photo.sha256,
              }
            : {}),
          confirmed: true,
          tasks,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: !existing },
    )
    .catch((error) => {
      if (error.code === 11000) return null;
      throw error;
    });
  if (!write || (!write.matchedCount && !write.upsertedCount))
    return json(409, { error: "Plan changed. Refresh to review." }, event);
  const saved = await col.findOne({ ownerId: user.id, planDate });

  // Task details belong to the planner. A nudge preference never grants access to titles.
  if (
    userDoc?.email &&
    (userDoc.role !== "member" || userDoc.verifiedEmail === userDoc.email) &&
    userDoc.nudgePrefs?.planConfirmEmail !== false &&
    planDate === dhakaTomorrowString()
  ) {
    try {
      const { sendMail } = await import("../mail/smtp.js");
      const { planArmedEmail } = await import("../mail/templates.js");
      const { quoteForDate } = await import("../mail/quotes.js");
      const { buildReminderSchedule } = await import("../mail/reminders.js");
      const mail = planArmedEmail({
        planDate,
        tasks,
        reminderLines: buildReminderSchedule(planDate, tasks),
        quote: quoteForDate(planDate),
      });
      await sendMail({ to: userDoc.email, ...mail });
    } catch {
      console.error("[mail] plan receipt failed");
    }
  }

  return json(
    200,
    { planId: String(saved?._id), planDate, updatedAt: now.toISOString() },
    event,
  );
}

export async function handleGetToday(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const { dhakaDateString } = await import("../dates.js");
  const planDate = dhakaDateString();
  const col = await plans();
  const plan = await col.findOne({
    ownerId: user.id,
    planDate,
    confirmed: true,
  });
  const { computeStreak } = await import("../streak.js");
  const { awards, users, ObjectId } = await import("../mongo.js");
  const streak = await computeStreak(user.id, planDate);
  const award = await (
    await awards()
  ).findOne({
    ownerId: user.id,
    awardDate: planDate,
  });
  const userDoc = await (
    await users()
  ).findOne({
    _id: new ObjectId(user.id),
  });
  let mood = (award?.mood as string | null | undefined) ?? null;
  if (!mood && userDoc?.moodDate === planDate) {
    mood = userDoc.moodToday ?? null;
  }
  const focusRaw = userDoc?.focusStatus;
  const focusStatus =
    focusRaw && focusRaw.endsAt && new Date(focusRaw.endsAt) > new Date()
      ? {
          taskId: focusRaw.taskId,
          taskTitle: focusRaw.taskTitle ?? null,
          minutes: focusRaw.minutes,
          endsAt:
            focusRaw.endsAt instanceof Date
              ? focusRaw.endsAt.toISOString()
              : String(focusRaw.endsAt),
          startedAt:
            focusRaw.startedAt instanceof Date
              ? focusRaw.startedAt.toISOString()
              : String(focusRaw.startedAt),
        }
      : null;

  return json(
    200,
    {
      plan: plan ? serializePlan(plan) : null,
      planDate,
      streak,
      mood,
      focusStatus,
    },
    event,
  );
}

export async function handleGetTomorrow(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const planDate = dhakaTomorrowString();
  const col = await plans();
  // Return draft or confirmed — photo + tasks survive refresh
  const plan = await col.findOne({ ownerId: user.id, planDate });
  return json(
    200,
    { plan: plan ? serializePlan(plan) : null, planDate },
    event,
  );
}

function serializePlan(plan: {
  _id?: { toString(): string };
  ownerId: string;
  planDate: string;
  photoFileId?: string | null;
  confirmed: boolean;
  tasks: StudyTaskDoc[];
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: String(plan._id),
    ownerId: plan.ownerId,
    planDate: plan.planDate,
    photoPath: plan.photoFileId ?? null,
    confirmed: Boolean(plan.confirmed),
    tasks: (plan.tasks ?? []).map((t) => ({
      ...t,
      completedAt: t.completedAt
        ? t.completedAt instanceof Date
          ? t.completedAt.toISOString()
          : t.completedAt
        : null,
    })),
    createdAt:
      plan.createdAt instanceof Date
        ? plan.createdAt.toISOString()
        : String(plan.createdAt),
    updatedAt:
      plan.updatedAt instanceof Date
        ? plan.updatedAt.toISOString()
        : String(plan.updatedAt),
  };
}
