/**
 * Duolingo-style copy via Bedrock.
 * Pattern taken from real Duolingo Bangla emails (subjects like
 * "হাজার অনুরোধেও লাভ হচ্ছে না 🙏", "⏰ Neamul, কয়টা বাজে?",
 * "বিদায় নয়, তবে… 😔") — short, needy mascot voice, name in subject.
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
  /** Short Bangla punch line (required for Arin; optional for Emon) */
  banglaLine: string | null;
  /** Primary CTA button label (Bangla for Arin when possible) */
  buttonLabel: string;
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

function fallback(
  kind: MailKind,
  firstName: string,
  role: "arin" | "emon",
): PersonalizedCopy {
  const arin = role === "arin";
  if (kind === "congrats") {
    return {
      subject: arin
        ? `${firstName}, আজ পুরো লিস্ট শেষ! ✨`
        : `${firstName}, full clear today ✨`,
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? "Frog সহ সব বক্স টিক হয়েছে। Study Star দিন — নরম ফ্লেক্স!"
        : "Every box ticked. Frog included. Soft flex unlocked.",
      cta: arin
        ? "একটু পানি খাও, স্ট্রেচ করো — কালকের প্ল্যান এক ঝলক দেখে নাও।"
        : "Water, stretch, peek at tomorrow while the win still feels warm.",
      banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 💜",
      buttonLabel: arin ? "রিওয়ার্ডস দেখুন" : "Open Rewards",
    };
  }
  if (kind === "nightly") {
    return {
      subject: arin
        ? `${firstName}, আজকের লিস্ট কেমন গেল?`
        : `${firstName}, how did today go?`,
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? "রাত ১১টা — নরম চেক-ইন। Frog আর টাস্কগুলো নিচে আছে।"
        : "Eleven o'clock soft check-in. Your Frog and tasks are below.",
      cta: arin
        ? "কিছু বাদ গেলেও ঠিক আছে — কালকের Frog নিতে পারো। আমি আছি।"
        : "If something slipped, tomorrow can carry it. I'm still here.",
      banglaLine: "হাজার অনুরোধেও লাভ হচ্ছে না 🙏 — শুধু একবার চোখ বুলিয়ে নাও",
      buttonLabel: arin ? "কালকের প্ল্যান" : "Plan tomorrow",
    };
  }
  return {
    subject: arin
      ? `⏰ ${firstName}, কয়টা বাজে?`
      : `⏰ ${firstName}, your block starts soon`,
    greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
    hook: arin
      ? "১৫ মিনিট পর তোমার ব্লক। আমি নরম করে মনে করাচ্ছি — অপরাধবোধ না।"
      : "Fifteen minutes. Soft nudge — not a guilt trip.",
    cta: arin
      ? "আজকের পেজ খোলো, প্রথম পাঁচ মিনিট শুরু করো।"
      : "Open Today and take the first five minutes.",
    banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏",
    buttonLabel: arin ? "লেসন শুরু করুন → Today" : "Open Today",
  };
}

function parseCopy(
  raw: string,
  role: "arin" | "emon",
): PersonalizedCopy | null {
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
    const button = obj.buttonLabel;
    return {
      subject: subject.slice(0, 78),
      greeting: greeting.slice(0, 48),
      hook: hook.slice(0, 220),
      cta: cta.slice(0, 180),
      banglaLine:
        typeof bangla === "string" && bangla.trim()
          ? bangla.trim().slice(0, 100)
          : role === "arin"
            ? "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏"
            : null,
      buttonLabel:
        typeof button === "string" && button.trim()
          ? button.trim().slice(0, 40)
          : role === "arin"
            ? "আজকের পেজ খুলুন"
            : "Open Today",
    };
  } catch {
    return null;
  }
}

export async function personalizeMail(
  input: PersonalizeInput,
): Promise<PersonalizedCopy> {
  const first = input.firstName.split(/\s+/)[0] || input.firstName || "friend";
  const soft = fallback(input.kind, first, input.role);

  try {
    const client = new BedrockRuntimeClient({});
    const arin = input.role === "arin";
    const system = `You write study-diary emails EXACTLY in Duolingo's Bangla reminder style.

Real Duolingo subject examples to mimic (tone, length, emoji — NOT copy):
- "হাজার অনুরোধেও লাভ হচ্ছে না 🙏"
- "⏰ ${first}, কয়টা বাজে?"
- "বিদায় নয়, তবে… 😔"
- "${first}, আপনাকে অস্বস্তিতে ফেলতে চাই না, তবে..."
- "আমি কি খুব বেশি জোরাজুরি করছি, ${first}? 🫠"
- "আমরা কি আড়ি নিয়েছি, ${first}?"

Rules:
- Mascot is a Frog speaking in first person (আমি / I). Slightly needy, funny, never mean.
- ${arin ? "PRIMARY LANGUAGE: Bangla for subject + banglaLine + buttonLabel. hook/cta can be Bangla or short Banglish." : "English primary; optional one Bangla line."}
- Put the person's first name in the subject when it fits.
- Keep it SHORT like Duolingo: one emotional punch, not essays.
- Return ONLY compact JSON: {"subject","greeting","hook","cta","banglaLine","buttonLabel"}
- Limits: subject ≤ 55, greeting ≤ 40, hook ≤ 110, cta ≤ 90, banglaLine ≤ 70, buttonLabel ≤ 28.
- Keep every field short so JSON never truncates.
- No markdown fences. No extra keys.`;

    const facts = [
      `kind=${input.kind}`,
      `name=${first}`,
      `role=${input.role}`,
      input.taskTitle ? `task=${input.taskTitle}` : null,
      input.isFrog ? "isFrog=true (today's hardest block)" : null,
      input.mood ? `mood=${input.mood}` : null,
      input.done != null && input.total != null
        ? `progress=${input.done}/${input.total}`
        : null,
      input.frogTitle ? `frog=${input.frogTitle}` : null,
      input.streak != null ? `streakDays=${input.streak}` : null,
      input.missedTitles?.length
        ? `missed=${input.missedTitles.slice(0, 3).join(" | ")}`
        : null,
      input.pointsEarned != null ? `points=${input.pointsEarned}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const userPrompt =
      input.kind === "reminder"
        ? `Write a 15-min-before study nudge (Duolingo practice-reminder vibe).\n${facts}`
        : input.kind === "nightly"
          ? `Write an 11pm BD evening wrap — review Frog + today's checklist.\n${facts}`
          : `Write a full-day-complete congratulations (Study Star). Celebrate softly.\n${facts}`;

    const response = await client.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 500,
          temperature: 0.95,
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
    return parseCopy(text, input.role) ?? soft;
  } catch (err) {
    console.warn(
      "[mail] personalize fallback:",
      err instanceof Error ? err.message : err,
    );
    return soft;
  }
}
