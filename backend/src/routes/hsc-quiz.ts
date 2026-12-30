import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { getDb } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";

const question = z.object({
  q: z.string().trim().min(1).max(2000),
  options: z
    .array(z.string().trim().min(1).max(500))
    .length(4)
    .refine((a) => new Set(a).size === 4),
  correct: z.number().int().min(0).max(3),
  why: z.string().trim().min(1).max(2400),
  source: z.string().max(4000).optional(),
});
export const quizSchema = z
  .object({
    id: z.string().uuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    mode: z.enum(["Practice", "Exam", "Retry"]),
    items: z.array(question).min(1).max(30),
    answers: z.array(z.number().int().min(-1).max(3)),
    flags: z.array(z.boolean()),
    submitted: z.boolean(),
    started: z.number().int().nonnegative(),
    finished: z.number().int().nonnegative().optional(),
  })
  .refine(
    (q) =>
      q.items.length === q.answers.length &&
      q.items.length === q.flags.length &&
      new Set(q.items.map((x) => x.q)).size === q.items.length &&
      (!q.submitted || (!q.answers.includes(-1) && !!q.finished)),
  );
export async function hscQuiz(event: APIGatewayProxyEventV2) {
  const { id: ownerId, features } = await requireUser(event);
  if (!features.hsc) return json(403,{error:"HSC disabled"},event);
  const { chapter = "", id = "" } = event.queryStringParameters ?? {};
  if (
    !/^[a-z0-9]+-\d{1,6}$/.test(chapter) ||
    (id && !z.string().uuid().safeParse(id).success)
  )
    return json(400, { error: "Invalid quiz key" }, event);
  const col = (await getDb()).collection<{
    _id: string;
    ownerId: string;
    chapter: string;
    version: string;
    value: z.infer<typeof quizSchema>;
    points: number;
    total: number;
  }>("study_snapshots");
  const filter = { _id: ownerId + ":quiz:" + chapter + ":" + id, ownerId };
  if (event.requestContext.http.method === "GET") {
    if (id)
      return json(
        200,
        (await col.findOne(filter, {
          projection: { _id: 0, version: 1, value: 1 },
        })) ?? {},
        event,
      );
    const history = await col
      .find(
        { ownerId, chapter },
        {
          projection: {
            _id: 0,
            "value.id": 1,
            "value.date": 1,
            "value.mode": 1,
            "value.started": 1,
            "value.submitted": 1,
            points: 1,
            total: 1,
          },
        },
      )
      .sort({ "value.started": -1 })
      .toArray();
    return json(200, { history }, event);
  }
  if (!id || (event.body?.length ?? 0) > 450000)
    return json(400, { error: "Invalid quiz" }, event);
  const input = z
    .object({ version: z.string().uuid().nullable(), value: quizSchema })
    .safeParse(parseJsonBody(event));
  if (!input.success || input.data.value.id !== id)
    return json(400, { error: "Invalid quiz" }, event);
  const { version, value } = input.data;
  const next = {
    version: crypto.randomUUID(),
    value,
    points: value.items.filter((q, i) => q.correct === value.answers[i]).length,
    total: value.items.length,
  };
  try {
    if (!version) await col.insertOne({ ...filter, chapter, ...next });
    else if (
      !(
        await col.updateOne(
          { ...filter, version, "value.submitted": false },
          { $set: next },
        )
      ).matchedCount
    )
      return json(409, { error: "Attempt changed" }, event);
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      return json(409, { error: "Attempt changed" }, event);
    throw e;
  }
  return json(200, { version: next.version }, event);
}
