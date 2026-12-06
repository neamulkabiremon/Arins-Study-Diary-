import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { resolveFrogModelId } from "./frog-models.js";

export type HumanizeTone =
  | "natural"
  | "casual"
  | "professional"
  | "warm"
  | "concise";

export type HumanizeResult = {
  humanized: string;
  notes: string;
};

function region() {
  return process.env.AWS_REGION || "us-east-1";
}

const TONE_HINT: Record<HumanizeTone, string> = {
  natural:
    "Sound like a thoughtful person writing normally — varied rhythm, not polished-corporate.",
  casual: "Friendly and conversational, like texting a smart friend.",
  professional: "Clear and credible for work, still human — not stiff or buzzwordy.",
  warm: "Kind and encouraging, soft edges, still clear.",
  concise: "Shorter and punchier while keeping the meaning; cut fluff.",
};

/**
 * Rewrite AI-ish / stiff text into natural human prose.
 * Uses Light (Haiku) for speed/cost.
 */
export async function humanizeText(opts: {
  text: string;
  tone?: HumanizeTone;
}): Promise<HumanizeResult> {
  const text = opts.text.trim().slice(0, 12_000);
  if (!text) throw new Error("Paste some text to humanize");
  if (text.length < 8) throw new Error("Text is too short");

  const tone = opts.tone ?? "natural";
  const modelId = resolveFrogModelId("light");
  const client = new BedrockRuntimeClient({ region: region() });

  const system = `You are a writing editor that humanizes text.
Rewrite the user's text so it sounds natural, varied, and conversational — like a real person wrote it — while keeping the original meaning, facts, names, numbers, and language (English / Bangla / mixed).

Tone guide: ${TONE_HINT[tone]}

Do:
- Vary sentence length; avoid repetitive openers and list-y AI cadence.
- Soften robotic phrases ("Furthermore", "In conclusion", "It is important to note").
- Keep meaning intact; do not invent new claims.
- Preserve intentional formatting lightly (paragraph breaks OK).

Don't:
- Add hashtags, emoji spam, or marketing fluff.
- Change language unless the input mixes (then match the mix).
- Wrap the whole rewrite in quotes.

Return ONLY valid JSON (no markdown fences):
{"humanized":"...","notes":"..."}
"notes" = one short sentence on what you changed (max 120 chars).`;

  const response = await client.send(
    new InvokeModelCommand({
      modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 4000,
        temperature: 0.65,
        system,
        messages: [
          {
            role: "user",
            content: `Tone: ${tone}\n\nText to humanize:\n"""\n${text}\n"""`,
          },
        ],
      }),
    }),
  );

  const raw = new TextDecoder().decode(response.body);
  const parsed = JSON.parse(raw) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const textOut = parsed.content?.find((c) => c.type === "text")?.text?.trim();
  if (!textOut) throw new Error("Humanizer returned empty");

  const jsonMatch = textOut.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Humanizer returned invalid JSON");
  const data = JSON.parse(jsonMatch[0]) as {
    humanized?: string;
    notes?: string;
  };
  const humanized = (data.humanized || "").trim();
  if (!humanized) throw new Error("Humanizer returned no rewrite");
  return {
    humanized,
    notes: (data.notes || "Rewrote for a more natural voice.").trim().slice(0, 160),
  };
}
