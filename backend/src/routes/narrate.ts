import { reserve } from "./studio-meter.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { requireUser } from "../auth.js";
import { getDb } from "../mongo.js";
import { json, parseJsonBody } from "../http.js";
import { z } from "zod";

const client = new PollyClient({ maxAttempts: 1 });
const expressive = new PollyClient({
  region: "ap-southeast-1",
  maxAttempts: 1,
});
export const prompt = z
  .object({
    track: z.enum(["interview", "french"]),
    language: z.enum(["en", "fr"]),
    premium: z.boolean().optional(),
    alternate: z.boolean(),
    text: z.string().trim().min(1).max(600),
  })
  .strict();
export async function speak(p: z.infer<typeof prompt>) {
  const result = await (p.premium ? expressive : client).send(
    new SynthesizeSpeechCommand({
      Engine: p.premium ? "generative" : "neural",
      TextType: "text",
      Text: p.text,
      OutputFormat: "mp3",
      VoiceId:
        p.language === "fr"
          ? p.alternate
            ? "Remi"
            : "Lea"
          : p.alternate
            ? p.premium
              ? "Matthew"
              : "Gregory"
            : "Danielle",
    }),
    { abortSignal: AbortSignal.timeout(8000) },
  );
  const bytes = await result.AudioStream?.transformToByteArray();
  if (!bytes?.length) throw Error("No speech");
  return Buffer.from(bytes).toString("base64");
}
export async function narrate(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const parsed = prompt.safeParse(parseJsonBody(event));
  if (!parsed.success)
    return json(400, { error: "Invalid speech request" }, event);
  if (!user.features[parsed.data.track])
    return json(403, { error: "Track disabled" }, event);
  if (
    parsed.data.premium &&
    (parsed.data.track !== "interview" || parsed.data.language !== "en")
  )
    return json(400, { error: "Unsupported voice" }, event);
  const ownerId = user.id,
    hour = Math.floor(Date.now() / 3600000);
  const counter = await (
    await getDb()
  )
    .collection<{
      _id: string;
      ownerId: string;
      hour: number;
      track: string;
      used: number;
    }>("practice_tracks")
    .findOneAndUpdate(
      { _id: ownerId + ":narration", ownerId },
      [
        {
          $set: {
            ownerId,
            track: "narration",
            hour,
            used: {
              $add: [
                { $cond: [{ $eq: ["$hour", hour] }, "$used", 0] },
                parsed.data.text.length,
              ],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    );
  if (!counter || counter.used > 12000)
    return json(429, { error: "Voice allowance reached" }, event);
  if (
    parsed.data.track === "interview" &&
    !(await reserve(ownerId, 0, parsed.data.text.length, parsed.data.premium))
  )
    return json(429, { error: "Interview voice limit reached" }, event);
  try {
    const response = json(200, { audio: await speak(parsed.data) }, event);
    if (typeof response === "object")
      response.headers = {
        ...response.headers,
        "Cache-Control": "private, no-store",
      };
    return response;
  } catch {
    return json(503, { error: "Speech unavailable" }, event);
  }
}
