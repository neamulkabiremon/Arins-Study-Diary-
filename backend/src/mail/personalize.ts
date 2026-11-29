/**
 * Duolingo-style copy via Bedrock — strategy taken from real Duo Bangla emails:
 * needy / time-check / soft-ask / question / self-aware / playful-watch / come-back.
 * Goal: help the person start & finish today's tasks and feel good (not shamed).
 */
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

export type MailKind = "reminder" | "nightly" | "congrats" | "midday";

export type PersonalizedCopy = {
  subject: string;
  greeting: string;
  hook: string;
  cta: string;
  banglaLine: string | null;
  buttonLabel: string;
  /** Optional engagement question (Duo: "…করলে কেমন হয়?") */
  question: string | null;
};

export type DayTaskFact = {
  title: string;
  completed: boolean;
  isFrog: boolean;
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
  /** Full day checklist for richer personalization */
  dayTasks?: DayTaskFact[];
  /** Force a Duo strategy; otherwise rotate by date+kind */
  strategy?: DuoStrategy;
  planDate?: string;
};

/**
 * Duo tones we remix into OUR subjects (never paste Duo lines).
 * Duo refs → Study Diary / Frog originals live in subjectFor().
 */
export type DuoStrategy =
  | "needy"
  | "time_check"
  | "soft_ask"
  | "question"
  | "self_aware"
  | "playful_watch"
  | "come_back";

const STRATEGIES: DuoStrategy[] = [
  "needy",
  "time_check",
  "soft_ask",
  "question",
  "self_aware",
  "playful_watch",
  "come_back",
];

/** Original subject bank — Duo energy, Frog voice, Study Diary words. */
function subjectFor(
  strategy: DuoStrategy,
  firstName: string,
  role: "arin" | "emon",
  kind: MailKind,
): string {
  const n = firstName;
  const arin = role === "arin";
  if (arin) {
    const bank: Record<DuoStrategy, string[]> = {
      needy: [
        `${n}, ব্যাঙের অনুরোধেও কাজ হচ্ছে না 🐸🙏`,
        `কতবার বলব, ${n}? Frog অপেক্ষায়…`,
        `${n}, একটু শুনবে? হার্টটা কাঁপছে 💜`,
      ],
      time_check: [
        `⏰ ${n}, এখন কয়টা — Frog-এর সময়!`,
        `⏰ ${n}, ঘড়ি দেখেছ? ব্লক কাছাকাছি`,
        `${n}, টাইমার বাজছে 🐸⏳`,
      ],
      soft_ask: [
        `${n}, চাপ দিতে চাই না, তবে Frog…`,
        `${n}, একটা ছোট্ট অনুরোধ আছে 🐸`,
        `অস্বস্তি নয় — শুধু এক ব্লক, ${n}`,
      ],
      question: [
        `${n}, এই ব্লকটা এখন করলে কেমন হয়?`,
        `আজকের Frog একটু করলে কেমন, ${n}?`,
        `${n}, প্রথম পাঁচ মিনিট — শুরু করবে?`,
      ],
      self_aware: [
        `আমি কি বেশি জোরাজুরি করছি, ${n}? 🫠`,
        `${n}, ব্যাঙটা কি অতিরিক্ত হয়ে যাচ্ছে?`,
        `Too much? নাকি একটু চাই, ${n}? 🐸`,
      ],
      playful_watch: [
        `${n}, আমার চোখ এড়াবে? বেশিদিন পারবে না 👀🐸`,
        `Frog তোমায় দেখছে, ${n}…`,
        `${n}, লুকোচুরি চলবে না আজ 🐸`,
      ],
      come_back: [
        `${n}, আমরা কি রাগ করেছি? 🐸😔`,
        `বিদায় নয় — শুধু ফিরে এসো, ${n}`,
        `আমি থামছি!!! …না, একবার আসো ${n} 🐸`,
      ],
    };
    const list = bank[strategy];
    if (kind === "congrats") return `${n}, আজ পুরো লিস্ট শেষ! ✨🐸`;
    if (kind === "nightly") {
      return strategy === "needy"
        ? `${n}, রাতের Frog এখনও জাগছে 🐸`
        : `${n}, আজকের লিস্ট কেমন গেল?`;
    }
    return list[Math.floor(Math.random() * list.length)]!;
  }

  const en: Record<DuoStrategy, string[]> = {
    needy: [
      `${n}, Frog asked a thousand times 🐸`,
      `${n}, still waiting on you…`,
      `Please keep Frog's heart safe, ${n}`,
    ],
    time_check: [
      `⏰ ${n}, what time is it — Frog o'clock`,
      `⏰ ${n}, your block is close`,
      `${n}, timer's humming 🐸`,
    ],
    soft_ask: [
      `${n}, don't mean to push, but Frog…`,
      `${n}, one tiny ask 🐸`,
      `No pressure — just one block, ${n}`,
    ],
    question: [
      `${n}, start this block now?`,
      `${n}, Frog first — you in?`,
      `First five minutes, ${n}?`,
    ],
    self_aware: [
      `Am I nagging too much, ${n}? 🫠`,
      `${n}, is Frog being extra?`,
      `Too much? Or one more nudge, ${n}?`,
    ],
    playful_watch: [
      `${n}, you can't hide from Frog 👀`,
      `Frog sees you, ${n}…`,
      `${n}, no sneaking past today 🐸`,
    ],
    come_back: [
      `${n}, are we in a fight? 🐸😔`,
      `Not goodbye — just come back, ${n}`,
      `I'm stopping!!! …or one more try, ${n}`,
    ],
  };
  if (kind === "congrats") return `${n}, full clear today ✨🐸`;
  if (kind === "nightly") return `${n}, how did today go? 🐸`;
  return en[strategy][Math.floor(Math.random() * en[strategy].length)]!;
}

