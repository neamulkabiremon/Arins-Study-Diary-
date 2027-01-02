import { reserve } from "./studio-meter.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import {
  StartStreamTranscriptionCommand,
  TranscribeStreamingClient,
  type Item,
} from "@aws-sdk/client-transcribe-streaming";
import { requireUser } from "../auth.js";
import { parseJsonBody, json } from "../http.js";
import { getDb } from "../mongo.js";
const client = new TranscribeStreamingClient({ maxAttempts: 1 });

export async function transcribe(pcm: Buffer, french: boolean) {
  async function* stream() {
    for (let offset = 0; offset < pcm.length; offset += 3200)
      yield { AudioEvent: { AudioChunk: pcm.subarray(offset, offset + 3200) } };
  }
  const out = await client.send(
    new StartStreamTranscriptionCommand({
      AudioStream: stream(),
      MediaEncoding: "pcm",
      MediaSampleRateHertz: 16000,
      LanguageCode: french ? "fr-FR" : "en-US",
      VocabularyName: french ? undefined : "frogoday-interview-en-v1",
    }),
    { abortSignal: AbortSignal.timeout(26000) },
  );
  const words: Item[] = [],
    segments: string[] = [];
  for await (const ev of out.TranscriptResultStream!) {
    for (const result of ev.TranscriptEvent?.Transcript?.Results ?? []) {
      const best = result.Alternatives?.[0];
      if (result.IsPartial || !best?.Transcript) continue;
      segments.push(best.Transcript);
      words.push(
        ...(best.Items ?? []).filter((w) => w.Type === "pronunciation"),
      );
    }
  }
  const seconds = pcm.length / 32000;
  const gaps = words
    .slice(1)
    .map((w, i) => (w.StartTime ?? 0) - (words[i].EndTime ?? 0));
  return {
    text: segments.join(" "),
    seconds: Math.round(seconds),
    wpm: Math.round((words.length * 60) / seconds),
    pauses: gaps.filter((t) => t >= 1.5).length,
    uncertain: [
      ...new Set(
        words.filter((w) => (w.Confidence ?? 1) < 0.8).map((w) => w.Content),
      ),
    ].slice(0, 15),
  };
}
export async function voice(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const body = parseJsonBody<{
    pcm?: string;
    french?: boolean;
    course?: boolean;
  }>(event);
  if (
    body?.course
      ? !(body.french === true && user.features.french)
      : !user.features.interview
  )
    return json(403, { error: "Voice practice disabled" }, event);
  if (typeof body?.pcm !== "string" || body.pcm.length > 3900000)
    return json(400, { error: "Invalid recording" }, event);
  const pcm = Buffer.from(body.pcm, "base64");
  if (pcm.length < 16000 || pcm.length > 2880000 || pcm.length % 2)
    return json(400, { error: "Record between 1 and 90 seconds" }, event);
  const col = (await getDb()).collection<{
    _id: string;
    ownerId: string;
    track: string;
    hour: number;
    count: number;
  }>("practice_tracks");
  const hour = Math.floor(Date.now() / 3600000),
    ownerId = user.id;
  const usage = await col.findOneAndUpdate(
    { _id: ownerId + ":voice" },
    [
      {
        $set: {
          ownerId,
          track: "voice",
          hour,
          count: {
            $cond: [{ $eq: ["$hour", hour] }, { $add: ["$count", 1] }, 1],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );
  if (!usage || usage.count > 60)
    return json(
      429,
      { error: "Hourly voice limit reached. Try again next hour." },
      event,
    );
  if (
    !body.course &&
    !(await reserve(ownerId, Math.ceil(pcm.length / 32000), 0))
  )
    return json(
      429,
      { error: "Voice allowance reached. Continue by typing." },
      event,
    );
  try {
    const data = await transcribe(pcm, body.french === true);
    if (!data.text)
      return json(
        422,
        { error: "No speech detected. Try recording again." },
        event,
      );
    const response = json(200, data, event);
    if (typeof response === "object")
      response.headers = {
        ...response.headers,
        "Cache-Control": "private, no-store",
      };
    return response;
  } catch (e) {
    console.warn(
      "Interview transcription failed",
      e instanceof Error ? e.name : "unknown",
    );
    return json(
      503,
      {
        error:
          "Transcription unavailable. Retry or enter your answer manually.",
      },
      event,
    );
  }
}
