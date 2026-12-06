import type { PersonalizedCopy } from "./personalize.js";
import type { DayQuote } from "./quotes.js";
import { formatClock } from "./parse-task-time.js";

const BRAND = {
  bg: "#f6f0fa",
  card: "#ffffff",
  ink: "#2a2433",
  muted: "#6b5f7a",
  soft: "#8a7f96",
  lavender: "#7d5ba6",
  lavenderDeep: "#5b3d82",
  blush: "#f3ebf9",
  cream: "#fff8f1",
  border: "#e8dcf3",
  accent: "#c4a0e8",
};

function diaryBaseUrl(override?: string | null) {
  return (
    override ||
    process.env.DIARY_APP_URL ||
    "https://www.frogoday.com"
  ).replace(/\/+$/, "");
}

type PipMailMood =
  | "happy"
  | "sad"
  | "work"
  | "sleep"
  | "cheer"
  | "wave"
  | "think"
  | "love"
  | "tired";

const PIP_MAIL_GIF: Record<PipMailMood, string> = {
  happy: "pip-mail.gif",
  sad: "pip-cry-mail.gif",
  work: "pip-work-mail.gif",
  sleep: "pip-sleep-mail.gif",
  cheer: "pip-cheer-mail.gif",
  wave: "pip-wave-mail.gif",
  think: "pip-think-mail.gif",
  love: "pip-love-mail.gif",
  tired: "pip-tired-mail.gif",
};

/** Hosted Pip GIF (Vercel public/) — mood matches the moment. */
function pipHeroHtml(opts?: {
  size?: number;
  diaryUrl?: string | null;
  mood?: PipMailMood;
}) {
  const size = opts?.size ?? 96;
  const mood = opts?.mood ?? "happy";
  const file = PIP_MAIL_GIF[mood] || PIP_MAIL_GIF.happy;
  const src = `${diaryBaseUrl(opts?.diaryUrl)}/mascot/${file}`;
  const alt =
    mood === "sad"
      ? "Pip is a little teary"
      : mood === "sleep"
        ? "Pip saying goodnight"
        : mood === "cheer"
          ? "Pip celebrating"
          : mood === "wave"
            ? "Pip waving hello"
            : mood === "love"
              ? "Pip with love"
              : mood === "tired"
                ? "Pip is tired"
                : "Pip";
  return `<img src="${src}" width="${size}" height="${size}" alt="${alt}" style="display:block;margin:8px auto 10px;border:0;outline:none;max-width:${size}px;height:auto;" />`;
}

/** Duo-style brand mark: icon + Frogoday word (no cream lockup box). */
function brandHeaderHtml(diaryUrl?: string | null) {
  const base = diaryBaseUrl(diaryUrl);
  const icon = `${base}/brand/frogoday-icon.jpg`;
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 4px;">
      <tr>
        <td align="center" style="padding:22px 20px 4px;">
          <a href="${escapeHtml(base)}" style="text-decoration:none;color:${BRAND.lavenderDeep};">
            <img src="${escapeHtml(icon)}" width="64" height="64" alt="Frogo" style="display:block;margin:0 auto 10px;border:0;outline:none;border-radius:16px;max-width:64px;height:auto;" />
            <span style="display:block;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:700;letter-spacing:-0.02em;color:${BRAND.lavenderDeep};line-height:1;">Frogoday</span>
          </a>
        </td>
      </tr>
    </table>`;
}

function wrap(body: string, footerNote?: string, diaryUrl?: string | null) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Frogoday</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.bg};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.bg};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:${BRAND.card};border-radius:28px;border:1px solid ${BRAND.border};overflow:hidden;box-shadow:0 12px 40px rgba(93,61,130,0.08);">
          <tr>
            <td style="height:6px;background:linear-gradient(90deg,#c4a0e8,#f0b7d0,#ffe0b5);"></td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
              ${brandHeaderHtml(diaryUrl)}
            </td>
          </tr>
          <tr>
            <td style="padding:12px 28px 12px;font-family:Georgia,'Times New Roman',serif;color:${BRAND.ink};">
              ${body}
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:${BRAND.soft};">
                ${footerNote || "Frogoday · soft nudges from Frogo"}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

type ReminderTone = {
  subject: (short: string) => string;
  greeting: string;
  hook: string;
  cta: string;
};

const SUBJECT_POOL: ReminderTone[] = [
  {
    subject: (t) => `psst… ${t} in 15 min`,
    greeting: "Hey you,",
    hook: "Your streak of showing up is cute. Don't ghost this block.",
    cta: "Open the diary, take the first tiny step, and the rest gets easier.",
  },
  {
    subject: (t) => `owl energy: ${t} starts soon`,
    greeting: "Arin,",
    hook: "Duolingo would be screaming. We're softer — but still serious about you winning today.",
    cta: "Fifteen minutes from now, you're in. Future-you already knows.",
  },
  {
    subject: (t) => `don't leave ${t} hanging`,
    greeting: "Smart cookie,",
    hook: "This is your gentle poke. Not a guilt trip. Just a warm little alarm.",
    cta: "Sit down, start the Frog if it's that one, and go.",
  },
  {
    subject: (t) => `15-min heads-up · ${t}`,
    greeting: "Hey Arin,",
    hook: "Your checklist is waiting — and it looks good on you.",
    cta: "Water, notebook, timer. You've done harder days than this.",
  },
  {
    subject: (t) => `${t} · your move`,
    greeting: "Okay legend,",
    hook: "Emon is quietly rooting. The diary is louder. Time to shine a little.",
    cta: "Show up for the first five minutes. Momentum will do the rest.",
  },
];

function subjectHint(title: string): ReminderTone {
  const t = title.toLowerCase();
  if (t.includes("math") || t.includes("maths")) {
    return {
      subject: (s) => `numbers calling · ${s} in 15`,
      greeting: "Math girl,",
      hook: "Equations don't solve themselves — but you kind of do.",
      cta: "Open the first problem. Tiny win → big streak.",
    };
  }
  if (t.includes("physics")) {
    return {
      subject: (s) => `physics check-in · ${s}`,
      greeting: "Force of nature,",
      hook: "Inertia wants the couch. You want the marks. Guess who wins.",
      cta: "One formula. One diagram. Then you're flying.",
    };
  }
  if (t.includes("chem")) {
    return {
      subject: (s) => `chem vibes in 15 · ${s}`,
      greeting: "Lab queen,",
      hook: "Reactions take heat. So do HSC scores. You're the catalyst.",
      cta: "Flash the notes, then dive into the hard bit first.",
    };
  }
  if (t.includes("bio")) {
    return {
      subject: (s) => `bio revision ping · ${s}`,
      greeting: "Life-science legend,",
      hook: "Cells multiply. So can your confidence — if you revise now.",
      cta: "Quick pass on the weak chapter. That's the whole game.",
    };
  }
  if (t.includes("language") || t.includes("english") || t.includes("bangla")) {
    return {
      subject: (s) => `language practice · ${s}`,
      greeting: "Word wizard,",
      hook: "Short block, high payoff. This is the easy win of the evening.",
      cta: "Read aloud once. Write one paragraph. Done feels good.",
    };
  }
  return SUBJECT_POOL[Math.floor(Math.random() * SUBJECT_POOL.length)]!;
}

