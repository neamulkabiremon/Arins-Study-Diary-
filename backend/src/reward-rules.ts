export type RewardChoice =
  | "date_with_emon"
  | "date_tour_arin"
  | "date_room_arin"
  | "date_with_arin"
  | "chocolate"
  | "outfit"
  | "cash"
  | "makeup"
  | "personal_gift";

export type UserRole = "arin" | "emon" | "member";

/**
 * Points bank: each day max 100 pts.
 * Emon date ladder: travel 1000 · room 1500 · full intimate 3000.
 * Cash: 1 point = 1 Tk.
 */
export const POINTS_PER_PERFECT_DAY = 100;
export const EXTRA_DATE_COST = 3000;
export const CASH_MIN_WITHDRAW = 100;
export const CASH_RATE = 1;

/** Arin's challenge catalog. */
export const ARIN_TREAT_COST: Partial<Record<RewardChoice, number>> = {
  chocolate: 150,
  makeup: 1000,
  outfit: 2000,
  personal_gift: 1000,
  date_with_emon: EXTRA_DATE_COST,
};

/** Emon's date ladder with Arin. */
export const EMON_TREAT_COST: Partial<Record<RewardChoice, number>> = {
  date_tour_arin: 1000,
  date_room_arin: 1500,
  date_with_arin: EXTRA_DATE_COST,
};

export const TREAT_COST = ARIN_TREAT_COST;

export const EMON_DATE_CHOICES: RewardChoice[] = [
  "date_tour_arin",
  "date_room_arin",
  "date_with_arin",
];

export function monthKeyFromDate(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function isDateChoice(choice: RewardChoice): boolean {
  return (
    choice === "date_with_emon" ||
    choice === "date_with_arin" ||
    choice === "date_tour_arin" ||
    choice === "date_room_arin"
  );
}

export function allowedChoicesForRole(role: UserRole): RewardChoice[] {
  if (role === "emon") return [...EMON_DATE_CHOICES];
  // members share Arin's soft treat catalog (no couple-specific date ladder)
  return [
    "date_with_emon",
    "chocolate",
    "makeup",
    "outfit",
    "personal_gift",
    "cash",
  ].filter((c) => role !== "member" || c !== "date_with_emon") as RewardChoice[];
}

export function costForClaim(
  choice: RewardChoice,
  cashAmount?: number,
  role: UserRole = "arin",
): { ok: true; points: number; tk?: number } | { ok: false; error: string } {
  const allowed = allowedChoicesForRole(role);
  if (!allowed.includes(choice)) {
    return { ok: false, error: "That reward is not available for your account." };
  }

  if (choice === "cash") {
    const amount = cashAmount ?? 0;
    if (!Number.isInteger(amount) || amount < CASH_MIN_WITHDRAW) {
      return {
        ok: false,
        error: `Cash withdraw minimum is ${CASH_MIN_WITHDRAW} points (= ${CASH_MIN_WITHDRAW} Tk).`,
      };
    }
    return { ok: true, points: amount, tk: amount * CASH_RATE };
  }

  const table = role === "emon" ? EMON_TREAT_COST : ARIN_TREAT_COST;
  const cost = table[choice];
  if (cost == null) {
    return { ok: false, error: "Unknown reward." };
  }
  return { ok: true, points: cost };
}
