import { addDays } from "date-fns";
import { fromZonedTime } from "date-fns-tz";
import { DHAKA_TZ, dhakaDateString } from "./dates.js";
import { awards } from "./mongo.js";

/** Consecutive Study Star days ending at today (or yesterday if today not starred yet). */
export async function computeStreak(
  ownerId: string,
  today: string = dhakaDateString(),
): Promise<number> {
  const awardCol = await awards();
  const rows = await awardCol
    .find({
      ownerId,
      studyStar: true,
      awardDate: { $lte: today },
    })
    .project({ awardDate: 1 })
    .sort({ awardDate: -1 })
    .limit(90)
    .toArray();

  const starred = new Set(
    rows.map((r) => r.awardDate as string).filter(Boolean),
  );
  if (starred.size === 0) return 0;

  let cursor = today;
  if (!starred.has(today)) {
    cursor = shiftDhakaDay(today, -1);
  }

  let streak = 0;
  while (starred.has(cursor)) {
    streak += 1;
    cursor = shiftDhakaDay(cursor, -1);
  }
  return streak;
}

function shiftDhakaDay(dateStr: string, delta: number): string {
  const noon = fromZonedTime(`${dateStr}T12:00:00`, DHAKA_TZ);
  return dhakaDateString(addDays(noon, delta));
}
