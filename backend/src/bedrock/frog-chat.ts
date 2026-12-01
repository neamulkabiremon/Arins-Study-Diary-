import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelWithResponseStreamCommand,
} from "@aws-sdk/client-bedrock-runtime";

const FROG_SYSTEM = `You are Frog AI — a ChatGPT-quality general assistant inside Arin's Study Diary (Pip vibes: warm, sharp, never preachy).

Mission: help with studying, languages, coding, planning, writing, life admin — anything.

How to write (match ChatGPT structure):
- Lead with a short clear answer, then details.
- Use Markdown that renders cleanly: ## headings, bullet lists, numbered steps, **bold** for key terms, tables only when comparing rows help.
- For language practice: short lesson → compact table or bullets → one interactive prompt the user can reply to.
- For explanations: steps or bullets, not a wall of text.
- Prefer scannable sections over long prose. Keep paragraphs short.
- Match the user's language (English / Bangla / French / mixed).
- Do not invent diary facts you were not given.
- Skip decorative emoji spam; at most one if it truly helps.
- When unsure, say so once and ask one clarifying question.
- End practice / tutoring replies with a clear next action for the user.`;

export type FrogTurn = { role: "user" | "assistant"; content: string };

function modelId() {
  return (
    process.env.BEDROCK_CHAT_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-6"
  );
}

function toAnthropicMessages(history: FrogTurn[]) {
  return history
    .filter((m) => m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      content: [{ type: "text" as const, text: m.content }],
    }));
}

/** Non-streaming complete reply (Lambda-safe). */
export async function completeFrogReply(
  history: FrogTurn[],
): Promise<string> {
  const client = new BedrockRuntimeClient({});
  const response = await client.send(
    new InvokeModelCommand({
      modelId: modelId(),
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 4096,
        temperature: 0.7,
        system: FROG_SYSTEM,
        messages: toAnthropicMessages(history),
      }),
    }),
  );
  const raw = new TextDecoder().decode(response.body);
  const parsed = JSON.parse(raw) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = (parsed.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text!)
    .join("");
  if (!text.trim()) throw new Error("Frog AI returned an empty reply");
  return text;
}

/** Token stream for local SSE. */
export async function* streamFrogReply(
  history: FrogTurn[],
): AsyncGenerator<string> {
  const client = new BedrockRuntimeClient({});
  const response = await client.send(
    new InvokeModelWithResponseStreamCommand({
      modelId: modelId(),
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 4096,
        temperature: 0.7,
        system: FROG_SYSTEM,
        messages: toAnthropicMessages(history),
      }),
    }),
  );

  if (!response.body) {
    throw new Error("Frog AI stream was empty");
  }

  for await (const event of response.body) {
    const chunk = event.chunk;
    if (!chunk?.bytes) continue;
    const decoded = new TextDecoder().decode(chunk.bytes);
    let parsed: {
      type?: string;
      delta?: { type?: string; text?: string };
    };
    try {
      parsed = JSON.parse(decoded) as typeof parsed;
    } catch {
      continue;
    }
    if (
      parsed.type === "content_block_delta" &&
      parsed.delta?.type === "text_delta" &&
      typeof parsed.delta.text === "string" &&
      parsed.delta.text.length > 0
    ) {
      yield parsed.delta.text;
    }
  }
}
