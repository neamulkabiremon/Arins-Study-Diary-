import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { getDb } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";
import { interviewBank } from "../interview-bank.js";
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
      { hsc:user.features.hsc, interview: user.features.interview, awsExam: user.features.awsExam },
      event,
    );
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
  const questions = track === "interview" ? interviewBank : awsBank;
  if (event.requestContext.http.method === "GET") {
    const docs = await db
      .find({ ownerId, track })
      .sort({ "attempt.date": -1 })
      .limit(500)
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
        questions,
        history: docs.map((d) => d.attempt),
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
  if (track === "awsExam")
    for (const r of data.results) {
      const selected = new Set(r.selected);
      r.score = awsBank[r.index].options.every(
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
