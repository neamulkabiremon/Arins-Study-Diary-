/**
 * Duolingo-style Study Diary mail — soft needy Frog voice Arin & Emon love.
 * Strategies remix Duo energy (miss-you, পাখি wake, clock check) into OUR words.
 * Goal: help them start & finish today's tasks and feel cared for (never shamed).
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
  /** Tags from the plan task (Gym, Medical, Work, …) */
  taskTags?: string[] | null;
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
  /** Partner first name for soft couple warmth (Arin ↔ Emon) */
  partnerName?: string | null;
  /** Hour in Asia/Dhaka (0–23) for morning/afternoon/night tone */
  hourBd?: number | null;
};

/** What kind of block this is — drives gym vs Biology vs French copy. */
export type TaskVibe =
  | "gym"
  | "biology"
  | "chemistry"
  | "physics"
  | "math"
  | "language"
  | "french"
  | "work"
  | "reading"
  | "personal"
  | "frog"
  | "general";

/**
 * Duo tones we remix into OUR subjects (never paste Duo lines).
 */
export type DuoStrategy =
  | "needy"
  | "time_check"
  | "soft_ask"
  | "question"
  | "self_aware"
  | "playful_watch"
  | "come_back"
  | "miss_you"
  | "pakhi_wake";

const STRATEGIES: DuoStrategy[] = [
  "needy",
  "time_check",
  "soft_ask",
  "question",
  "self_aware",
  "playful_watch",
  "come_back",
  "miss_you",
  "pakhi_wake",
];

/** Soft Bangla sign-offs — rotate so every mail isn't the same heart line. */
const BANGLA_LINES = [
  "দয়া করে আমার হার্টটাকে সহি সালামতে রাখুন 💜",
  "Frog তোমাকে অনেক মিস করে 🐸💕",
  "একটু দেখা দিলেই হার্ট শান্ত 🐸",
  "তুমি এলে ব্যাঙটাও হাসে 🐸✨",
  "স্ট্রিক আর হার্ট — দুটোই তোমার কাছে 🙏",
  "পাখি, একটু উঠে Frog-এর দিকে তাকাও 🐦🐸",
  "ছোট্ট এক ব্লক = বড় ভালোবাসা 💜",
];

function pickBanglaLine(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 33 + seed.charCodeAt(i)) >>> 0;
  return BANGLA_LINES[h % BANGLA_LINES.length]!;
}

