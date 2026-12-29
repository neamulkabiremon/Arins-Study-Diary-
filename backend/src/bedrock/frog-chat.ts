import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelWithResponseStreamCommand,
} from "@aws-sdk/client-bedrock-runtime";

export type FrogMode = "general" | "study" | "french" | "code";

export type FrogAttachment = {
  kind: "image" | "text";
  name: string;
  mimeType?: string;
  /** base64 for image, raw text for text files */
  data: string;
};

export type FrogTurn = {
  role: "user" | "assistant";
  content: string;
  attachments?: FrogAttachment[];
};

/**
 * Drop huge data-URL images from model context so follow-up chats
 * don't blow Claude's token limit (a single PNG base64 ≈ 1M+ tokens).
 */
export function sanitizeContentForModel(content: string): string {
  return content
    .replace(
      /!\[[^\]]*]\(\s*data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+\)/gi,
      "![Generated image](omitted from model context)",
    )
    .replace(
      /data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=\s]{500,}/gi,
      "[image data omitted]",
    );
}

const BASE_SYSTEM = `You are Frog AI — a ChatGPT-quality daily assistant inside Arin's Study Diary (Pip: warm, sharp, never preachy).

How to write:
- Lead with a short clear answer, then details.
- Use clean Markdown: ## headings, bullets, numbered steps, **bold**, tables when comparing helps.
- Prefer scannable sections. Match the user's language (English / Bangla / French / mixed).
- Skip emoji spam (at most one if useful).
- When unsure, say so once and ask one clarifying question.
- You CAN generate images via the app action below — never claim you are text-only or that you cannot create images.
- PDF / download / print: the chat UI has **Download PDF**, **Copy**, and **Share** under every reply. When the user asks for a PDF, printable file, or export of THIS lesson/reply, do NOT say you cannot make PDFs. Write (or keep) the full Markdown lesson, then tell them to tap **Download PDF** under this message — that exports a professional multi-page PDF with tables intact. Offer a shorter cheat-sheet version only if they ask.

Hidden actions (important):
When needed, end your reply with EXACTLY this hidden block (no backticks around it):

<!--FROG_ACTIONS
{"actions":[...]}
FROG_ACTIONS-->

Supported action types:

1) add_tomorrow_task — when the user asks to add/schedule something on tomorrow's plan / Frog:
{"type":"add_tomorrow_task","title":"6:30–8:00 Math revision","tags":["HSC","Engineering"],"isFrog":false,"firstFiveMinutes":"Open notebook to yesterday's page"}
- A task is a proposal only. Say it needs review in Plan. Never say it was saved.
- Include explicit AM/PM for both ends of a supplied time range.
- tags: only from HSC, Medical, Engineering, Work, Gym, Language, Reading, Personal.
- isFrog: true only if they want it as Today's/Tomorrow's Frog (hardest task).

2) generate_image — when the user asks to generate, draw, create, illustrate, or make an image/picture/photo:
{"type":"generate_image","prompt":"A warm watercolor of two frogs in love under lily pads, soft evening light","aspectRatio":"1:1"}
- Write a rich visual prompt (subject, style, lighting, mood). Do NOT refuse.
- In visible Markdown, give a one-line caption; the app attaches the real image.
- aspectRatio optional: 1:1, 16:9, 9:16, 4:5, 5:4, 3:2, 2:3.
- At most one generate_image per reply.

Rules for actions:
- You may emit multiple actions in the array (e.g. task + image).
- Never invent actions the user did not request.
- There is NO pdf action JSON — PDF is a UI button, not a FROG_ACTIONS type.
- Strip nothing else — the app removes the FROG_ACTIONS block before display.`;

function modeExtra(mode: FrogMode): string {
  switch (mode) {
    case "study":
      return `\nMode: STUDY — exam-focused explanations, spaced practice, first-five-minute starts.`;
    case "french":
      return `\nMode: FRENCH — short lessons, compact tables, then one interactive prompt for the user to reply in French.`;
    case "code":
      return `\nMode: CODE — correct, runnable examples; fenced code blocks with language tags; brief explanations.`;
    default:
      return `\nMode: GENERAL — ChatGPT-style helpful assistant.`;
  }
}

