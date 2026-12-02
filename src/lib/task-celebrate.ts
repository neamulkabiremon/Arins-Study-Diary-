/** Soft Duo-style lines when a task is checked — vibe + psychology (competence + care). */

export type CelebrateMilestone = "frog" | "halfway" | "complete" | null;

export type TaskCelebration = {
  id: string;
  taskTitle: string;
  isFrog: boolean;
  delta: number;
  scoreAfter: number;
  completedCount: number;
  totalCount: number;
  milestone: CelebrateMilestone;
};

function shortTitle(title: string): string {
  const cleaned = title
    .replace(/\d{1,2}:\d{2}\s*[–\-—]\s*\d{1,2}:\d{2}/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned || title.trim();
  return base.length > 32 ? `${base.slice(0, 30)}…` : base;
}

function vibeOf(title: string): string {
  const t = title.toLowerCase();
  if (/\bgym\b|workout|fitness|exercise|জিম/.test(t)) return "gym";
  if (/\bbio\b|biology|জীব|medical/.test(t)) return "bio";
  if (/\bchem\b|chemistry|রসায়ন/.test(t)) return "chem";
  if (/\bphysics\b|পদার্থ/.test(t)) return "physics";
  if (/\bmath\b|maths|গণিত/.test(t)) return "math";
  if (/\bfrench\b|ফরাসি/.test(t)) return "french";
  if (/\blanguage\b|english|bangla|বাংলা/.test(t)) return "language";
  if (/\bwork\b|office|meeting|অফিস/.test(t)) return "work";
  if (/\bread\b|reading|বই/.test(t)) return "reading";
  return "general";
}

const VIBE_LINE: Record<string, string> = {
  gym: "You showed up for your body 💪",
  bio: "Bio block locked — curiosity wins 🧬",
  chem: "Catalyst mode — chem done ⚗️",
  physics: "Inertia lost. You moved ⚡",
  math: "Numbers bowed — nice solve 🔢",
  french: "Bonjour progress — oui 🇫🇷",
  language: "Words love you back ✨",
  work: "Clean focus block — proud 💼",
  reading: "Pages turned — soft win 📖",
  general: "Checked — you're building trust with yourself",
};

export function celebrateMilestone(
  completedCount: number,
  totalCount: number,
  isFrog: boolean,
  justCompleted: boolean,
): CelebrateMilestone {
  if (!justCompleted || totalCount <= 0) return null;
  if (completedCount === totalCount) return "complete";
  if (isFrog) return "frog";
  if (completedCount === Math.ceil(totalCount / 2)) return "halfway";
  return null;
}

export function celebrateHeadline(c: TaskCelebration): string {
  const short = shortTitle(c.taskTitle);
  if (c.milestone === "complete") return "Full plan. You did it ✨";
  if (c.milestone === "frog") return `Frog eaten — ${short} 🐸💕`;
  if (c.milestone === "halfway") return `Halfway there — ${c.completedCount}/${c.totalCount}`;
  return VIBE_LINE[vibeOf(c.taskTitle)] || VIBE_LINE.general!;
}

export function celebrateSubline(c: TaskCelebration): string {
  const short = shortTitle(c.taskTitle);
  if (c.milestone === "complete") {
    return "Every box checked. Soft flex unlocked — rest a little, you earned it.";
  }
  if (c.milestone === "frog") {
    return `${short} done first. The rest of today just got lighter.`;
  }
  if (c.milestone === "halfway") {
    return `${short} ✓ — keep the streak of courage going.`;
  }
  const vibe = vibeOf(c.taskTitle);
  if (vibe === "french") return `${short} ✓ — Frog whispered oui for you.`;
  if (vibe === "gym") return `${short} ✓ — your body will thank you tonight.`;
  if (vibe === "bio") return `${short} ✓ — one chapter closer to the grade you want.`;
  if (vibe === "math") return `${short} ✓ — tiny win, real confidence.`;
  return `${short} ✓ — you're showing up for yourself today.`;
}

export function formatScoreDelta(delta: number): string {
  if (delta > 0) return `+${Math.round(delta * 10) / 10}`;
  if (delta < 0) return `${Math.round(delta * 10) / 10}`;
  return "+0";
}