function mailAiEnabled(): boolean {
  const raw = (process.env.MAIL_AI || "true").trim().toLowerCase();
  return raw !== "0" && raw !== "false" && raw !== "off";
}

/** Prefer a cheap Haiku model for high-frequency mail personalization. */
function modelId(): string {
  return (
    process.env.BEDROCK_MAIL_MODEL_ID ||
    process.env.BEDROCK_MODEL_ID ||
    "us.anthropic.claude-3-5-haiku-20241022-v1:0"
  );
}

export function pickStrategy(
  planDate: string | undefined,
  kind: MailKind,
  firstName: string,
): DuoStrategy {
  const seed = `${planDate || "day"}:${kind}:${firstName}`;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return STRATEGIES[h % STRATEGIES.length]!;
}

function fallback(
  kind: MailKind,
  firstName: string,
  role: "arin" | "emon",
  strategy: DuoStrategy,
): PersonalizedCopy {
  const arin = role === "arin";
  const subject = subjectFor(strategy, firstName, role, kind);
  if (kind === "congrats") {
    return {
      subject,
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? "Frog সহ সব টিক — Study Star। নরম ফ্লেক্স!"
        : "Every box ticked. Soft flex unlocked.",
      cta: arin
        ? "পানি খাও, স্ট্রেচ করো — কালকের Frog এক ঝলক।"
        : "Water, stretch, peek at tomorrow's Frog.",
      banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 💜",
      buttonLabel: arin ? "রিওয়ার্ডস দেখুন" : "Open Rewards",
      question: arin ? "কালকের Frog কোনটা হবে?" : "What's tomorrow's Frog?",
    };
  }
  if (kind === "nightly" || kind === "midday") {
    return {
      subject,
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? "Frog আর আজকের টাস্কগুলো নিচে — নরম চেক-ইন।"
        : "Your Frog and today's tasks are below — soft check-in.",
      cta: arin
        ? "একটা ছোট ব্লক শেষ করলেই আমি খুশি।"
        : "One small block and I'm happy.",
      banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏",
      buttonLabel: arin ? "আজকের পেজ" : "Open Today",
      question:
        strategy === "question"
          ? arin
            ? `আজকের বাকি কাজগুলো একটু করলে কেমন হয়, ${firstName}?`
            : `${firstName}, one more block before wind-down?`
          : null,
    };
  }
  return {
    subject,
    greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
    hook: arin
      ? "১৫ মিনিট পর তোমার ব্লক। নরম করে মনে করাচ্ছি।"
      : "Your block starts in ~15 minutes. Soft nudge.",
    cta: arin
      ? "আজকের পেজ খোলো — প্রথম পাঁচ মিনিটই যথেষ্ট।"
      : "Open Today — first five minutes is enough.",
    banglaLine: "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 🙏",
    buttonLabel: arin ? "লেসন শুরু → Today" : "Open Today",
    question:
      strategy === "question"
        ? arin
          ? "প্রথম পাঁচ মিনিট এখনই শুরু করবে?"
          : "Start the first five minutes now?"
        : null,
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
    if (start < 0 || end <= start) return null;
    const obj = JSON.parse(cleaned.slice(start, end + 1)) as Record<
      string,
      unknown
    >;
    const subject = String(obj.subject || "")
      .replace(/^\[TEST[^\]]*\]\s*/i, "")
      .trim();
    const greeting = String(obj.greeting || "").trim();
    const hook = String(obj.hook || "").trim();
    const cta = String(obj.cta || "").trim();
    if (!subject || !greeting || !hook || !cta) return null;
    const bangla = obj.banglaLine;
    const button = obj.buttonLabel;
    const question = obj.question;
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
      question:
        typeof question === "string" && question.trim()
          ? question.trim().slice(0, 120)
          : null,
    };
  } catch {
    return null;
  }
}

