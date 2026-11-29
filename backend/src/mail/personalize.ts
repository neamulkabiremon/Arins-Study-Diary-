/**
 * Duolingo-style copy via Bedrock — short, warm, slightly needy mascot energy.
 * Falls back to null so callers can use template pools.
 */
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

export type MailKind = "reminder" | "nightly" | "congrats";

export type PersonalizedCopy = {
  subject: string;
  greeting: string;
  hook: string;
  cta: string;
  /** Optional short Bangla line (Duolingo vibe) */
  banglaLine: string | null;
};

type PersonalizeInput = {
  kind: MailKind;
  firstName: string;
  role: "arin" | "emon";
  taskTitle?: string | null;
  isFrog?: boolean;
  mood?: string | null;
  done?: number;
  total?: number;
  frogTitle?: string | null;
  streak?: number;
  missedTitles?: string[];
  pointsEarned?: number;
};

function modelId(): string {
  return (
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-sonnet-4-5-20250929-v1:0"
  );
}

function fallback(kind: MailKind, firstName: string): PersonalizedCopy {
  if (kind === "congrats") {
    return {
      subject: `${firstName}, you cleared the whole list ✨`,
      greeting: `Hey ${firstName},`,
      hook: "Every box ticked. Frog included. That's a Study Star day — soft flex unlocked.",
      cta: "Drink water, stretch once, and peek at tomorrow while the win still feels warm.",
      banglaLine: firstName.toLowerCase().includes("arin")
        ? "আজ পুরো প্ল্যান শেষ — অসাধারণ।"
        : null,
    };
  }
  if (kind === "nightly") {
    return {
      subject: `Tonight's wrap · how did today go, ${firstName}?`,
      greeting: `Hey ${firstName},`,
      hook: "Eleven o'clock soft check-in. Here's your Frog and task list before the day fully closes.",
      cta: "If something slipped, that's okay — tomorrow's Frog can carry it. I'm still in your corner.",
      banglaLine: "আজকের লিস্ট একবার চোখ বুলিয়ে নাও 💜",
    };
  }
  return {
    subject: `psst… your block starts soon`,
    greeting: `Hey ${firstName},`,
    hook: "Fifteen minutes. Tiny nudge. Not a guilt trip — just me keeping your streak heart safe.",
    cta: "Open Today, take the first five minutes, and momentum will do the rest.",
    banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏",
  };
}

function parseCopy(raw: string): PersonalizedCopy | null {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const jsonText =
      start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
    const obj = JSON.parse(jsonText) as Record<string, unknown>;
    const subject = String(obj.subject || "").trim();
    const greeting = String(obj.greeting || "").trim();
    const hook = String(obj.hook || "").trim();
    const cta = String(obj.cta || "").trim();
    if (!subject || !greeting || !hook || !cta) return null;
    const bangla = obj.banglaLine;
    return {
      subject: subject.slice(0, 90),
      greeting: greeting.slice(0, 60),
      hook: hook.slice(0, 280),
      cta: cta.slice(0, 220),
      banglaLine:
        typeof bangla === "string" && bangla.trim()
          ? bangla.trim().slice(0, 120)
          : null,
    };
  } catch {
    return null;
  }
}

export async function personalizeMail(
  input: PersonalizeInput,
): Promise<PersonalizedCopy> {
  const first = input.firstName.split(/\s+/)[0] || input.firstName || "friend";
  const soft = fallback(input.kind, first);

  try {
    const client = new BedrockRuntimeClient({});
    const system = `You write short study-diary emails in the spirit of Duolingo reminders:
- Warm, playful, slightly needy mascot energy (our mascot is a Frog, not an owl).
- Personal — use the person's first name. Never corporate. Never shame.
- English primary. Optionally ONE short Bangla line (especially for Arin) like Duolingo's Bangla emails.
- Return ONLY compact JSON: {"subject","greeting","hook","cta","banglaLine"}
- subject ≤ 70 chars. hook 1–2 sentences. cta 1 sentence. banglaLine null or one short line.
- No markdown fences. No extra keys.`;

    const facts = [
      `kind=${input.kind}`,
      `name=${first}`,
      `role=${input.role}`,
      input.taskTitle ? `task=${input.taskTitle}` : null,
      input.isFrog ? "isFrog=true" : null,
      input.mood ? `mood=${input.mood}` : null,
      input.done != null && input.total != null
        ? `progress=${input.done}/${input.total}`
        : null,
      input.frogTitle ? `frog=${input.frogTitle}` : null,
      input.streak != null ? `streak=${input.streak}` : null,
      input.missedTitles?.length
        ? `missed=${input.missedTitles.slice(0, 4).join(" | ")}`
        : null,
      input.pointsEarned != null ? `points=${input.pointsEarned}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const userPrompt =
      input.kind === "reminder"
        ? `Write a 15-minute-before study reminder.\n${facts}`
        : input.kind === "nightly"
          ? `Write an 11pm Bangladesh evening wrap email reviewing today's Frog + task list.\n${facts}`
          : `Write a full-plan-complete congratulations email (Study Star day).\n${facts}`;

    const response = await client.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 320,
          temperature: 0.85,
          system,
          messages: [{ role: "user", content: userPrompt }],
        }),
      }),
    );
    const raw = new TextDecoder().decode(response.body);
    const outer = JSON.parse(raw) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = outer.content?.find((c) => c.type === "text")?.text;
    if (!text) return soft;
    return parseCopy(text) ?? soft;
  } catch (err) {
    console.warn(
      "[mail] personalize fallback:",
      err instanceof Error ? err.message : err,
    );
    return soft;
  }
}