function shortTaskHint(title: string | null | undefined): string | null {
  if (!title?.trim()) return null;
  const cleaned = title
    .replace(/\d{1,2}:\d{2}\s*[–\-—]\s*\d{1,2}:\d{2}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return title.trim().slice(0, 28);
  return cleaned.length > 28 ? `${cleaned.slice(0, 26)}…` : cleaned;
}

/** Infer block vibe from title + tags so gym ≠ Biology ≠ office mail. */
export function detectTaskVibe(
  title?: string | null,
  tags?: string[] | null,
  isFrog?: boolean,
): TaskVibe {
  const t = `${title || ""} ${(tags || []).join(" ")}`.toLowerCase();
  if (
    /\bgym\b|\bworkout\b|\bfitness\b|\bexercise\b|ওয়ার্কআউট|জিম|ব্যায়াম/.test(t) ||
    (tags || []).some((x) => /^gym$/i.test(x))
  ) {
    return "gym";
  }
  if (/\bfrench\b|ফরাসি|français/.test(t)) return "french";
  if (
    /\blanguage\b|\benglish\b|\bbangla\b|বাংলা|ইংরেজি|কথোপকথন|conversation/.test(
      t,
    ) ||
    (tags || []).some((x) => /^language$/i.test(x))
  ) {
    return "language";
  }
  if (/\bbio\b|biology|জীববিজ্ঞান|medical/.test(t) || (tags || []).some((x) => /^medical$/i.test(x)))
    return "biology";
  if (/\bchem\b|chemistry|রসায়ন/.test(t)) return "chemistry";
  if (/\bphysics\b|পদার্থ/.test(t) || (tags || []).some((x) => /^engineering$/i.test(x) && /phys/i.test(t)))
    return "physics";
  if (/\bmath\b|maths|গণিত|calculus|algebra/.test(t) || (tags || []).some((x) => /^engineering$/i.test(x) && /math/i.test(t)))
    return "math";
  if (
    /\bwork\b|\boffice\b|\bmeeting\b|\bai\b|\bcoding\b|\bcode\b|অফিস|কাজ/.test(t) ||
    (tags || []).some((x) => /^work$/i.test(x))
  ) {
    return "work";
  }
  if (/\bread\b|reading|বই|novel|পড়/.test(t) || (tags || []).some((x) => /^reading$/i.test(x)))
    return "reading";
  if ((tags || []).some((x) => /^personal$/i.test(x)) || /\berrand\b|personal|নিজস্ব/.test(t))
    return "personal";
  if (isFrog) return "frog";
  return "general";
}

type VibeCopy = {
  subjectBn: (n: string, hint: string) => string;
  subjectEn: (n: string, hint: string) => string;
  hookBn: (n: string, hint: string) => string;
  hookEn: (n: string, hint: string) => string;
  ctaBn: string;
  ctaEn: string;
  aiBrief: string;
};

const VIBE_COPY: Record<TaskVibe, VibeCopy> = {
  gym: {
    subjectBn: (n, h) => `${n}, জিম ডাকছে — ${h || "workout"} 💪🐸`,
    subjectEn: (n, h) => `${n}, gym in 15 — ${h || "let's move"} 💪🐸`,
    hookBn: (n) =>
      `${n}, শরীরটা আজ তোমার জন্য গর্ব করবে। Frogও পাশে — এক সেট দিয়ে শুরু।`,
    hookEn: (n) =>
      `${n}, your future self already high-fived you. Frog's spotting — first set, then flow.`,
    ctaBn: "জামা পারো, বোতল নাও, হালকা ওয়ার্ম-আপ — তুমি পারবে 💜",
    ctaEn: "Shoes on, bottle filled, soft warm-up — you got this 💜",
    aiBrief:
      "GYM/workout block: hype + care, body pride, energy, never guilt. Sound like a loving coach + Frog. Mention the real workout title.",
  },
  biology: {
    subjectBn: (n, h) => `${n}, বায়ো ডাকছে — ${h || "Biology"} 🧬🐸`,
    subjectEn: (n, h) => `${n}, bio time — ${h || "Biology"} 🧬🐸`,
    hookBn: () =>
      "কোষগুলো বাড়ে — তোমার আত্মবিশ্বাসও বাড়বে যদি এখন এক অধ্যায় ছুঁয়ে ফেলো।",
    hookEn: () =>
      "Cells multiply — so can your confidence. One weak chapter now changes the whole paper.",
    ctaBn: "দুর্বল টপিকটা খোলো — প্রথম পাঁচ মিনিটই জাদু ✨",
    ctaEn: "Open the weak topic — first five minutes is the magic ✨",
    aiBrief:
      "BIOLOGY/Medical study: curious, life-science wonder, exam confidence, tender push. Name the real chapter/block.",
  },
  chemistry: {
    subjectBn: (n, h) => `${n}, কেমিস্ট্রি গরম — ${h || "Chem"} ⚗️`,
    subjectEn: (n, h) => `${n}, chem heat in 15 · ${h || "Chem"} ⚗️`,
    hookBn: () => "রিঅ্যাকশনে হিট লাগে — মার্কসেও। তুমিই ক্যাটালিস্ট আজ।",
    hookEn: () => "Reactions need heat. So do scores. You're the catalyst today.",
    ctaBn: "নোট ফ্ল্যাশ → কঠিন অংশ আগে — Frog বিশ্বাস করে 🐸",
    ctaEn: "Flash notes → hard bit first — Frog believes in you 🐸",
    aiBrief: "CHEMISTRY: catalyst metaphor, sharp but warm; name the real chem block.",
  },
  physics: {
    subjectBn: (n, h) => `${n}, পদার্থের পাল্লা — ${h || "Physics"} ⚡`,
    subjectEn: (n, h) => `${n}, physics check-in · ${h || "Physics"} ⚡`,
    hookBn: () => "ইনার্শিয়া সোফা চায়। তুমি মার্কস চাও। কে জিতবে বলো?",
    hookEn: () => "Inertia wants the couch. You want the marks. Guess who wins.",
    ctaBn: "একটা ফর্মুলা, একটা ডায়াগ্রাম — তারপর উড়বে 🚀",
    ctaEn: "One formula, one diagram — then you're flying 🚀",
    aiBrief: "PHYSICS: inertia vs ambition, clever, loving; name the real physics block.",
  },
  math: {
    subjectBn: (n, h) => `${n}, সংখ্যা ডাকছে — ${h || "Math"} 🔢🐸`,
    subjectEn: (n, h) => `${n}, numbers calling · ${h || "Math"} 🔢`,
    hookBn: () => "সমীকরণ নিজে সমাধান হয় না — তুমি হলে হয়। Frog পাশে।",
    hookEn: () => "Equations don't solve themselves — but you kind of do. Frog's here.",
    ctaBn: "প্রথম প্রশ্নটা খোলো — ছোট জয় → বড় স্ট্রিক 💜",
    ctaEn: "Open the first problem — tiny win → big streak 💜",
    aiBrief: "MATH: confidence + tiny first problem; name the real math block.",
  },
  language: {
    subjectBn: (n, h) => `${n}, ভাষার জাদু — ${h || "Language"} ✨`,
    subjectEn: (n, h) => `${n}, language glow · ${h || "practice"} ✨`,
    hookBn: () => "ছোট ব্লক, বড় রিটার্ন — আজকের সহজ জয় এটাই।",
    hookEn: () => "Short block, high payoff — this is today's easy win.",
    ctaBn: "একবার জোরে পড়ো, এক অনুচ্ছেদ লেখো — শেষ 🐸",
    ctaEn: "Read aloud once, write one paragraph — done feels good 🐸",
    aiBrief: "LANGUAGE practice: light, joyful, low friction; name the real language block.",
  },
  french: {
    subjectBn: (n, h) => `${n}, bonjour পাখি — ${h || "French"} 🇫🇷🐸`,
    subjectEn: (n, h) => `${n}, bonjour bird — ${h || "French"} 🇫🇷🐸`,
    hookBn: () => "একটু ফরাসি = মনের জানালা খুলে যায়। Frogও ‘oui’ বলছে।",
    hookEn: () => "A little French opens the window. Frog's whispering oui.",
    ctaBn: "এক ডায়ালগ / পাঁচ শব্দ — প্রেমের মতো অনুশীলন 💜",
    ctaEn: "One dialogue / five words — practice like a love note 💜",
    aiBrief: "FRENCH: playful bonjour/oui energy, romantic soft study; name the real French block.",
  },
  work: {
    subjectBn: (n, h) => `${n}, অফিস মোড — ${h || "Work"} 💼🐸`,
    subjectEn: (n, h) => `${n}, work mode — ${h || "focus block"} 💼`,
    hookBn: () => "একটা পরিষ্কার ব্লক = কম স্ট্রেস, বেশি গর্ব। তুমি রেডি।",
    hookEn: () => "One clean block = less stress, more pride. You're ready.",
    ctaBn: "ট্যাব কমাও, টাইমার চালাও — প্রথম ১৫ মিনিট 🔥",
    ctaEn: "Fewer tabs, timer on — own the first 15 🔥",
    aiBrief: "WORK/office: calm competence, focus, respect their grind; name the real work title.",
  },
  reading: {
    subjectBn: (n, h) => `${n}, বই ডাকছে — ${h || "Reading"} 📖`,
    subjectEn: (n, h) => `${n}, pages miss you — ${h || "Reading"} 📖`,
    hookBn: () => "এক পৃষ্ঠাও যথেষ্ট — মন শান্ত, Frog খুশি।",
    hookEn: () => "Even one page counts — calm mind, happy Frog.",
    ctaBn: "কুশন, আলো, প্রথম অনুচ্ছেদ — এসো 💜",
    ctaEn: "Lamp on, first paragraph — come sit 💜",
    aiBrief: "READING: cozy, restorative, loved; name the book/reading block.",
  },
  personal: {
    subjectBn: (n, h) => `${n}, নিজের যত্ন — ${h || "Personal"} 💜`,
    subjectEn: (n, h) => `${n}, soft errand love — ${h || "Personal"} 💜`,
    hookBn: () => "ছোট কাজগুলোও ভালোবাসা। শেষ করলে কাঁধ হালকা।",
    hookEn: () => "Little life tasks are love too. Finish one — shoulders drop.",
    ctaBn: "একটা টিক দিলেই ব্যাঙটা নাচে 🐸",
    ctaEn: "One tick and the frog dances 🐸",
    aiBrief: "PERSONAL/errand: gentle life-admin care; name the real task.",
  },
  frog: {
    subjectBn: (n, h) => `${n}, আজকের Frog — ${h || "hardest block"} 🐸💕`,
    subjectEn: (n, h) => `${n}, today's Frog — ${h || "the hard one"} 🐸💕`,
    hookBn: () => "সবচেয়ে কঠিনটা আগে — তারপর পুরো দিন হালকা লাগবে। আমি তোমার সাথে।",
    hookEn: () => "Hardest first — then the whole day feels lighter. I'm with you.",
    ctaBn: "প্রথম পাঁচ মিনিট — Frog-এর হার্ট সুরক্ষিত রাখো 🙏",
    ctaEn: "First five minutes — keep Frog's heart safe 🙏",
    aiBrief: "FROG (hardest task): extra love + courage; name the real Frog title.",
  },
  general: {
    subjectBn: (n, h) => `${n}, তোমার ব্লক কাছে — ${h || "আজকের পেজ"} 🐸`,
    subjectEn: (n, h) => `${n}, your block is close — ${h || "Today"} 🐸`,
    hookBn: () => "নরম করে মনে করাচ্ছি — তুমি স্পেশাল, এই ব্লকটাও।",
    hookEn: () => "Soft nudge — you're special, and so is this block.",
    ctaBn: "আজকের পেজ খোলো — প্রথম পাঁচ মিনিটই যথেষ্ট।",
    ctaEn: "Open Today — first five minutes is enough.",
    aiBrief: "GENERAL block: warm Duo Frog energy; name the real task title.",
  },
};

function vibeBrief(vibe: TaskVibe): string {
  return VIBE_COPY[vibe].aiBrief;
}

/** Original subject bank — Duo energy, Frog voice, Study Diary words. */
function subjectFor(
  strategy: DuoStrategy,
  firstName: string,
  role: "arin" | "emon",
  kind: MailKind,
  extras?: {
    frogHint?: string | null;
    partnerName?: string | null;
    hourBd?: number | null;
  },
): string {
  const n = firstName;
  const arin = role === "arin";
  const frog = extras?.frogHint;
  const partner = extras?.partnerName;
  const hour = extras?.hourBd;

  if (kind === "congrats") {
    return arin
      ? `${n}, আজ পুরো লিস্ট শেষ! ✨🐸`
      : `${n}, full clear today ✨🐸`;
  }
  if (kind === "nightly") {
    if (arin) {
      return strategy === "miss_you" || strategy === "needy"
        ? `${n}, Frog তোমাকে অনেক মিস করে… 🐸`
        : `${n}, আজকের লিস্ট কেমন গেল?`;
    }
    return strategy === "miss_you" || strategy === "needy"
      ? `${n}, Frog missed you today… 🐸`
      : `${n}, how did today go? 🐸`;
  }

  // Morning pakhi energy when hour is early
  if (
    strategy === "pakhi_wake" ||
    (hour != null && hour < 10 && (strategy === "time_check" || strategy === "needy"))
  ) {
    if (arin) {
      const morning = [
        `${n}, ঘুম ভেঙেছে পাখি… Frog ডাকছে 🐦🐸`,
        `পাখি উঠো — ${frog ? `${frog} অপেক্ষায়` : "Frog জেগে আছে"} 🐸`,
        `${n}, সকালের পাখি + Frog = শুরু? 🐦`,
        `ঘুম ভাঙুক নরম করে, ${n} — এক ব্লক 💜`,
      ];
      return morning[Math.floor(Math.random() * morning.length)]!;
    }
    const morningEn = [
      `${n}, sleep broke — bird + Frog calling 🐦🐸`,
      `Rise, bird — ${frog ? frog : "Frog"} is waiting 🐸`,
      `${n}, soft morning nudge for your Frog`,
    ];
    return morningEn[Math.floor(Math.random() * morningEn.length)]!;
  }

  if (arin) {
    const bank: Record<DuoStrategy, string[]> = {
      needy: [
        `${n}, ব্যাঙের অনুরোধেও কাজ হচ্ছে না 🐸🙏`,
        `কতবার বলব, ${n}? Frog অপেক্ষায়…`,
        `${n}, একটু শুনবে? হার্টটা কাঁপছে 💜`,
        frog
          ? `${n}, ${frog} নিয়ে Frog অস্থির 🐸`
          : `${n}, Frog-এর অনুরোধ শুনবে?`,
      ],
      time_check: [
        `⏰ ${n}, এখন কয়টা — Frog-এর সময়!`,
        `⏰ ${n}, ঘড়ি দেখেছ? ব্লক কাছাকাছি`,
        `${n}, টাইমার বাজছে 🐸⏳`,
        frog ? `⏰ ${n}, শীঘ্রই: ${frog}` : `⏰ ${n}, ব্লক কাছে`,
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
        frog ? `${n}, ${frog} এখন করলে কেমন?` : `${n}, একটু শুরু করবে?`,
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
      miss_you: [
        `Frog তোমাকে অনেক মিস করে, ${n} 🐸💕`,
        `${n}, মিস ইউ… প্ল্যানটাও মিস করছে`,
        partner
          ? `${n}, ${partner}-ও চায় তুমি আজ জিতো — Frogও 🐸`
          : `${n}, Frog-এর মন খারাপ… একটু এসো`,
        `${n}, তোমাকে না দেখলে ব্যাঙটা কাঁদে 🐸`,
      ],
      pakhi_wake: [
        `${n}, ঘুম ভেঙেছে পাখি 🐦`,
        `পাখি, উঠো উঠো — Frog ডাকছে 🐸`,
        `${n}, পাখির ডাক + নরম রিমাইন্ডার 💜`,
        frog
          ? `পাখি জেগেছ? ${frog} অপেক্ষায় 🐦`
          : `ঘুম ভাঙুক, পাখি — আজকের পেজ খোলো`,
      ],
    };
    const list = bank[strategy];
    return list[Math.floor(Math.random() * list.length)]!;
  }

  const en: Record<DuoStrategy, string[]> = {
    needy: [
      `${n}, Frog asked a thousand times 🐸`,
      `${n}, still waiting on you…`,
      `Please keep Frog's heart safe, ${n}`,
      frog ? `${n}, Frog's restless about ${frog}` : `${n}, one soft ask from Frog`,
    ],
    time_check: [
      `⏰ ${n}, what time is it — Frog o'clock`,
      `⏰ ${n}, your block is close`,
      `${n}, timer's humming 🐸`,
      frog ? `⏰ Soon: ${frog}` : `⏰ ${n}, block incoming`,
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
      frog ? `${n}, try ${frog} now?` : `${n}, one block?`,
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
    miss_you: [
      `Frog misses you a lot, ${n} 🐸💕`,
      `${n}, miss you… the plan does too`,
      partner
        ? `${n}, ${partner} wants you to win today — Frog too 🐸`
        : `${n}, Frog's a little sad… pop in?`,
      `${n}, without you the frog sulks 🐸`,
    ],
    pakhi_wake: [
      `${n}, sleep broke — hey bird 🐦`,
      `Wake up bird — Frog is calling 🐸`,
      `${n}, soft bird alarm for your streak 💜`,
      frog ? `Bird up? ${frog} is waiting 🐦` : `Bird, open Today for Frog`,
    ],
  };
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
    "us.anthropic.claude-haiku-4-5-20251001-v1:0"
  );
}

export function pickStrategy(
  planDate: string | undefined,
  kind: MailKind,
  firstName: string,
  hourBd?: number | null,
): DuoStrategy {
  // Morning → bias pakhi / miss_you energy Arin & Emon love
  if (hourBd != null && hourBd < 10 && (kind === "reminder" || kind === "midday")) {
    return hourBd % 2 === 0 ? "pakhi_wake" : "miss_you";
  }
  if (kind === "midday") return "question";
  if (kind === "nightly") {
    const night: DuoStrategy[] = ["miss_you", "question", "needy", "come_back"];
    const seed = `${planDate || "day"}:night:${firstName}`;
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return night[h % night.length]!;
  }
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
  extras?: {
    frogHint?: string | null;
    partnerName?: string | null;
    hourBd?: number | null;
    taskTitle?: string | null;
    planDate?: string;
    vibe?: TaskVibe;
  },
): PersonalizedCopy {
  const arin = role === "arin";
  const focus = shortTaskHint(extras?.taskTitle) || extras?.frogHint || "";
  const vibe = extras?.vibe || "general";
  const vibeCopy = VIBE_COPY[vibe];
  const banglaLine = pickBanglaLine(
    `${extras?.planDate || ""}:${kind}:${firstName}:${strategy}:${vibe}`,
  );

  // Timed reminders: lead with task-specific love (gym / bio / …)
  if (kind === "reminder") {
    return {
      subject: arin
        ? vibeCopy.subjectBn(firstName, focus)
        : vibeCopy.subjectEn(firstName, focus),
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? vibeCopy.hookBn(firstName, focus)
        : vibeCopy.hookEn(firstName, focus),
      cta: arin ? vibeCopy.ctaBn : vibeCopy.ctaEn,
      banglaLine,
      buttonLabel: arin
        ? vibe === "gym"
          ? "জিমে যাই →"
          : "লেসন শুরু → Today"
        : vibe === "gym"
          ? "Hit the gym →"
          : "Open Today",
      question:
        strategy === "question"
          ? arin
            ? focus
              ? `${focus} এখন শুরু করলে কেমন হয়?`
              : "প্রথম পাঁচ মিনিট এখনই শুরু করবে?"
            : focus
              ? `Start ${focus} now?`
              : "Start the first five minutes now?"
          : null,
    };
  }

  const subject = subjectFor(strategy, firstName, role, kind, extras);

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
      banglaLine,
      buttonLabel: arin ? "রিওয়ার্ডস দেখুন" : "Open Rewards",
      question: arin ? "কালকের Frog কোনটা হবে?" : "What's tomorrow's Frog?",
    };
  }
  if (kind === "nightly" || kind === "midday") {
    return {
      subject,
      greeting: arin ? `হেই ${firstName},` : `Hey ${firstName},`,
      hook: arin
        ? focus
          ? `আজকের গল্প: ${focus} — Frog আর লিস্ট নিচে।`
          : "Frog আর আজকের টাস্কগুলো নিচে — নরম চেক-ইন।"
        : focus
          ? `About today: ${focus} — Frog + list below.`
          : "Your Frog and today's tasks are below — soft check-in.",
      cta: arin
        ? "একটা ছোট ব্লক শেষ করলেই আমি খুশি।"
        : "One small block and I'm happy.",
      banglaLine,
      buttonLabel: arin ? "আজকের পেজ" : "Open Today",
      question:
        strategy === "question" || strategy === "miss_you"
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
      ? focus
        ? `১৫ মিনিট পর: ${focus}। Frog নরম করে মনে করাচ্ছে।`
        : "১৫ মিনিট পর তোমার ব্লক। নরম করে মনে করাচ্ছি।"
      : focus
        ? `In ~15 min: ${focus}. Soft Frog nudge.`
        : "Your block starts in ~15 minutes. Soft nudge.",
    cta: arin
      ? "আজকের পেজ খোলো — প্রথম পাঁচ মিনিটই যথেষ্ট।"
      : "Open Today — first five minutes is enough.",
    banglaLine,
    buttonLabel: arin ? "লেসন শুরু → Today" : "Open Today",
    question: null,
  };
}

function parseCopy(
  raw: string,
  role: "arin" | "emon",
  seedKey: string,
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
      hook: hook.slice(0, 240),
      cta: cta.slice(0, 200),
      banglaLine:
        typeof bangla === "string" && bangla.trim()
          ? bangla.trim().slice(0, 100)
          : role === "arin"
            ? pickBanglaLine(seedKey)
            : typeof bangla === "string" && bangla.trim()
              ? bangla.trim().slice(0, 100)
              : pickBanglaLine(seedKey),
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
    case "miss_you":
      return "Tone: romantic Duo miss-you (inspired by 'তোমাকে অনেক মিস করে') — Frog misses THEM; warm couple diary energy; never creepy; still about starting a block.";
    case "pakhi_wake":
      return "Tone: bird wake-up (inspired by 'ঘুম ভেঙেছে পাখি') — soft পাখি/bird + Frog; morning cuddle energy that still nudges the plan.";
  }
}