function strategyBrief(s: DuoStrategy): string {
  switch (s) {
    case "needy":
      return "Tone: soft needy Frog (inspired by Duo's 'হাজার অনুরোধ…') — invent OUR line about Frog's heart / waiting, never copy Duo.";
    case "time_check":
      return "Tone: clock urgency (inspired by 'কয়টা বাজে?') — invent OUR line with ⏰ + name + Frog/block time.";
    case "soft_ask":
      return "Tone: polite then ask (inspired by 'অস্বস্তিতে ফেলতে চাই না…') — invent OUR soft ask about one study block.";
    case "question":
      return "Tone: warm question (inspired by '…করলে কেমন হয়?') — MUST set question field; invent OUR study/Frog question.";
    case "self_aware":
      return "Tone: am-I-nagging humor (inspired by 'জোরাজুরি করছি?') — invent OUR self-aware Frog line.";
    case "playful_watch":
      return "Tone: playful watch (inspired by 'নজর এড়িয়ে…') — invent OUR 'Frog is watching' line, still kind.";
    case "come_back":
      return "Tone: soft comeback (inspired by 'আড়ি নিয়েছি?' / 'আমি থামছি!!!') — invent OUR miss-you / come-back-to-plan line.";
  }
}

export async function personalizeMail(
  input: PersonalizeInput,
): Promise<PersonalizedCopy> {
  const first = input.firstName.split(/\s+/)[0] || input.firstName || "friend";
  const strategy =
    input.strategy || pickStrategy(input.planDate, input.kind, first);
  const soft = fallback(input.kind, first, input.role, strategy);

  if (!mailAiEnabled()) return soft;

  try {
    const client = new BedrockRuntimeClient({});
    const arin = input.role === "arin";
    const taskLines = (input.dayTasks || [])
      .slice(0, 8)
      .map(
        (t) =>
          `${t.completed ? "✓" : "○"}${t.isFrog ? "🐸" : ""} ${t.title}`,
      )
      .join(" | ");

    const seedSubject = subjectFor(strategy, first, input.role, input.kind);
    const system = `You write Study Diary emails with Duolingo emotional strategy — but ORIGINAL Study Diary / Frog wording.

Duo tone references (mimic energy ONLY — NEVER copy these strings):
- "হাজার অনুরোধেও লাভ হচ্ছে না 🙏"
- "⏰ Name, কয়টা বাজে?"
- "বিদায় নয়, তবে… 😔"
- "Name, আপনাকে অস্বস্তিতে ফেলতে চাই না, তবে..."
- "আমি কি খুব বেশি জোরাজুরি করছি, Name? 🫠"
- "আমরা কি আড়ি নিয়েছি, Name?"

Rewrite into OUR world: Frog 🐸, study blocks, Study Diary. Fresh every time.

RECIPIENT LOCK (critical):
- role=${input.role}. Use ONLY the dayTasks / frog / missed facts for THIS person.
- Never invent or borrow the partner's plan (Arin's HSC subjects ≠ Emon's Work/AI/Gym day).
- Never put TEST / sample / [TEST …] in subject, greeting, hook, cta, or question.

PSYCHOLOGY (light — never shame):
- Tiny ask (first 5 min / one block)
- Protect Frog's heart / streak
- QUESTION that invites starting ("…করলে কেমন হয়?")
- Surprise subject, warm competence after progress

FORMAT:
- Short; Frog speaks as আমি / I
- ${arin ? "PRIMARY Bangla for subject, banglaLine, buttonLabel, question." : "English primary; optional Bangla line."}
- Name in subject when it fits
- Suggested seed subject (you may remix, keep strategy): ${seedSubject}

STRATEGY: ${strategy}
${strategyBrief(strategy)}

Return ONLY compact JSON:
{"subject","greeting","hook","cta","banglaLine","buttonLabel","question"}
Limits: subject≤55, greeting≤40, hook≤110, cta≤90, banglaLine≤70, buttonLabel≤28, question≤90 or null.
No markdown fences. No Duolingo brand words.`;

    const facts = [
      `kind=${input.kind}`,
      `name=${first}`,
      `role=${input.role}`,
      `strategy=${strategy}`,
      input.taskTitle ? `focusTask=${input.taskTitle}` : null,
      input.isFrog ? "focusIsFrog=true" : null,
      input.mood ? `mood=${input.mood}` : null,
      input.done != null && input.total != null
        ? `progress=${input.done}/${input.total}`
        : null,
      input.frogTitle ? `frog=${input.frogTitle}` : null,
      input.streak != null ? `streakDays=${input.streak}` : null,
      input.missedTitles?.length
        ? `missed=${input.missedTitles.slice(0, 4).join(" | ")}`
        : null,
      input.pointsEarned != null ? `points=${input.pointsEarned}` : null,
      taskLines ? `dayTasks=${taskLines}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    const userPrompt =
      input.kind === "reminder"
        ? `Write a 15-min-before nudge for the focus task. Weave in the day's other open tasks so it feels personal.\n${facts}`
        : input.kind === "nightly"
          ? `Write 11pm BD evening wrap. Mention Frog + done/missed from dayTasks. End with a gentle question when strategy=question.\n${facts}`
          : input.kind === "midday"
            ? `Write a midday check-in. Ask a personal question about finishing remaining tasks. Use dayTasks.\n${facts}`
            : `Write Study Star congratulations. Celebrate specific finished tasks. Ask one warm tomorrow question.\n${facts}`;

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
    const { log } = await import("../log.js");
    log.warn("mail.personalize_fallback", {
      error: err instanceof Error ? err.message : String(err),
      model: modelId(),
    });
    return soft;
  }
}