function displayTitle(title: string): { subjectLine: string; headline: string } {
  // Prefer the subject name before the time range for cleaner copy
  const m = title.match(/^(.+?)\s+(\d{1,2}:\d{2}\s*(?:to|–|-|→).+)$/i);
  if (m) {
    return { subjectLine: m[1]!.trim(), headline: title };
  }
  return { subjectLine: title, headline: title };
}

function quoteBlockHtml(quote: DayQuote) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0;background:linear-gradient(135deg,#f3eaf8,#fff8f2);border-radius:20px;border:1px solid ${BRAND.border};">
    <tr><td style="padding:18px;">
      <p style="margin:0 0 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.lavender};">Today’s quote</p>
      <p style="margin:0;font-size:17px;line-height:1.45;font-style:italic;color:${BRAND.ink};">“${escapeHtml(quote.text)}”</p>
      <p style="margin:10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;font-weight:600;color:${BRAND.lavenderDeep};">${escapeHtml(quote.source)}</p>
      <p style="margin:10px 0 0;font-size:14px;line-height:1.45;color:${BRAND.muted};">${escapeHtml(quote.action)}</p>
    </td></tr>
  </table>`;
}

/** Duolingo-like week strip (labels only — filled days marked when streak known). */
function streakStripHtml(streak: number | undefined) {
  const days = ["মঙ্গ", "বুধ", "বৃহঃ", "শুক্র", "শনি", "রবি", "সোম"];
  const filled = Math.min(7, Math.max(0, streak ?? 0));
  const cells = days
    .map((d, i) => {
      const on = i < filled;
      return `<td align="center" style="padding:6px 4px;">
        <div style="width:28px;height:28px;border-radius:999px;background:${on ? BRAND.lavender : BRAND.blush};color:${on ? "#fff" : BRAND.soft};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;line-height:28px;">${on ? "✓" : "·"}</div>
        <div style="margin-top:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;color:${BRAND.soft};">${d}</div>
      </td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;background:${BRAND.cream};border-radius:18px;border:1px solid ${BRAND.border};">
    <tr><td style="padding:14px 12px 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;font-weight:700;color:${BRAND.lavenderDeep};">
      🔥 বর্তমান ধারাবাহিকতা: ${filled}
    </td></tr>
    <tr><td style="padding:4px 8px 14px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>
    </td></tr>
  </table>`;
}

function ctaButtonHtml(url: string, label: string) {
  return `<p style="margin:18px 0 0;text-align:center;">
    <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 26px;border-radius:16px;background:${BRAND.lavender};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;font-weight:800;color:#ffffff;text-decoration:none;letter-spacing:0.02em;">
      ${escapeHtml(label)}
    </a>
  </p>`;
}

export function taskReminderEmail(opts: {
  taskTitle: string;
  startMinutes: number;
  firstFive?: string | null;
  tags?: string[];
  quote?: DayQuote | null;
  diaryUrl?: string | null;
  isFrog?: boolean;
  mood?: string | null;
  firstName?: string;
  personalized?: PersonalizedCopy | null;
  dayTasks?: Array<{ title: string; completed: boolean; isFrog: boolean }>;
}) {
  const { subjectLine, headline } = displayTitle(opts.taskTitle);
  const short =
    subjectLine.length > 40 ? subjectLine.slice(0, 37) + "…" : subjectLine;
  const tone = subjectHint(opts.taskTitle);
  const who = opts.firstName || "Arin";
  const copy = opts.personalized;
  const subject = copy?.subject || tone.subject(short);
  const greeting = copy?.greeting || tone.greeting;
  const hook = copy?.hook || tone.hook;
  const cta = copy?.cta || tone.cta;
  const bangla = copy?.banglaLine;
  const buttonLabel = copy?.buttonLabel || "আজকের পেজ খুলুন";
  const question = copy?.question;
  const clock = formatClock(opts.startMinutes);
  const openTasks = (opts.dayTasks || []).filter((t) => !t.completed);
  const diaryUrl =
    opts.diaryUrl ||
    process.env.DIARY_APP_URL ||
    "https://arins-study-diary.vercel.app";
  const todayUrl = `${diaryUrl.replace(/\/+$/, "")}/today`;
  const moodLine =
    opts.mood === "tired"
      ? "Energy note: go gentle — tiny first step is enough."
      : opts.mood === "sharp"
        ? "Energy note: you're sharp today — use it on the Frog."
        : null;
  const tags = (opts.tags ?? []).filter(Boolean);
  const tagHtml = tags.length
    ? tags
        .map(
          (t) =>
            `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;background:${BRAND.blush};color:${BRAND.lavenderDeep};font-size:11px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-weight:600;letter-spacing:0.02em;">${escapeHtml(t)}</span>`,
        )
        .join("")
    : "";

  const quoteText = opts.quote
    ? `\nToday’s quote:\n“${opts.quote.text}”\n— ${opts.quote.source}\n${opts.quote.action}\n`
    : "";

  const text = `${greeting}

${hook}
${bangla ? `\n${bangla}\n` : ""}
In about 15 minutes: ${opts.taskTitle}
Starts ~ ${clock}
${tags.length ? tags.map((t) => "#" + t).join(" ") + "\n" : ""}${
    opts.firstFive ? `\nTiny first step: ${opts.firstFive}\n` : ""
  }${quoteText}
${opts.isFrog ? "This is today's Frog.\n" : ""}${moodLine ? moodLine + "\n" : ""}
${cta}

Open Today: ${todayUrl}

— your Study Diary`;

  const html = wrap(
    `
    ${ctaButtonHtml(todayUrl, buttonLabel)}
    ${pipHeroHtml({
      diaryUrl,
      size: 104,
      mood: opts.isFrog ? "work" : "wave",
    })}
    <p style="margin:0 0 8px;font-size:15px;color:${BRAND.muted};text-align:center;">${escapeHtml(greeting)}</p>
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;font-weight:700;color:${BRAND.ink};text-align:center;">
      ${escapeHtml(bangla || hook)}
    </h1>
    ${
      bangla
        ? `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:${BRAND.muted};text-align:center;">${escapeHtml(hook)}</p>`
        : ""
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.cream};border-radius:20px;border:1px solid ${BRAND.border};">
      <tr>
        <td style="padding:18px 18px 14px;">
          <p style="margin:0 0 4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.lavender};">
            ${opts.isFrog ? "Frog · 15 min" : "Up next · 15 min"}
          </p>
          <p style="margin:0 0 8px;font-size:17px;font-weight:700;color:${BRAND.ink};">
            ${escapeHtml(headline)}
          </p>
          <p style="margin:0 0 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;color:${BRAND.muted};">
            ~ <strong style="color:${BRAND.lavenderDeep};">${clock}</strong>
            &nbsp;·&nbsp; ${escapeHtml(who)}
          </p>
          ${tagHtml ? `<div style="margin-top:4px;">${tagHtml}</div>` : ""}
        </td>
      </tr>
    </table>
    ${
      opts.firstFive
        ? `<p style="margin:16px 0 0;padding:14px 16px;background:${BRAND.blush};border-radius:16px;font-size:15px;line-height:1.45;color:${BRAND.ink};">
            <span style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND.lavender};display:block;margin-bottom:6px;">Tiny first step</span>
            ${escapeHtml(opts.firstFive)}
          </p>`
        : ""
    }
    ${
      moodLine
        ? `<p style="margin:14px 0 0;font-size:14px;color:${BRAND.lavenderDeep};">${escapeHtml(moodLine)}</p>`
        : ""
    }
    ${
      openTasks.length > 1
        ? `<p style="margin:16px 0 0;text-align:left;font-size:13px;color:${BRAND.muted};">আজকের বাকি: ${escapeHtml(
            openTasks
              .slice(0, 4)
              .map((t) => t.title)
              .join(" · "),
          )}</p>`
        : ""
    }
    ${
      question
        ? `<p style="margin:16px 0 0;padding:14px 16px;background:${BRAND.blush};border-radius:16px;font-size:16px;line-height:1.45;color:${BRAND.lavenderDeep};font-weight:700;text-align:center;">${escapeHtml(question)}</p>`
        : ""
    }
    <p style="margin:18px 0 0;font-size:15px;line-height:1.5;color:${BRAND.ink};text-align:center;">
      ${escapeHtml(cta)}
    </p>
    ${ctaButtonHtml(todayUrl, buttonLabel)}
  `,
    "Study Diary · Duolingo soft, Frog edition",
  );

  return { subject, text, html };
}

/** 11pm BD evening wrap / midday check-in — Frog + task list + AI copy. */
export function nightlyDigestEmail(opts: {
  planDate: string;
  firstName: string;
  tasks: Array<{
    title: string;
    completed: boolean;
    isFrog: boolean;
    tags?: string[];
  }>;
  streak?: number;
  personalized?: PersonalizedCopy | null;
  diaryUrl?: string | null;
  variant?: "nightly" | "midday" | "soft_warn";
  dayScore?: number | null;
  lowCompletionPenalty?: {
    penalty: number;
    minTasks: number;
    completed: number;
  } | null;
}) {
  const who = opts.firstName;
  const copy = opts.personalized;
  const done = opts.tasks.filter((t) => t.completed).length;
  const total = opts.tasks.length;
  const frog = opts.tasks.find((t) => t.isFrog);
  const penalty = opts.lowCompletionPenalty;
  const softWarn = opts.variant === "soft_warn";
  // 9pm soft warn / −50 wrap → cry; full clear → cheer; midday → work; else sleep
  const pipMood: PipMailMood = softWarn || Boolean(penalty)
    ? "sad"
    : done === total && total > 0
      ? "cheer"
      : opts.variant === "midday"
        ? "work"
        : "sleep";
  const subject =
    copy?.subject ||
    (softWarn
      ? `${who}, Pip’s a little teary — ${penalty?.minTasks ?? 3}+ ✓ before 11?`
      : penalty
        ? `${who}, soft wrap — −${penalty.penalty} for under ${penalty.minTasks} ✓`
        : done === total && total > 0
          ? `${who}, full clear tonight ✨`
          : `Tonight's wrap · ${done}/${total} done`);
  const greeting = copy?.greeting || `Hey ${who},`;
  const hook =
    copy?.hook ||
    (softWarn
      ? "Pip checked the list and got a little emotional. A few more ✓ before 11pm keeps the −50 away."
      : "Eleven o'clock soft check-in. Here's how today's list looks before you sleep.");
  const cta =
    copy?.cta ||
    (softWarn
      ? "One tiny task still counts. Open Today and finish what you can — Pip believes in you."
      : "If something slipped, tomorrow can carry it. I'm still rooting for you.");
  const bangla = copy?.banglaLine;
  const buttonLabel =
    copy?.buttonLabel ||
    (opts.variant === "midday"
      ? "আজকের পেজ"
      : softWarn
        ? "আজকের লিস্ট"
        : "কালকের প্ল্যান");
  const question = copy?.question;
  const diaryUrl = (
    opts.diaryUrl ||
    process.env.DIARY_APP_URL ||
    "https://arins-study-diary.vercel.app"
  ).replace(/\/+$/, "");
  const todayUrl = `${diaryUrl}/today`;
  const tomorrowUrl = `${diaryUrl}/tomorrow`;
  const primaryUrl =
    opts.variant === "midday" || softWarn ? todayUrl : tomorrowUrl;
  const eyebrow =
    opts.variant === "midday"
      ? "Midday check-in · 4:00 PM"
      : softWarn
        ? "Soft warning · 9:00 PM"
        : "Evening wrap · 11:00 PM";
  const penaltyLine = softWarn
    ? `Still under ${penalty?.minTasks ?? 3} ✓ (${done} done) — finish a couple before 11pm to skip the −${penalty?.penalty ?? 50} pts.`
    : penalty
      ? `Point note: only ${penalty.completed} task(s) done — −${penalty.penalty} pts tonight (need ${penalty.minTasks}+). Tomorrow is a fresh start 💜`
      : null;
  const scoreLine =
    opts.dayScore != null
      ? `Day score locked: ${Math.round(opts.dayScore)} pts`
      : null;

  const listText = opts.tasks
    .map(
      (t) =>
        `${t.completed ? "✓" : "○"} ${t.isFrog ? "🐸 " : ""}${t.title}`,
    )
    .join("\n");

  const text = `${greeting}

${bangla || hook}
${bangla ? `\n${hook}\n` : ""}
${opts.planDate} · ${done}/${total} done${
    opts.streak ? ` · streak ${opts.streak}` : ""
  }
Frog: ${frog?.title ?? "(none marked)"} ${
    frog ? (frog.completed ? "✓" : "○") : ""
  }
${scoreLine ? `\n${scoreLine}\n` : ""}${penaltyLine ? `\n${penaltyLine}\n` : ""}
${listText || "(no plan locked today)"}

${cta}

${question ? `\n${question}\n` : ""}
${buttonLabel}: ${primaryUrl}

— Frog · Study Diary`;

  const rows = opts.tasks.length
    ? opts.tasks
        .map((t) => {
          const mark = t.completed ? "✓" : "○";
          const bg = t.isFrog ? BRAND.blush : BRAND.cream;
          return `<tr><td style="padding:0 0 8px;">
            <table width="100%" style="background:${bg};border-radius:14px;border:1px solid ${BRAND.border};"><tr>
              <td style="padding:12px 14px;width:28px;font-size:16px;color:${t.completed ? "#6a8f5a" : BRAND.soft};">${mark}</td>
              <td style="padding:12px 14px 12px 0;">
                ${
                  t.isFrog
                    ? `<span style="display:inline-block;margin-bottom:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.lavender};">Frog</span><br/>`
                    : ""
                }
                <span style="font-size:15px;font-weight:700;color:${BRAND.ink};">${escapeHtml(t.title)}</span>
              </td>
            </tr></table>
          </td></tr>`;
        })
        .join("")
    : `<tr><td style="padding:12px;font-size:14px;color:${BRAND.muted};">No plan was locked for this day.</td></tr>`;

  const html = wrap(
    `
    ${ctaButtonHtml(primaryUrl, buttonLabel)}
    <p style="margin:16px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${BRAND.lavender};text-align:center;">${escapeHtml(eyebrow)}</p>
    ${pipHeroHtml({
      diaryUrl: opts.diaryUrl,
      size: 104,
      mood: pipMood,
    })}
    <p style="margin:0 0 8px;font-size:15px;color:${BRAND.muted};text-align:center;">${escapeHtml(greeting)}</p>
    <h1 style="margin:0 0 10px;font-size:26px;line-height:1.25;color:${BRAND.ink};text-align:center;">
      ${escapeHtml(
        bangla ||
          (softWarn
            ? "Pip একটু কাঁদছে…"
            : done === total && total > 0
              ? "আজ পুরো লিস্ট শেষ!"
              : "আজকের লিস্ট কেমন গেল?"),
      )}
    </h1>
    <p style="margin:0 0 8px;font-size:15px;line-height:1.5;color:${BRAND.muted};text-align:center;">${escapeHtml(hook)}</p>
    ${streakStripHtml(opts.streak)}
    <p style="margin:0 0 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;color:${BRAND.muted};text-align:center;">
      ${escapeHtml(opts.planDate)} · <strong style="color:${BRAND.lavenderDeep};">${done}/${total}</strong>
      ${
        opts.dayScore != null
          ? ` · <strong style="color:${BRAND.lavenderDeep};">${Math.round(opts.dayScore)} pts</strong>`
          : ""
      }
    </p>
    ${
      penaltyLine
        ? `<p style="margin:0 0 12px;padding:12px 14px;background:#fff4f0;border-radius:14px;border:1px solid #f0c4b8;font-size:14px;line-height:1.45;color:${BRAND.ink};text-align:center;">${escapeHtml(penaltyLine)}</p>`
        : ""
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
    ${
      question
        ? `<p style="margin:16px 0 0;padding:14px 16px;background:${BRAND.blush};border-radius:16px;font-size:16px;line-height:1.45;color:${BRAND.lavenderDeep};font-weight:700;text-align:center;">${escapeHtml(question)}</p>`
        : ""
    }
    <p style="margin:16px 0 0;font-size:15px;line-height:1.5;color:${BRAND.ink};text-align:center;">${escapeHtml(cta)}</p>
    ${ctaButtonHtml(primaryUrl, buttonLabel)}
  `,
    "Study Diary · Duo strategy, Frog edition",
  );

  return { subject, text, html };
}

