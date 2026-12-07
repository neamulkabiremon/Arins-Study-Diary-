import type { RewardChoice, UserRole } from "@/lib/types";

/** Max points per perfect day (all tasks done). */
export const POINTS_PER_PERFECT_DAY = 100;

/** Nightly: fewer than 3 completed tasks (plan had ≥3) → −50 pts. */
export const LOW_COMPLETION_MIN_TASKS = 3;
export const LOW_COMPLETION_PENALTY = 50;

/**
 * Top Emon date tier ≈ one full strong month: 30 × 100 = 3000.
 * Regular girlfriend dates stay separate — this is earned.
 */
export const EXTRA_DATE_COST = 3000;

/** 1 study point = 1 Tk when withdrawing as cash. */
export const CASH_RATE = 1;
export const CASH_MIN_WITHDRAW = 100;

/** Arin's challenge catalog — higher costs so rewards feel earned. */
export const ARIN_TREAT_COST: Record<
  Exclude<
    RewardChoice,
    "cash" | "date_with_arin" | "date_tour_arin" | "date_room_arin"
  >,
  number
> = {
  chocolate: 150,
  makeup: 1000,
  outfit: 2000,
  personal_gift: 1000,
  date_with_emon: EXTRA_DATE_COST,
};

/** Emon's date ladder — study → unlock intimacy tiers with Arin. */
export const EMON_TREAT_COST: Record<
  Extract<
    RewardChoice,
    "date_tour_arin" | "date_room_arin" | "date_with_arin"
  >,
  number
> = {
  date_tour_arin: 1000,
  date_room_arin: 1500,
  date_with_arin: EXTRA_DATE_COST,
};

export const EMON_DATE_TIERS: Array<{
  choice: keyof typeof EMON_TREAT_COST;
  cost: number;
  title: string;
  blurb: string;
  vibe: string;
}> = [
  {
    choice: "date_tour_arin",
    cost: 1000,
    title: "Travel date",
    blurb: "Day out / tour with Arin — travel & fun, no intimacy.",
    vibe: "Explore together",
  },
  {
    choice: "date_room_arin",
    cost: 1500,
    title: "Room date",
    blurb: "Private evening together — close & cozy, everything but sex.",
    vibe: "Private night",
  },
  {
    choice: "date_with_arin",
    cost: EXTRA_DATE_COST,
    title: "Full intimate date",
    blurb: "Full date night with Arin — including sex. Top study reward.",
    vibe: "Top reward",
  },
];

/** @deprecated use ARIN_TREAT_COST — kept for older imports */
export const TREAT_COST = ARIN_TREAT_COST;

export const REWARD_LABELS: Record<RewardChoice, string> = {
  date_with_emon: "Extra date with Emon",
  date_tour_arin: "Travel date with Arin",
  date_room_arin: "Room date with Arin",
  date_with_arin: "Full intimate date with Arin",
  chocolate: "Chocolate",
  outfit: "Outfit",
  cash: "Cash (Tk)",
  makeup: "Makeup",
  personal_gift: "Personal gift",
};

export function treatCost(
  choice: Exclude<RewardChoice, "cash">,
  role: UserRole = "arin",
): number {
  if (role === "emon") {
    const cost = EMON_TREAT_COST[choice as keyof typeof EMON_TREAT_COST];
    if (cost == null) throw new Error("That reward is only for Arin");
    return cost;
  }
  if (
    choice === "date_with_arin" ||
    choice === "date_tour_arin" ||
    choice === "date_room_arin"
  ) {
    throw new Error("That reward is only for Emon");
  }
  return ARIN_TREAT_COST[choice];
}

export function isDateChoice(choice: RewardChoice): boolean {
  return (
    choice === "date_with_emon" ||
    choice === "date_with_arin" ||
    choice === "date_tour_arin" ||
    choice === "date_room_arin"
  );
}

export function dateChoiceForRole(role: UserRole): RewardChoice {
  if (role === "emon") return "date_with_arin";
  return "date_with_emon";
}

export function nextEmonDateTier(balance: number): (typeof EMON_DATE_TIERS)[number] {
  return (
    EMON_DATE_TIERS.find((t) => balance < t.cost) ??
    EMON_DATE_TIERS[EMON_DATE_TIERS.length - 1]!
  );
}
