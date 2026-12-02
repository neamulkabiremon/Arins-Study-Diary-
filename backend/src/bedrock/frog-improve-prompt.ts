import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { resolveFrogModelId } from "./frog-models.js";

export type ImprovePromptResult = {
  improved: string;
  tip: string;
};

function region() {
  return process.env.AWS_REGION || "us-east-1";
}

/**
 * Rewrite a messy/short prompt into a stronger one + one teaching tip.
 * Uses Haiku (Light) for speed and cost.
 */
export async function improveFrogPrompt(opts: {
  text: string;
  fullDraft?: string;
  mode?: string;
}): Promise<ImprovePromptResult> {
  const text = opts.text.trim().slice(0, 4000);
  if (!text) throw new Error("Nothing selected to improve");

  const modelId = resolveFrogModelId("light");
  const client = new BedrockRuntimeClient({ region: region() });
  const mode = opts.mode || "general";
  const full = (opts.fullDraft || text).trim().slice(0, 6000);

  const system = `You help users learn prompt engineering for Frog AI (Claude on Bedrock).
Rewrite the SELECTED text into a clearer, higher-signal prompt that will get a better answer or image.
Return ONLY valid JSON (no markdown):
{"improved":"...","tip":"..."}

Rules:
- Keep the user's real intent, facts, names, and language (English, Bangla, or mixed).
- Do NOT answer the prompt — only rewrite it.
- Add useful specificity: goal, constraints, format, audience, success criteria.
- For image prompts: subject, setting, mood, style, composition, lighting — keep it natural, not keyword spam.
- For study/code: desired depth, examples, step-by-step, checks.
- "improved" must be ready to send as-is (no quotes wrapping the whole thing).
- "tip" is ONE short teaching sentence (max 140 chars) explaining what made the rewrite stronger.
- If the selection is already excellent, polish lightly and tip can say what they already did well.`;

  const user = `Chat mode: ${mode}
Full draft (context):
"""
${full}
"""

Selected text to improve:
"""
${text}
"""`;

  const response = await client.send(
    new InvokeModelCommand({
      modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 900,
        temperature: 0.4,
        system,
        messages: [{ role: "user", content: user }],
      }),
    }),
  );

  const raw = new TextDecoder().decode(response.body);
  const parsed = JSON.parse(raw) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const textOut = parsed.content?.find((c) => c.type === "text")?.text?.trim();
  if (!textOut) throw new Error("Improve prompt returned empty");

  const jsonMatch = textOut.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("Improve prompt returned invalid JSON");
  const data = JSON.parse(jsonMatch[0]) as {
    improved?: string;
    tip?: string;
  };
  const improved = (data.improved || "").trim();
  if (!improved) throw new Error("Improve prompt missing rewrite");
  const tip = (data.tip || "Be specific about goal, format, and constraints.")
    .trim()
    .slice(0, 160);

  return { improved: improved.slice(0, 6000), tip };
}