/** Fired when every task on the day plan is done. */
export function dayCompleteEmail(opts: {
  planDate: string;
  firstName: string;
  pointsEarned: number;
  frogTitle?: string | null;
  taskTitles: string[];
  personalized?: PersonalizedCopy | null;
  diaryUrl?: string | null;
}) {
  const who = opts.firstName;
  const copy = opts.personalized;
  const subject =
    copy?.subject || `${who}, you cleared the whole list ✨`;
  const greeting = copy?.greeting || `Hey ${who},`;
  const hook =
    copy?.hook ||
    "Every box ticked. Frog included. That's a Study Star day.";
  const cta =
    copy?.cta ||
    "Stretch once, drink water, and peek at tomorrow while the win still feels warm.";
  const bangla = copy?.banglaLine;
  const buttonLabel = copy?.buttonLabel || "রিওয়ার্ডস দেখুন";
  const question = copy?.question;
  const diaryUrl = (
    opts.diaryUrl ||
    process.env.DIARY_APP_URL ||
    "https://arins-study-diary.vercel.app"
  ).replace(/\/+$/, "");
  const rewardsUrl = `${diaryUrl}/rewards`;
  const list = opts.taskTitles.map((t) => `✓ ${t}`).join("\n");

  const text = `${greeting}

${bangla || hook}
${bangla ? `\n${hook}\n` : ""}
${opts.planDate} · Study Star
${opts.frogTitle ? `Frog: ${opts.frogTitle}\n` : ""}${opts.pointsEarned ? `Points today: ${opts.pointsEarned}\n` : ""}
${list}
${question ? `\n${question}\n` : ""}
${cta}

${buttonLabel}: ${rewardsUrl}

— Frog · Study Diary`;

  const html = wrap(
    `
    ${ctaButtonHtml(rewardsUrl, buttonLabel)}
    ${pipHeroHtml({ diaryUrl, size: 112, mood: "cheer" })}
    <p style="margin:0 0 8px;font-size:15px;color:${BRAND.muted};text-align:center;">${escapeHtml(greeting)}</p>
    <h1 style="margin:0 0 10px;font-size:28px;line-height:1.2;color:${BRAND.ink};text-align:center;">
      ${escapeHtml(bangla || `Congrats, ${who}`)}
    </h1>
    <p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:${BRAND.muted};text-align:center;">${escapeHtml(hook)}</p>
    ${
      question
        ? `<p style="margin:0 0 14px;padding:14px 16px;background:${BRAND.blush};border-radius:16px;font-size:16px;line-height:1.45;color:${BRAND.lavenderDeep};font-weight:700;text-align:center;">${escapeHtml(question)}</p>`
        : ""
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#f3eaf8,#fff8f2);border-radius:18px;border:1px solid ${BRAND.border};">
      <tr><td style="padding:16px;text-align:center;">
        <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${BRAND.lavender};">${escapeHtml(opts.planDate)}</p>
        ${
          opts.frogTitle
            ? `<p style="margin:10px 0 0;font-size:15px;color:${BRAND.ink};"><strong>Frog</strong> · ${escapeHtml(opts.frogTitle)}</p>`
            : ""
        }
        ${
          opts.pointsEarned
            ? `<p style="margin:8px 0 0;font-size:22px;font-weight:800;color:${BRAND.lavenderDeep};">+${opts.pointsEarned} pts</p>`
            : ""
        }
      </td></tr>
    </table>
    <p style="margin:16px 0 0;font-size:15px;line-height:1.5;color:${BRAND.ink};text-align:center;">${escapeHtml(cta)}</p>
    ${ctaButtonHtml(rewardsUrl, buttonLabel)}
  `,
    "Study Diary · Study Star, Duo-soft",
  );

  return { subject, text, html };
}

