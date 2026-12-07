import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { json, parseJsonBody } from "../http.js";
import { datePlans } from "../mongo.js";
import { displayNameFor, duoOwnerIds } from "../partner.js";
import { datePlanUpsertSchema } from "../schema.js";
import type { DatePlanDoc } from "../types.js";

function serialize(doc: DatePlanDoc) {
  return {
    id: String(doc._id),
    dateKey: doc.dateKey,
    answers: doc.answers,
    authorId: doc.authorId,
    authorRole: doc.authorRole,
    authorName: doc.authorName,
    quizStep: doc.quizStep ?? null,
    completed: Boolean(doc.completed),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

/** GET /date-plans?dateKey=YYYY-MM-DD — both people's plans for that day. */
export async function handleGetDatePlan(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const dateKey =
    event.queryStringParameters?.dateKey?.trim() || "2026-12-04";
  const ownerIds = await duoOwnerIds(user.id, user.role);
  const col = await datePlans();
  const rows = await col
    .find({ dateKey, authorId: { $in: ownerIds } })
    .sort({ authorRole: 1 })
    .toArray();
  return json(
    200,
    {
      dateKey,
      plans: rows.map(serialize),
      plan: rows[0] ? serialize(rows[0]) : null,
    },
    event,
  );
}

/** GET /date-plans/history — recent date keys for revisiting later. */
export async function handleListDatePlans(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const ownerIds = await duoOwnerIds(user.id, user.role);
  const col = await datePlans();
  const rows = await col
    .find({ authorId: { $in: ownerIds } })
    .sort({ updatedAt: -1 })
    .limit(40)
    .toArray();

  const byDate = new Map<
    string,
    { dateKey: string; updatedAt: string; authors: string[] }
  >();
  for (const row of rows) {
    const cur = byDate.get(row.dateKey) ?? {
      dateKey: row.dateKey,
      updatedAt: row.updatedAt.toISOString(),
      authors: [] as string[],
    };
    const name = row.authorName.split(/\s+/)[0] || row.authorRole;
    if (!cur.authors.includes(name)) cur.authors.push(name);
    if (row.updatedAt.toISOString() > cur.updatedAt) {
      cur.updatedAt = row.updatedAt.toISOString();
    }
    byDate.set(row.dateKey, cur);
  }

  return json(
    200,
    {
      history: [...byDate.values()].sort((a, b) =>
        a.updatedAt < b.updatedAt ? 1 : -1,
      ),
    },
    event,
  );
}

/** POST /date-plans — upsert *my* answers (partial drafts OK). */
export async function handleUpsertDatePlan(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = datePlanUpsertSchema.parse(parseJsonBody(event));

  const authorName = displayNameFor(user);
  const now = new Date();
  const col = await datePlans();
  const ownerIds = await duoOwnerIds(user.id, user.role);

  await col.updateOne(
    { dateKey: body.dateKey, authorId: user.id },
    {
      $set: {
        answers: body.answers,
        authorId: user.id,
        authorRole: user.role,
        authorName,
        quizStep: body.quizStep ?? null,
        completed: Boolean(body.completed),
        updatedAt: now,
      },
      $setOnInsert: {
        dateKey: body.dateKey,
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const mine = await col.findOne({
    dateKey: body.dateKey,
    authorId: user.id,
  });
  const all = await col
    .find({ dateKey: body.dateKey, authorId: { $in: ownerIds } })
    .sort({ authorRole: 1 })
    .toArray();

  return json(
    200,
    {
      plan: mine ? serialize(mine) : null,
      plans: all.map(serialize),
    },
    event,
  );
}
