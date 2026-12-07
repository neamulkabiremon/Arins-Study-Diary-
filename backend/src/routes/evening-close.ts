import { randomUUID } from "node:crypto";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaDateString, dhakaTomorrowString } from "../dates.js";
import { json, parseJsonBody } from "../http.js";
import { eveningCloses, notes, plans } from "../mongo.js";
import { eveningCloseSchema } from "../schema.js";
import type { StudyTaskDoc } from "../types.js";

export async function handleGetEveningClose(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const qs = event.queryStringParameters ?? {};
  const closeDate =
    qs.date && /^\d{4}-\d{2}-\d{2}$/.test(qs.date)
      ? qs.date
      : dhakaDateString();
  const doc = await (await eveningCloses()).findOne({
    ownerId: user.id,
    closeDate,
  });
  return json(
    200,
    {
      closeDate,
      close: doc
        ? {
            finished: doc.finished,
            slipped: doc.slipped,
            lineToPartner: doc.lineToPartner,
            seededTomorrow: doc.seededTomorrow,
            noteSent: doc.noteSent,
            updatedAt: doc.updatedAt.toISOString(),
          }
        : null,
    },
    event,
  );
}

/**
 * Evening close ritual — idempotent upsert for today (Dhaka).
 * Safe: never deletes plans; seedTomorrow only adds missing titles.
 */
export async function handlePostEveningClose(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = eveningCloseSchema.parse(parseJsonBody(event));
  const closeDate = dhakaDateString();
  const tomorrow = dhakaTomorrowString();
  const now = new Date();
  const col = await eveningCloses();

  let seededTomorrow = false;
  if (body.seedTomorrow) {
    seededTomorrow = await seedIncompleteOntoTomorrow(user.id, closeDate, tomorrow);
  }

  let noteSent = false;
  const line = body.lineToPartner.trim();
  if (body.sendToPartner && line) {
    noteSent = await postPartnerLine(user, line);
  }

  await col.updateOne(
    { ownerId: user.id, closeDate },
    {
      $set: {
        finished: body.finished.trim(),
        slipped: body.slipped.trim(),
        lineToPartner: line,
        seededTomorrow,
        noteSent,
        updatedAt: now,
      },
      $setOnInsert: {
        ownerId: user.id,
        closeDate,
        createdAt: now,
      },
    },
    { upsert: true },
  );

  return json(
    200,
    {
      ok: true,
      closeDate,
      seededTomorrow,
      noteSent,
    },
    event,
  );
}

async function seedIncompleteOntoTomorrow(
  ownerId: string,
  today: string,
  tomorrow: string,
): Promise<boolean> {
  const planCol = await plans();
  const todayPlan = await planCol.findOne({ ownerId, planDate: today });
  if (!todayPlan?.tasks?.length) return false;

  const incomplete = todayPlan.tasks.filter((t) => !t.completed);
  if (!incomplete.length) return false;

  const existing = await planCol.findOne({ ownerId, planDate: tomorrow });
  if (existing?.confirmed) {
    // Never mutate a locked tomorrow plan.
    return false;
  }

  const existingTitles = new Set(
    (existing?.tasks ?? []).map((t) => t.title.trim().toLowerCase()),
  );
  const toAdd: StudyTaskDoc[] = incomplete
    .filter((t) => !existingTitles.has(t.title.trim().toLowerCase()))
    .map((t, i) => ({
      id: randomUUID(),
      title: t.title,
      tags: t.tags ?? [],
      isFrog: false,
      firstFiveMinutes: t.firstFiveMinutes ?? null,
      completed: false,
      completedAt: null,
      uncertain: false,
      sortOrder: (existing?.tasks?.length ?? 0) + i,
      carriedFromDate: today,
    }));

  if (!toAdd.length) return Boolean(existing);

  if (existing) {
    await planCol.updateOne(
      { _id: existing._id },
      {
        $push: { tasks: { $each: toAdd } },
        $set: { updatedAt: new Date() },
      },
    );
  } else {
    await planCol.insertOne({
      ownerId,
      planDate: tomorrow,
      confirmed: false,
      tasks: toAdd,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  return true;
}

async function postPartnerLine(
  user: {
    id: string;
    role: "arin" | "emon" | "member";
    displayName?: string;
  },
  body: string,
): Promise<boolean> {
  const { displayNameFor, partnerEmailFor } = await import("../partner.js");
  const authorName = displayNameFor(user);
  const col = await notes();
  await col.insertOne({
    authorId: user.id,
    authorRole: user.role,
    authorName,
    body: `Evening note · ${body}`,
    createdAt: new Date(),
  });

  void (async () => {
    try {
      const { sendMail } = await import("../mail/smtp.js");
      const { encouragementNoteEmail } = await import("../mail/templates.js");
      const partnerMail = await partnerEmailFor(user.id, user.role);
      if (!partnerMail?.email) return;
      const mail = encouragementNoteEmail({
        fromName: authorName.split(/\s+/)[0] || authorName,
        toName: partnerMail.name.split(/\s+/)[0] || partnerMail.name,
        body,
        diaryUrl: `${(process.env.DIARY_APP_URL || "https://www.frogoday.com").replace(/\/+$/, "")}/together?tab=notes`,
      });
      await sendMail({ to: partnerMail.email, ...mail });
    } catch {
      /* non-fatal */
    }
  })();

  return true;
}