export function datePlanEmail(opts: {
  choice: string;
  pointsSpent: number;
  activity: string;
  whenText: string;
  place?: string | null;
  note?: string | null;
}) {
  const subject = `Date plan · ${opts.activity}`;
  const text = `Hey Emon —

Arin claimed an extra study date (${opts.pointsSpent} pts).

Activity: ${opts.activity}
When: ${opts.whenText}
Place: ${opts.place || "(tbd)"}
Note: ${opts.note || "(none)"}

— Arin's Study Diary`;

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Extra date claimed
    </p>
    <h1 style="margin:0 0 8px;font-size:26px;color:${BRAND.ink};">${escapeHtml(opts.activity)}</h1>
    <p style="margin:0 0 18px;font-size:15px;color:${BRAND.muted};">
      ${opts.pointsSpent} pts · plan the vibe together.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;color:${BRAND.ink};">
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};color:${BRAND.soft};">When</td>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};text-align:right;font-weight:700;">${escapeHtml(opts.whenText)}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};color:${BRAND.soft};">Place</td>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};text-align:right;font-weight:700;">${escapeHtml(opts.place || "tbd")}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;color:${BRAND.soft};">Note</td>
        <td style="padding:12px 0;text-align:right;">${escapeHtml(opts.note || "—")}</td>
      </tr>
    </table>
  `);

  return { subject, text, html };
}

/** Sent to Arin when she locks tomorrow — confirms 15-min nudges are armed. */
export function planArmedEmail(opts: {
  planDate: string;
  tasks: Array<{ title: string; tags: string[]; isFrog: boolean }>;
  reminderLines: Array<{ title: string; remindClock: string; startClock: string }>;
  quote: DayQuote;
}) {
  const subject = `You’re set · nudges armed for ${opts.planDate}`;
  const scheduleText = opts.reminderLines
    .map((r) => `• ${r.title}\n  mail ~ ${r.remindClock} (starts ${r.startClock})`)
    .join("\n");
  const text = `Hey Arin —