export function buildFrogSystem(opts: {
  mode?: FrogMode;
  diaryContext?: string | null;
  projectName?: string | null;
  projectInstructions?: string | null;
  memoryContext?: string | null;
}): string {
  let sys = BASE_SYSTEM + modeExtra(opts.mode ?? "general");
  if (opts.projectName?.trim() || opts.projectInstructions?.trim()) {
    sys += `\n\nProject context: "${(opts.projectName || "Untitled").trim()}"`;
    if (opts.projectInstructions?.trim()) {
      sys += `\nFollow these project instructions carefully:\n${opts.projectInstructions.trim().slice(0, 8000)}`;
    }
  }
  if (opts.memoryContext?.trim()) {
    sys += `\n\n${opts.memoryContext.trim().slice(0, 4000)}`;
  }
  if (opts.diaryContext?.trim()) {
    sys += `\n\nOptional diary snapshot (use only if relevant; do not invent beyond this):\n${opts.diaryContext.trim().slice(0, 6000)}`;
  }
  return sys;
}

function defaultModelId() {
  return (
    process.env.BEDROCK_CHAT_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-6"
  );
}

function mediaType(
  mime?: string,
): "image/jpeg" | "image/png" | "image/webp" | "image/gif" {
  const m = (mime || "").toLowerCase();
  if (m === "image/png") return "image/png";
  if (m === "image/webp") return "image/webp";
  if (m === "image/gif") return "image/gif";
  return "image/jpeg";
}

type AnthropicContent =
  | { type: "text"; text: string }
  | {
      type: "image";
      source: {
        type: "base64";
        media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
        data: string;
      };
    };

function turnToContent(turn: FrogTurn): AnthropicContent[] {
  const parts: AnthropicContent[] = [];
  const atts = turn.attachments ?? [];
  for (const a of atts) {
    if (a.kind === "image" && a.data) {
      parts.push({
        type: "image",
        source: {
          type: "base64",
          media_type: mediaType(a.mimeType),
          data: a.data.replace(/^data:image\/\w+;base64,/, ""),
        },
      });
    } else if (a.kind === "text" && a.data) {
      parts.push({
        type: "text",
        text: `Attached file "${a.name}":\n${a.data.slice(0, 80_000)}`,
      });
    }
  }
  const text = sanitizeContentForModel(turn.content).trim();
  if (text) parts.push({ type: "text", text });
  if (parts.length === 0) parts.push({ type: "text", text: "(empty)" });
  return parts;
}

function toAnthropicMessages(history: FrogTurn[]) {
  // Keep recent turns only — long threads + images still need headroom.
  const trimmed =
    history.length > 40 ? history.slice(history.length - 40) : history;
  return trimmed.map((m) => ({
    role: m.role,
    content: turnToContent({
      ...m,
      content: sanitizeContentForModel(m.content),
    }),
  }));
}

export function stripFrogActions(raw: string): {
  text: string;
  actionsJson: string | null;
} {
  const re = /<!--FROG_ACTIONS\s*([\s\S]*?)\s*FROG_ACTIONS-->/i;
  const match = re.exec(raw);
  if (!match) return { text: raw.trim(), actionsJson: null };
  const actionsJson = match[1]?.trim() ?? null;
  const text = raw.replace(re, "").trim();
  return { text, actionsJson };
}

export async function completeFrogReply(
  history: FrogTurn[],
  opts: {
    mode?: FrogMode;
    diaryContext?: string | null;
    projectName?: string | null;
    projectInstructions?: string | null;
    memoryContext?: string | null;
    modelId?: string | null;
    maxTokens?: number;
    temperature?: number;
  } = {},
): Promise<string> {
  const client = new BedrockRuntimeClient({});
  const response = await client.send(
    new InvokeModelCommand({
      modelId: opts.modelId || defaultModelId(),
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: opts.maxTokens ?? 4096,
        temperature: opts.temperature ?? 0.7,
        system: buildFrogSystem(opts),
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

export async function* streamFrogReply(
  history: FrogTurn[],
  opts: {
    mode?: FrogMode;
    diaryContext?: string | null;
    projectName?: string | null;
    projectInstructions?: string | null;
    memoryContext?: string | null;
    modelId?: string | null;
    maxTokens?: number;
    temperature?: number;
  } = {},
): AsyncGenerator<string> {
  const client = new BedrockRuntimeClient({});
  const response = await client.send(
    new InvokeModelWithResponseStreamCommand({
      modelId: opts.modelId || defaultModelId(),
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: opts.maxTokens ?? 4096,
        temperature: opts.temperature ?? 0.7,
        system: buildFrogSystem(opts),
        messages: toAnthropicMessages(history),
      }),
    }),
  );

  if (!response.body) throw new Error("Frog AI stream was empty");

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
