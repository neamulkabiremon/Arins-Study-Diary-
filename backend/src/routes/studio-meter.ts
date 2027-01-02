import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireRole } from "../auth.js";
import { getDb, ObjectId, users } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";
import { z } from "zod";
const limits = z
  .object({
    minutes: z.number().int().min(0).max(1440),
    cents: z.number().int().min(0).max(50000),
    premium: z.boolean(),
  })
  .strict();
type Policy = z.infer<typeof limits>;
const defaults: Policy = { minutes: 60, cents: 1000, premium: true };
type Row = {
  _id: string;
  policy?: Policy;
  day?: string;
  month?: string;
  seconds?: number;
  micro?: number;
  characters?: number;
};
const meter = async () => (await getDb()).collection<Row>("interview_meter");
const today = () => new Date(Date.now() + 21600000).toISOString().slice(0, 10);
export function snapshot(row: Row | null, day = today()) {
  return {
    policy: row?.policy ?? defaults,
    seconds: row?.day === day ? (row.seconds ?? 0) : 0,
    micro: row?.month === day.slice(0, 7) ? (row.micro ?? 0) : 0,
    characters: row?.month === day.slice(0, 7) ? (row.characters ?? 0) : 0,
  };
}
// Conservative application allowance, in millionths of a dollar. Reserve before the AWS request.
export async function reserve(
  id: string,
  seconds: number,
  characters: number,
  premium = false,
) {
  const col = await meter(),
    day = today(),
    month = day.slice(0, 7);
  const charge =
    characters * (premium ? 30 : 16) +
    (seconds ? Math.max(15, seconds) * 1000 : 0);
  await col.updateOne(
    { _id: id },
    { $setOnInsert: { _id: id } },
    { upsert: true },
  );
  const used = (period: string, field: string) => ({
    $cond: [
      { $eq: [period, period === "$day" ? day : month] },
      { $ifNull: [field, 0] },
      0,
    ],
  });
  const time = { $add: [used("$day", "$seconds"), seconds] },
    cost = { $add: [used("$month", "$micro"), charge] };
  const result = await col.updateOne(
    {
      _id: id,
      $expr: {
        $and: [
          {
            $lte: [
              time,
              {
                $multiply: [
                  60,
                  { $ifNull: ["$policy.minutes", defaults.minutes] },
                ],
              },
            ],
          },
          {
            $lte: [
              cost,
              {
                $multiply: [
                  10000,
                  { $ifNull: ["$policy.cents", defaults.cents] },
                ],
              },
            ],
          },
          premium ? { $ifNull: ["$policy.premium", defaults.premium] } : true,
        ],
      },
    },
    [
      {
        $set: {
          day,
          month,
          seconds: time,
          micro: cost,
          characters: { $add: [used("$month", "$characters"), characters] },
        },
      },
    ],
  );
  return result.matchedCount === 1;
}
export async function studioMeter(event: APIGatewayProxyEventV2) {
  await requireRole(event, "emon");
  const body = z
    .object({
      id: z.string().regex(/^[a-f0-9]{24}$/),
      policy: limits.optional(),
    })
    .strict()
    .safeParse(parseJsonBody(event));
  if (!body.success) return json(400, { error: "Invalid settings" }, event);
  const { id, policy } = body.data;
  if (
    !(await (
      await users()
    ).findOne({ _id: new ObjectId(id) }, { projection: { _id: 1 } }))
  )
    return json(404, { error: "Unknown user" }, event);
  const col = await meter();
  if (policy)
    await col.updateOne({ _id: id }, { $set: { policy } }, { upsert: true });
  return json(200, snapshot(await col.findOne({ _id: id })), event);
}