Your plan for ${opts.planDate} is locked. I’ll email you ~15 minutes before each timed block — soft Duolingo energy, study edition.

Schedule:
${scheduleText || "(no clock times found in titles — add times like “Math 3:00 to 5:20” so I can nudge you)"}

Today’s quote for that day:
“${opts.quote.text}”
— ${opts.quote.source}
${opts.quote.action}

Go gently. You’ve got this.

— your Study Diary`;

  const scheduleHtml = opts.reminderLines.length
    ? opts.reminderLines
        .map(
          (r) =>
            `<tr><td style="padding:0 0 8px;">
              <table width="100%" style="background:${BRAND.cream};border-radius:14px;border:1px solid ${BRAND.border};"><tr><td style="padding:12px 14px;">
                <p style="margin:0;font-size:15px;font-weight:700;color:${BRAND.ink};">${escapeHtml(r.title)}</p>
                <p style="margin:6px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13px;color:${BRAND.muted};">
                  Mail around <strong style="color:${BRAND.lavenderDeep};">${r.remindClock}</strong>
                  · starts ${r.startClock}
                </p>
              </td></tr></table>
            </td></tr>`,
        )
        .join("")
    : `<tr><td style="padding:12px;font-size:14px;color:${BRAND.muted};">Add times in titles (e.g. Math 3:00 to 5:20) so reminders can fire.</td></tr>`;

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Plan locked
    </p>
    <h1 style="margin:0 0 10px;font-size:26px;color:${BRAND.ink};">Nudges armed for ${escapeHtml(opts.planDate)}</h1>
    <p style="margin:0 0 18px;font-size:16px;line-height:1.5;color:${BRAND.muted};">
      I’ll ping you <strong>15 minutes before</strong> each timed task — cute, not nagging.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${scheduleHtml}</table>
    ${quoteBlockHtml(opts.quote)}
    <p style="margin:20px 0 0;font-size:15px;color:${BRAND.ink};">Sleep well. Tomorrow-you is already proud.</p>
  `);

  return { subject, text, html };
}