export async function personalizeMail(
  input: PersonalizeInput,
): Promise<PersonalizedCopy> {
  const first = input.firstName.split(/\s+/)[0] || input.firstName || "friend";
  const frogHint = shortTaskHint(input.frogTitle || input.taskTitle);
  const vibe = detectTaskVibe(
    input.taskTitle || input.frogTitle,
    input.taskTags,
    input.isFrog,
  );
  const extras = {
    frogHint,
    partnerName: input.partnerName?.split(/\s+/)[0] || input.partnerName || null,
    hourBd: input.hourBd ?? null,
    taskTitle: input.taskTitle ?? null,
    planDate: input.planDate,
    vibe,
  };
  const strategy =
    input.strategy ||
    pickStrategy(input.planDate, input.kind, first, input.hourBd);
  const soft = fallback(input.kind, first, input.role, strategy, extras);
  const seedKey = `${input.planDate || ""}:${input.kind}:${first}:${strategy}:${vibe}`;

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

    const seedSubject =
      input.kind === "reminder"
        ? arin
          ? VIBE_COPY[vibe].subjectBn(first, frogHint || "")
          : VIBE_COPY[vibe].subjectEn(first, frogHint || "")
        : subjectFor(strategy, first, input.role, input.kind, extras);
    const system = `You write Study Diary emails so BOTH users (Arin & Emon) feel loved, motivated, special, and inspired — Duolingo emotional strategy with ORIGINAL Frog / Study Diary wording.

Duo tone references (mimic energy ONLY — NEVER copy these strings verbatim):
- "হাজার অনুরোধেও লাভ হচ্ছে না 🙏"
- "⏰ Name, কয়টা বাজে?"
- "ঘুম ভেঙেছে পাখি"
- "তোমাকে অনেক মিস করে"
- "বিদায় নয়, তবে… 😔"
- "আমি কি খুব বেশি জোরাজুরি করছি, Name? 🫠"

Rewrite into OUR world: Frog 🐸, পাখি bird nicknames, study / gym / work blocks. Fresh every time.

TASK VIBE (critical — customize HARD for this block):
- vibe=${vibe}
- ${vibeBrief(vibe)}
- Gym mail must feel like gym (energy, body pride). Biology must feel like bio (curiosity, exam courage). French like soft language love. Work like calm focus. Never send a generic "your task" email.

RECIPIENT LOCK (critical):
- role=${input.role}. Use ONLY the dayTasks / frog / missed facts for THIS person.
- Never invent or borrow the partner's plan (Arin's HSC subjects ≠ Emon's Work/AI/Gym day).
- Never put TEST / sample / [TEST …] in any field.

PERSONALIZATION (must feel hand-written for THIS checklist):
- MUST mention the REAL focusTask title (short) in subject OR hook for reminders.
- Glance at dayTasks — you may nod to one other open item so it feels like you read their list.
- mood=tired → gentler; mood=sharp → playful challenge.
- streakDays≥3 → celebrate lightly.
- partnerName → optional soft couple warmth (never their tasks).
- hourBd < 10 → পাখি/wake; hourBd ≥ 21 → miss-you / wind-down.

FEELING TARGET: motivated + loved + inspired + special. Never shame. Never corporate.

FORMAT:
- Short; Frog speaks as আমি / I
- ${arin ? "PRIMARY Bangla for subject, banglaLine, buttonLabel, question. Mix English sparingly like Duo." : "English primary; ALWAYS warm banglaLine (miss-you / heart / পাখি) — both love Bangla softness."}
- Seed subject (remix OK, keep vibe): ${seedSubject}

STRATEGY: ${strategy}
${strategyBrief(strategy)}

Return ONLY compact JSON:
{"subject","greeting","hook","cta","banglaLine","buttonLabel","question"}
Limits: subject≤55, greeting≤40, hook≤120, cta≤100, banglaLine≤70, buttonLabel≤28, question≤90 or null.
No markdown fences. No Duolingo brand words.`;

    const facts = [
      `kind=${input.kind}`,
      `name=${first}`,
      `role=${input.role}`,
      `strategy=${strategy}`,
      `vibe=${vibe}`,
      extras.partnerName ? `partnerName=${extras.partnerName}` : null,
      input.hourBd != null ? `hourBd=${input.hourBd}` : null,
      input.taskTitle ? `focusTask=${input.taskTitle}` : null,
      input.taskTags?.length
        ? `focusTags=${input.taskTags.slice(0, 5).join(",")}`
        : null,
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
        ? `Write a 15-min-before nudge for the focus task. Name the real block. Weave in other open tasks so it feels personal.\n${facts}`
        : input.kind === "nightly"
          ? `Write 11pm BD evening wrap. Miss-you / soft wrap energy OK. Mention Frog + done/missed from dayTasks.\n${facts}`
          : input.kind === "midday"
            ? `Write a midday check-in. Personal question about remaining tasks. Use dayTasks.\n${facts}`
            : `Write Study Star congratulations. Celebrate specific finished tasks. Ask one warm tomorrow question.\n${facts}`;

    const response = await client.send(
      new InvokeModelCommand({
        modelId: modelId(),
        contentType: "application/json",
        accept: "application/json",
        body: JSON.stringify({
          anthropic_version: "bedrock-2023-05-31",
          max_tokens: 500,
          temperature: 0.98,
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
    return parseCopy(text, input.role, seedKey) ?? soft;
  } catch (err) {
    const { log } = await import("../log.js");
    log.warn("mail.personalize_fallback", {
      error: err instanceof Error ? err.message : String(err),
      model: modelId(),
    });
    return soft;
  }
}

/** Preview subjects for ops / docs — Duo-style bank Arin & Emon love. */
export function previewMailSubjects(firstName = "Arin"): string[] {
  const out: string[] = [];
  for (const s of STRATEGIES) {
    out.push(
      subjectFor(s, firstName, "arin", "reminder", {
        frogHint: "Math revision",
        partnerName: "Emon",
        hourBd: 8,
      }),
    );
  }
  return out;
}
