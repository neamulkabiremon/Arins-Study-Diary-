import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { humanizeText, type HumanizeTone } from "../bedrock/humanize.js";
import { json, parseJsonBody } from "../http.js";

const bodySchema = z.object({
  text: z.string().min(1).max(12_000),
  tone: z
    .enum(["natural", "casual", "professional", "warm", "concise"])
    .optional()
    .default("natural"),
});

export async function handleHumanize(event: APIGatewayProxyEventV2) {
  await requireUser(event);
  const body = bodySchema.parse(parseJsonBody(event));
  try {
    const result = await humanizeText({
      text: body.text,
      tone: body.tone as HumanizeTone,
    });
    return json(200, { ok: true, ...result }, event);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Humanize failed";
    const status =
      /too short|Paste some/i.test(message) ? 400 : 502;
    return json(status, { error: message }, event);
  }
}