export function planConfirmedEmail(opts: {
  planDate: string;
  tasks: Array<{
    title: string;
    tags: string[];
    isFrog: boolean;
    firstFiveMinutes?: string | null;
  }>;
}) {
  const frog = opts.tasks.find((t) => t.isFrog);
  const lines = opts.tasks
    .map(
      (t, i) =>
        `${i + 1}. ${t.isFrog ? "🐸 " : ""}${t.title}${
          t.tags.length ? ` [${t.tags.join(", ")}]` : ""
        }`,
    )
    .join("\n");

  const subject = `Arin locked tomorrow · ${opts.planDate} (${opts.tasks.length} tasks)`;
  const text = `Hey Emon —

Arin just confirmed her study plan for ${opts.planDate}.

Frog: ${frog?.title ?? "(none marked)"}

Checklist:
${lines}

Open the diary when you want to cheer her on.

— Arin's Study Diary`;

  const listHtml = opts.tasks
    .map(
      (t) =>
        `<tr><td style="padding:0 0 10px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${
            t.isFrog ? BRAND.blush : BRAND.cream
          };border-radius:14px;border:1px solid ${BRAND.border};">
            <tr><td style="padding:12px 14px;font-family:Georgia,'Times New Roman',serif;color:${BRAND.ink};">
              ${
                t.isFrog
                  ? `<span style="display:inline-block;margin-bottom:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.lavender};">Frog of the day</span><br/>`
                  : ""
              }
              <span style="font-size:15px;font-weight:700;">${escapeHtml(t.title)}</span>
              ${
                t.tags.length
                  ? `<div style="margin-top:6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;color:${BRAND.soft};">${escapeHtml(
                      t.tags.join(" · "),
                    )}</div>`
                  : ""
              }
            </td></tr>
          </table>
        </td></tr>`,
    )
    .join("");

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Plan update
    </p>
    <h1 style="margin:0 0 8px;font-size:26px;color:${BRAND.ink};">Arin confirmed ${escapeHtml(
      opts.planDate,
    )}</h1>
    <p style="margin:0 0 18px;font-size:15px;color:${BRAND.muted};">
      ${opts.tasks.length} tasks locked · Frog is ready.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${listHtml}</table>
  `);

  return { subject, text, html };
}

const CLAIM_LABELS: Record<string, string> = {
  date_with_emon: "Extra date with Emon",
  date_tour_arin: "Travel date with Arin",
  date_room_arin: "Room date with Arin",
  date_with_arin: "Full intimate date with Arin",
  chocolate: "Chocolate",
  outfit: "Outfit",
  cash: "Cash withdraw",
  makeup: "Makeup",
  personal_gift: "Personal gift",
};

/** Notify Emon when anyone spends points on a reward / withdraw. */
export function claimNotifyEmonEmail(opts: {
  claimerName?: string;
  claimerRole?: string;
  choice: string;
  pointsSpent: number;
  balanceAfter: number;
  note?: string | null;
  tkAmount?: number | null;
  paymentMethod?: string | null;
  paymentNumber?: string | null;
  datePlan?: {
    activity: string;
    whenText: string;
    place?: string | null;
  } | null;
  diaryUrl?: string | null;
}) {
  const label = CLAIM_LABELS[opts.choice] || opts.choice;
  const who = opts.claimerName || "Arin";
  const adminUrl = `${(opts.diaryUrl || process.env.DIARY_APP_URL || "https://arins-study-diary.vercel.app").replace(/\/+$/, "")}/emon`;
  const subject =
    opts.choice === "cash"
      ? `Withdraw · ${opts.tkAmount ?? opts.pointsSpent} Tk from ${who}`
      : `Claim · ${label} (−${opts.pointsSpent} pts) · ${who}`;

  const text = `Hey Emon —

${who} just claimed: ${label}
Points spent: ${opts.pointsSpent}
Balance after: ${opts.balanceAfter}
${opts.tkAmount ? `Cash: ${opts.tkAmount} Tk via ${opts.paymentMethod || "—"} ${opts.paymentNumber || ""}\n` : ""}${opts.note ? `Note: ${opts.note}\n` : ""}${
    opts.datePlan
      ? `Date plan: ${opts.datePlan.activity} · ${opts.datePlan.whenText}${opts.datePlan.place ? ` · ${opts.datePlan.place}` : ""}\n`
      : ""
  }
Open admin: ${adminUrl}

— Arin's Study Diary`;

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Reward claim · ${escapeHtml(who)}
    </p>
    <h1 style="margin:0 0 8px;font-size:26px;color:${BRAND.ink};">${escapeHtml(label)}</h1>
    <p style="margin:0 0 18px;font-size:15px;color:${BRAND.muted};">
      −${opts.pointsSpent} pts · balance ${opts.balanceAfter}
    </p>
    ${
      opts.note
        ? `<p style="margin:0 0 12px;font-size:14px;color:${BRAND.ink};"><strong>Note:</strong> ${escapeHtml(opts.note)}</p>`
        : ""
    }
    ${
      opts.tkAmount
        ? `<p style="margin:0 0 12px;font-size:14px;color:${BRAND.ink};"><strong>Cash:</strong> ${opts.tkAmount} Tk · ${escapeHtml(
            (opts.paymentMethod || "—").toUpperCase(),
          )} ${escapeHtml(opts.paymentNumber || "")}</p>`
        : ""
    }
    ${
      opts.datePlan
        ? `<p style="margin:0 0 12px;font-size:14px;color:${BRAND.ink};"><strong>Plan:</strong> ${escapeHtml(
            opts.datePlan.activity,
          )} · ${escapeHtml(opts.datePlan.whenText)}${
            opts.datePlan.place
              ? ` · ${escapeHtml(opts.datePlan.place)}`
              : ""
          }</p>`
        : ""
    }
    <p style="margin:18px 0 0;text-align:center;">
      <a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:${BRAND.lavender};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
        Open admin portal
      </a>
    </p>
  `);

  return { subject, text, html };
}

/** Confirm to the claimer (usually Arin) that the spend was recorded. */
export function claimConfirmArinEmail(opts: {
  claimerName?: string;
  choice: string;
  pointsSpent: number;
  balanceAfter: number;
  note?: string | null;
  tkAmount?: number | null;
  diaryUrl?: string | null;
}) {
  const label = CLAIM_LABELS[opts.choice] || opts.choice;
  const who = opts.claimerName || "Arin";
  const rewardsUrl = `${(opts.diaryUrl || process.env.DIARY_APP_URL || "https://arins-study-diary.vercel.app").replace(/\/+$/, "")}/rewards`;
  const subject = `Claimed · ${label}`;
  const text = `Hey ${who} —

Your claim is in: ${label}
Points spent: ${opts.pointsSpent}
Balance left: ${opts.balanceAfter}
${opts.note ? `Details: ${opts.note}\n` : ""}${opts.tkAmount ? `Cash request: ${opts.tkAmount} Tk\n` : ""}
Emon got a note too — he'll take care of it.

Open Rewards: ${rewardsUrl}

— your Study Diary`;

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Claim confirmed
    </p>
    <h1 style="margin:0 0 8px;font-size:26px;color:${BRAND.ink};">${escapeHtml(label)}</h1>
    <p style="margin:0 0 18px;font-size:15px;color:${BRAND.muted};">
      −${opts.pointsSpent} pts · you have ${opts.balanceAfter} left. Emon has been notified.
    </p>
    ${
      opts.note
        ? `<p style="margin:0 0 12px;font-size:14px;color:${BRAND.ink};">${escapeHtml(opts.note)}</p>`
        : ""
    }
    <p style="margin:18px 0 0;text-align:center;">
      <a href="${escapeHtml(rewardsUrl)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:${BRAND.lavender};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
        Open Rewards
      </a>
    </p>
  `);

  return { subject, text, html };
}

export function withdrawRequestEmail(opts: {
  amountTk: number;
  pointsSpent: number;
  note?: string | null;
  paymentMethod?: string | null;
  paymentNumber?: string | null;
  balanceAfter: number;
}) {
  const methodLabel = (opts.paymentMethod || "—").toUpperCase();
  const subject = `Withdraw · ${opts.amountTk} Tk from Arin`;
  const text = `Hey Emon —

Arin requested a cash withdraw from her study points.

Amount: ${opts.amountTk} Tk (${opts.pointsSpent} points)
Payment: ${opts.paymentMethod || "—"} ${opts.paymentNumber || ""}
Note / preference: ${opts.note || "(none)"}
Balance after: ${opts.balanceAfter} pts

Please fulfill when you can (bKash / Rocket).

— Arin's Study Diary`;

  const html = wrap(`
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};">
      Cash withdraw
    </p>
    <h1 style="margin:0 0 8px;font-size:32px;color:${BRAND.ink};">${opts.amountTk} Tk</h1>
    <p style="margin:0 0 18px;font-size:15px;color:${BRAND.muted};">
      Arin spent ${opts.pointsSpent} study points. Send when you can.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;color:${BRAND.ink};">
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};color:${BRAND.soft};">Method</td>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};text-align:right;font-weight:700;">${escapeHtml(methodLabel)}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};color:${BRAND.soft};">Number</td>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};text-align:right;font-weight:700;">${escapeHtml(
          opts.paymentNumber || "—",
        )}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};color:${BRAND.soft};">Note</td>
        <td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};text-align:right;">${escapeHtml(
          opts.note || "—",
        )}</td>
      </tr>
      <tr>
        <td style="padding:12px 0;color:${BRAND.soft};">Balance left</td>
        <td style="padding:12px 0;text-align:right;font-weight:700;">${opts.balanceAfter} pts</td>
      </tr>
    </table>
  `);

  return { subject, text, html };
}

