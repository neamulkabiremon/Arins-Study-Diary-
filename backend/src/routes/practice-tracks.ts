import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { getDb } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";
import { interviewBank } from "../interview-bank.js";
import { randomUUID } from "node:crypto";
import { mockBank } from "../aws-mock.js";
import { awsBank } from "../aws-bank.js";
const attempt = z.object({
  id: z.string().uuid(),
  date: z.string().datetime(),
  mode: z.string().max(50),
  results: z
    .array(
      z.object({
        index: z.number().int().nonnegative(),
        score: z.number().int().min(0).max(10),
        answer: z.string().max(3000).optional(),
        feedback: z.string().max(12000).optional(),
        delivery: z
          .object({
            seconds: z.number(),
            wpm: z.number(),
            pauses: z.number(),
            uncertain: z.array(z.string().max(150)).max(20),
          })
          .optional(),
        selected: z.array(z.number().int().min(0).max(3)).max(4).optional(),
      }),
    )
    .min(1)
    .max(75),
});
export async function practiceTracks(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const track = event.queryStringParameters?.track;
  if (!track)
    return json(
      200,
      {
        french: user.features.french,
        hsc: user.features.hsc,
        interview: user.features.interview,
        awsExam: user.features.awsExam,
      },
      event,
    );
  if (track === "french") {
    if (!user.features.french)
      return json(403, { error: "French practice disabled" }, event);
    return frenchProgress(event, user.id);
  }
  if ((track !== "interview" && track !== "awsExam") || !user.features[track])
    return json(403, { error: "Practice disabled" }, event);
  const ownerId = user.id;
  const db = (await getDb()).collection<{
    _id: string;
    ownerId: string;
    track: string;
    attempt?: z.infer<typeof attempt>;
    profile?: string;
    intro?: string;
  }>("practice_tracks");
  const modern = event.queryStringParameters?.v === "2";
  const completeBank = [...awsBank, ...mockBank];
  const questions =
    track === "interview" ? interviewBank : modern ? completeBank : awsBank;
  if (event.requestContext.http.method === "GET") {
    const requested = event.queryStringParameters?.entry;
    if (requested) {
      const log = await db.findOne({
        _id: ownerId + ":" + track + ":" + requested,
        ownerId,
        track,
      });
      return log
        ? json(200, log.attempt, event)
        : json(404, { error: "No matching entry" }, event);
    }
    const offset = modern
      ? Math.max(
          0,
          Math.min(
            100000,
            Number.parseInt(event.queryStringParameters?.offset || "0", 10) ||
              0,
          ),
        )
      : 0;
    const page = modern ? 40 : 500;
    const docs = await db
      .find(
        { ownerId, track,...(!modern&&track==="awsExam"?{"attempt.results.index":{$not:{$gte:awsBank.length}}}:{}) },
        {
          projection: {
            "attempt.results.answer": 0,
            "attempt.results.feedback": 0,
            "attempt.results.delivery": 0,
          },
        },
      )
      .sort({ "attempt.date": -1, _id: -1 })
      .skip(offset)
      .limit(page + 1)
      .toArray();
    const profile =
      track === "interview" && user.role === "emon"
        ? await db.findOne({
            _id: ownerId + ":profile",
            ownerId,
            track: "profile",
          })
        : null;
    const response = json(
      200,
      {
        questions: offset ? undefined : questions,
        drillCount: awsBank.length,
        progress:modern&&!offset?await db.aggregate([
          {$match:{ownerId,track}},{$sort:{"attempt.date":-1}},{$unwind:"$attempt.results"},
          {$group:{_id:"$attempt.results.index",score:{$first:"$attempt.results.score"},date:{$first:"$attempt.date"},firstScore:{$last:"$attempt.results.score"},days:{$addToSet:{$cond:[{$gte:["$attempt.results.score",8]},{$substrBytes:["$attempt.date",0,10]},null]}}}},
          {$project:{score:1,date:1,firstScore:1,days:{$slice:[{$setDifference:["$days",[null]]},4]}}}
        ]).toArray():undefined,
        more: docs.length > page,
        history: docs.slice(0, page).map((d) => d.attempt),
        profile: profile?.profile,
        intro: profile?.intro,
      },
      event,
    );
    if (typeof response === "object")
      response.headers = {
        ...response.headers,
        "Cache-Control": "private, no-store",
      };
    return response;
  }
  const parsed = attempt.safeParse(parseJsonBody(event));
  if (
    !parsed.success ||
    parsed.data.results.some((r) => r.index >= questions.length)
  )
    return json(400, { error: "Invalid attempt" }, event);
  const data = parsed.data;
  if (
    (track === "interview" && data.results.length > 20) ||
    (track === "awsExam" &&
      data.results.some((r) => r.answer || r.feedback || r.delivery)) ||
    JSON.stringify(data).length > 150000
  )
    return json(400, { error: "Invalid log" }, event);
  if (track === "awsExam")
    for (const r of data.results) {
      const selected = new Set(r.selected);
      r.score = completeBank[r.index].options.every(
        (o, i) => o.correct === selected.has(i),
      )
        ? 10
        : 0;
    }
  const filter = { _id: ownerId + ":" + track + ":" + data.id, ownerId, track };
  await db.updateOne(
    filter,
    { $setOnInsert: { attempt: data } },
    { upsert: true },
  );
  return json(200, { ok: true }, event);
}

const lesson = z.object({
  revision: z.string().uuid().nullable().optional(),
  day: z.number().int().min(1).max(186),
  reading: z.boolean(),
  listening: z.boolean(),
  speaking: z.boolean(),
  writing: z.boolean(),
  written: z.string().max(1600),
  spoken: z.string().max(1600),
});
async function frenchProgress(event: APIGatewayProxyEventV2, ownerId: string) {
  const db = (await getDb()).collection<{
    _id: string;
    ownerId: string;
    track: string;
    updated: Date;
    lesson: z.infer<typeof lesson>;
  }>("practice_tracks");
  const track = "french";
  if (event.requestContext.http.method === "GET") {
    const rows = await db
      .find({ ownerId, track })
      .sort({ updated: -1 })
      .limit(186)
      .toArray();
    return json(200, { lessons: rows.map((row) => row.lesson) }, event);
  }
  const result = lesson.safeParse(parseJsonBody(event));
  if (!result.success) return json(400, { error: "Invalid lesson" }, event);
  const value = result.data;
  const filter = { _id: ownerId + ":french:" + value.day, ownerId, track };
  const next = { ...value, revision: randomUUID() };
  const prior = await db.findOne(filter);
  const conflict = async () =>
    json(409, { lesson: (await db.findOne(filter))?.lesson }, event);
  if (prior) {
    if ((prior.lesson.revision ?? null) !== (value.revision ?? null))
      return conflict();
    const changed = await db.updateOne(
      { ...filter, "lesson.revision": value.revision ?? null },
      { $set: { lesson: next, updated: new Date() } },
    );
    if (!changed.matchedCount) return conflict();
  } else {
    if (value.revision) return conflict();
    try {
      await db.insertOne({ ...filter, lesson: next, updated: new Date() });
    } catch (e) {
      if ((e as { code?: number }).code === 11000) return conflict();
      throw e;
    }
  }
  return json(200, { ok: true, lesson: next }, event);
}
