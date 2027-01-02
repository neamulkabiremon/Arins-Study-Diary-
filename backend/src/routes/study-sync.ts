import {library} from "../read-schema.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { getDb } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const attempt = z
  .object({
    date: day,
    kind: z.enum(["Paper", "AI", "Recall"]),
    points: z.number().nonnegative(),
    total: z.number().positive(),
    ref: z.string(),
  })
  .strict();
const entry = z
  .object({
    done: day.optional(),
    reviews: z.array(day).max(3),
    scores: z.array(attempt),
    name: z.string().optional(),
    hidden: z.boolean().optional(),
    priority: z.boolean().optional(),
  })
  .strict();
const part = z
  .object({
    name: z.enum(["MCQ", "Written", "Practical"]),
    earned: z.number().nonnegative(),
    max: z.number().positive().max(500),
  })
  .strict()
  .refine((x) => x.earned <= x.max);
export const mock = z
  .object({
    id: z.string().uuid(),
    paper: z.string().max(40),
    date: day,
    parts: z.array(part).min(1).max(3),
  })
  .strict()
  .refine((m) => new Set(m.parts.map((p) => p.name)).size === m.parts.length);
const hsc = z
  .object({
    deadline: day,
    confirmed: z.boolean().optional(),
    mocks: z.array(mock).optional(),
    estimate: z.number().min(0).max(100),
    entries: z.record(z.string().regex(/^[a-zA-Z0-9_-]+-\d+$/), entry),
    extra: z.record(
      z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/),
      z.array(z.string()),
    ),
  })
  .strict();
const slot = z.object({
  lesson: z.string(),
  from: z.string(),
  until: z.string(),
  days: z.array(z.number().int().min(0).max(6)),
  optional: z.boolean().optional(),
  skip: z.array(day).optional(),
});
const exams = z.array(
  slot.extend({
    id: z.string(),
    name: z.string(),
    date: day,
    start: day,
    chapters: z.array(
      z.object({
        name: z.string(),
        state: z.enum(["New", "Weak", "Revised"]),
        review: z.string(),
        last: z.string().optional(),
      }),
    ),
    scores: z.array(z.number()),
    mistakes: z.array(z.string()),
    lessons: z.array(slot).optional(),
  }),
);
const cards=z.array(z.object({id:z.string().max(100),subject:z.string(),q:z.string(),a:z.string(),source:z.string(),due:day,wins:z.number().int().nonnegative(),attempts:z.number().int().nonnegative(),mistake:z.boolean(),last:day.optional()})).max(3000);
export const bridge = z.array(z.number().int().min(0).max(59)).max(60).refine(ids=>new Set(ids).size===ids.length);
const draft = z.object({
  revision: z.string().nullable(),
  photo: z.string().nullable(),
  exam: z.boolean().optional(),
  tasks: z.array(
    z
      .object({
        clientId: z.string(),
        title: z.string(),
        tags: z.array(z.string()),
        isFrog: z.boolean(),
        uncertain: z.boolean().optional(),
        remind: z.boolean().optional(),
        firstFiveMinutes: z.string().nullable().optional(),
      })
      .passthrough(),
  ),
});
export async function studySync(event: APIGatewayProxyEventV2) {
  const { id: ownerId, features } = await requireUser(event);
  if (event.queryStringParameters?.key === "hsc2027" && !features.hsc) return json(403,{error:"HSC disabled"},event);
  const key = event.queryStringParameters?.key || "";
  if(key==="bridge"&&!features.french)return json(403,{error:"French disabled"},event);
  if(key==="read"&&!features.diary)return json(403,{error:"Study disabled"},event);
  if (key !== "read" && key !== "bridge" && key !== "hsc2027" && key !== "cards" && key !== "exams" && !day.safeParse(key).success)
    return json(400, { error: "Invalid study key" }, event);
  const col = (await getDb()).collection<{
    _id: string;
    ownerId: string;
    version: string;
    value: unknown;
  }>("study_snapshots");
  const filter = { _id: ownerId + ":" + key, ownerId };
  const read = async () => {
    const row = await col.findOne(filter);
    return { version: row?.version ?? null, value: row?.value ?? null };
  };
  if (event.requestContext.http.method === "GET")
    return json(200, await read(), event);
  if ((event.body?.length ?? 0) > (key==="read"?1550000:450000))
    return json(413, { error: "Study file too large" }, event);
  const parsed = z
    .object({
      version: z.string().uuid().nullable(),
      value:
        key==="read"?library:key==="bridge"?bridge:key==="cards"?cards:key === "hsc2027" ? hsc : (key === "exams" ? exams : draft).nullable(),
    })
    .safeParse(parseJsonBody(event));
  if (!parsed.success) return json(400, { error: "Invalid study file" }, event);
  const { version, value } = parsed.data;
  const next = { version: randomUUID(), value };
  try {
    if (!version) await col.insertOne({ ...filter, ...next });
    else if (
      !(await col.updateOne({ ...filter, version }, { $set: next }))
        .matchedCount
    )
      return json(409, await read(), event);
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      return json(409, await read(), event);
    throw e;
  }
  return json(200, next, event);
}