/** Soft love-note email when Arin ↔ Emon sends encouragement. */
export function encouragementNoteEmail(opts: {
  fromName: string;
  toName: string;
  body: string;
  diaryUrl?: string;
}) {
  const short =
    opts.body.length > 48 ? `${opts.body.slice(0, 45).trim()}…` : opts.body;
  const subject = `A note from ${opts.fromName} · “${short}”`;
  const text = `Hey ${opts.toName},

${opts.fromName} left you a note in your Study Diary:

“${opts.body}”

Open Together → Notes to reply.
${opts.diaryUrl ? opts.diaryUrl : ""}

— Study Diary · Arin & Emon`;

  const url = opts.diaryUrl || "https://arins-study-diary.vercel.app/together?tab=notes";
  const html = wrap(
    `
    <p style="margin:0 0 6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.lavender};">
      For you
    </p>
    <h1 style="margin:0 0 10px;font-size:28px;line-height:1.25;color:${BRAND.lavenderDeep};">
      ${escapeHtml(opts.fromName)} wrote you a note
    </h1>
    <p style="margin:0 0 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.55;color:${BRAND.muted};">
      Hey ${escapeHtml(opts.toName)} — a little encouragement, just for you.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
      <tr>
        <td style="padding:22px 22px;background:${BRAND.blush};border-radius:20px;border:1px solid ${BRAND.border};">
          <p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:20px;line-height:1.45;font-style:italic;color:${BRAND.ink};">
            “${escapeHtml(opts.body)}”
          </p>
          <p style="margin:14px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:12px;font-weight:600;color:${BRAND.lavender};">
            — ${escapeHtml(opts.fromName)}
          </p>
        </td>
      </tr>
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0">
      <tr>
        <td style="border-radius:999px;background:${BRAND.lavenderDeep};">
          <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
            Reply in Study Diary
          </a>
        </td>
      </tr>
    </table>
  `,
    "Study Diary · Arin & Emon · notes that keep you both going",
  );

  return { subject, text, html };
}

/** Gentle “plan tomorrow?” — once per evening, never spammy. */
export function planConfirmNudgeEmail(opts: {
  firstName: string;
  partnerName: string;
  forPartner?: boolean;
  diaryUrl?: string | null;
}) {
  const url = `${diaryBaseUrl(opts.diaryUrl)}/tomorrow`;
  const subject = opts.forPartner
    ? `Pip’s teary — ${opts.firstName} hasn’t locked tomorrow yet`
    : `${opts.firstName}, Pip got emotional… lock tomorrow?`;
  const text = opts.forPartner
    ? `Hey ${opts.partnerName},

Pip’s a little teary — ${opts.firstName} hasn’t locked tomorrow’s plan yet. One gentle cheer in Notes goes a long way — no nagging, just love.

Open Together → Notes: ${diaryBaseUrl(opts.diaryUrl)}/together?tab=notes

— Study Diary`
    : `Hey ${opts.firstName},

Pip checked tomorrow and got a little emotional — the plan isn’t locked yet. Two quiet minutes on Plan Tomorrow and you’re set. Pip will smile again.

${url}

— Study Diary · with love from Pip`;

  const html = wrap(
    opts.forPartner
      ? `
    ${pipHeroHtml({ diaryUrl: opts.diaryUrl, size: 96, mood: "love" })}
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.lavender};text-align:center;">Soft nudge</p>
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:${BRAND.lavenderDeep};text-align:center;">${escapeHtml(opts.firstName)} hasn’t locked tomorrow</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:${BRAND.muted};text-align:center;">Pip’s a little teary. One kind note beats a dozen reminders — only if you both opted in.</p>
    <p style="text-align:center;"><a href="${escapeHtml(`${diaryBaseUrl(opts.diaryUrl)}/together?tab=notes`)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:${BRAND.lavenderDeep};color:#fff;font-weight:700;text-decoration:none;">Cheer them in Notes</a></p>
  `
      : `
    ${pipHeroHtml({ diaryUrl: opts.diaryUrl, size: 104, mood: "sad" })}
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.lavender};text-align:center;">Pip needs you</p>
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:${BRAND.lavenderDeep};text-align:center;">কালকের প্ল্যান লক করো?</h1>
    <p style="margin:0 0 8px;font-size:15px;line-height:1.55;color:${BRAND.muted};text-align:center;">Hey ${escapeHtml(opts.firstName)} — Pip checked tomorrow and got emotional. A confirmed plan tonight makes morning kinder.</p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:${BRAND.lavenderDeep};text-align:center;">Tiny plan beats no plan. Frog first, then you’re done.</p>
    <p style="text-align:center;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:${BRAND.lavenderDeep};color:#fff;font-weight:700;text-decoration:none;">Plan tomorrow</a></p>
  `,
  );
  return { subject, text, html };
}

/** Sunday “Us this week” duo digest. */
export function weekUsDigestEmail(opts: {
  firstName: string;
  weekStart: string;
  lines: string[];
  diaryUrl?: string | null;
}) {
  const url = `${diaryBaseUrl(opts.diaryUrl)}/together?tab=board`;
  const subject = `Us this week · from ${opts.weekStart} · Study Diary`;
  const text = `Hey ${opts.firstName},

Here’s your duo week:

${opts.lines.map((l) => `• ${l}`).join("\n")}

Open Together: ${url}

— Study Diary · Arin & Emon`;
  const html = wrap(`
    <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.lavender};">Us this week</p>
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.25;color:${BRAND.lavenderDeep};">Your duo digest</h1>
    <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:${BRAND.muted};">Week of ${escapeHtml(opts.weekStart)} — a soft look at how you both showed up.</p>
    <ul style="margin:0 0 22px;padding-left:18px;font-size:15px;line-height:1.6;color:${BRAND.ink};">
      ${opts.lines.map((l) => `<li style="margin:0 0 6px;">${escapeHtml(l)}</li>`).join("")}
    </ul>
    <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:${BRAND.lavenderDeep};color:#fff;font-weight:700;text-decoration:none;">Open Together</a>
  `);
  return { subject, text, html };
}

/** Stable pick from a pool by date + role (Duo-style variety without spam). */
function pickDayPartLine(pool: string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return pool[h % pool.length] || pool[0];
}

const MORNING_BN: Record<"arin" | "emon", string[]> = {
  arin: [
    "ঘুম ভেঙ্গেছে পাখি — উঠে একটু পানি খাও, তারপর আজকের Frog দেখে নাও।",
    "শুভ সকাল, মিষ্টি মেয়ে — Pip তোমার Frog-এর পাশে অপেক্ষা করছে।",
    "পাখি ডাকছে, সোনা। আজকের লিস্ট ছোট হলেও শুরুটাই জয়।",
    "ঘুম ভাঙলেই জয় শুরু। আজ শুধু প্রথম পাঁচ মিনিট — বাকিটা পরে।",
    "সোনা উঠেছো? আজকের hardest task একটু দেখে নাও — Froggie first।",
  ],
  emon: [
    "ছেলের ঘুম ভেঙ্গেছে — ব্যাং অপেক্ষা করছে। আজকের Frog খোলো।",
    "শুভ সকাল ভাই — Pip চা খাচ্ছে, তুমি লিস্টে একটা টিক দাও।",
    "উঠেছো তো? আজকের hardest task একটু দেখে নাও — Frog first।",
    "Good morning — soft start. একটা ছোট ব্লক শুরু করলেই দিন বদলে যায়।",
    "ভাই, ঘুম ভাঙলেই জয়। আজ শুধু প্রথম পাঁচ মিনিট।",
  ],
};

const NIGHT_BN: Record<"arin" | "emon", string[]> = {
  arin: [
    "তুমি ঘুমালেই আমার শান্তি লাগে, মিষ্টি মেয়ে।",
    "সোনা, এখন না ঘুমালে আগামীকাল Frog লিস্ট কিভাবে শেষ করবে?",
    "রাত হয়েছে — ফোন নামিয়ে দাও। Pip তোমার ঘুম পাহারা দেবে।",
    "মিষ্টি মেয়ে, আজ যতটুকু হয়েছে তাতেই ভালোবাসা। এখন ঘুম।",
    "ঘুম যাও সোনা — কাল সকালে পাখি আবার ডাকবে।",
  ],
  emon: [
    "তোমার কি একটু সময় হবে ঘুমাতে যাওয়ার?",
    "ভাই, ল্যাপটপ বন্ধ করো — কালকের Frog-এর জন্য শরীর চায় বিশ্রাম।",
    "Good night — Pip lights out. কাল সকালে আবার দেখা।",
    "এখন ঘুমালে কালকের লিস্ট হালকা লাগবে। Soft close, then sleep.",
    "ছেলে, এখন ঘুম — ব্যাং কাল সকালেও থাকবে।",
  ],
};

/**
 * Duo-feel Good Morning (wake) / Good Night (before sleep) — role-aware Bangla.
 */
export function dayPartGreetingEmail(opts: {
  part: "morning" | "night";
  firstName: string;
  role: "arin" | "emon";
  partnerName?: string | null;
  planDate: string;
  frogTitle?: string | null;
  done?: number;
  total?: number;
  tomorrowLocked?: boolean;
  diaryUrl?: string | null;
}) {
  const who = opts.firstName;
  const role = opts.role === "emon" ? "emon" : "arin";
  const partner = opts.partnerName || (role === "arin" ? "Emon" : "Arin");
  const seed = `${opts.planDate}:${opts.part}:${role}`;
  const bangla =
    opts.part === "morning"
      ? pickDayPartLine(MORNING_BN[role], seed)
      : pickDayPartLine(NIGHT_BN[role], seed);

  const morning = opts.part === "morning";
  const mood: PipMailMood = morning ? "wave" : "sleep";
  const diaryUrl = diaryBaseUrl(opts.diaryUrl);
  const ctaUrl = morning ? `${diaryUrl}/today` : `${diaryUrl}/tomorrow`;
  const buttonLabel = morning ? "আজকের পেজ" : "কালকের প্ল্যান";

  const subject = morning
    ? role === "arin"
      ? `${who}, ঘুম ভেঙ্গেছে পাখি ☀️`
      : `${who}, ঘুম ভেঙ্গেছে — ব্যাং অপেক্ষা করছে ☀️`
    : role === "arin"
      ? `${who}, তুমি ঘুমালেই শান্তি লাগে 🌙`
      : `${who}, একটু সময় হবে ঘুমাতে যাওয়ার? 🌙`;

  const eyebrow = morning ? "Good morning · soft wake" : "Good night · soft close";
  const engHook = morning
    ? opts.frogTitle
      ? `Today’s Frog is waiting: ${opts.frogTitle}. One tiny start beats a perfect plan.`
      : "Open Today, pick the smallest block, and give Pip a reason to hop."
    : opts.tomorrowLocked
      ? "Tomorrow’s plan is locked — rest easy. Pip will wake you soft."
      : "Lock a tiny Frog for tomorrow if you can, then lights out. Sleep is part of the streak.";

  const progress =
    opts.total != null && opts.total > 0
      ? `${opts.done ?? 0}/${opts.total} done today`
      : null;

  const text = `Hey ${who},

${bangla}

${engHook}
${opts.frogTitle ? `\nFrog: ${opts.frogTitle}\n` : ""}${
    progress ? `${progress}\n` : ""
  }
${partner} is rooting for you — and so is Frogo.

${buttonLabel}: ${ctaUrl}

— Frogo · Frogoday`;

  const html = wrap(
    `
    ${ctaButtonHtml(ctaUrl, buttonLabel)}
    <p style="margin:16px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.lavender};text-align:center;">${escapeHtml(eyebrow)}</p>
    ${pipHeroHtml({ diaryUrl: opts.diaryUrl, size: 112, mood })}
    <p style="margin:0 0 8px;font-size:15px;color:${BRAND.muted};text-align:center;">Hey ${escapeHtml(who)},</p>
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.35;color:${BRAND.lavenderDeep};text-align:center;">
      ${escapeHtml(bangla)}
    </h1>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:${BRAND.muted};text-align:center;">${escapeHtml(engHook)}</p>
    ${
      opts.frogTitle
        ? `<p style="margin:0 0 12px;padding:12px 14px;background:${BRAND.blush};border-radius:14px;font-size:14px;line-height:1.45;color:${BRAND.ink};text-align:center;"><span style="font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.lavender};display:block;margin-bottom:4px;">Frog</span>${escapeHtml(opts.frogTitle)}</p>`
        : ""
    }
    ${
      progress
        ? `<p style="margin:0 0 8px;font-size:13px;color:${BRAND.muted};text-align:center;">${escapeHtml(progress)}</p>`
        : ""
    }
    <p style="margin:8px 0 0;font-size:14px;line-height:1.5;color:${BRAND.lavenderDeep};text-align:center;">${escapeHtml(partner)} is rooting for you — and so is Frogo.</p>
    ${ctaButtonHtml(ctaUrl, buttonLabel)}
  `,
    morning
      ? "Frogoday · soft wake with Frogo"
      : "Frogoday · soft goodnight with Frogo",
    opts.diaryUrl,
  );

  return { subject, text, html };
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
