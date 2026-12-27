import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { requireUser } from "../auth.js";
import { dhakaTomorrowString } from "../dates.js";
import { json } from "../http.js";
import { ObjectId, plans, users } from "../mongo.js";
import { flagsFromUser } from "../feature-flags.js";
import type { StudyTaskDoc } from "../types.js";

const routine = [
  "12:00 AM–12:20 AM · Break",
  "12:20 AM–1:50 AM · Chemistry",
  "2:00 AM–3:00 AM · Talk with Emon / relax",
  "3:00 AM–4:30 AM · Math or Biology",
  "4:30 AM–5:00 AM · Tea break / walk",
  "5:00 AM–6:00 AM · Optional subject or weak chapter",
  "6:00 AM–7:00 AM · English or Bangla",
  "7:00 AM–7:45 AM · ICT practical / short revision",
  "7:45 AM–8:30 AM · Meal and rest",
  "8:30 AM–9:00 AM · Revision and mistake review",
  "9:00 AM–10:00 AM · ICT private lesson",
  "10:00 AM–1:30 PM · Focused study / model test",
  "1:30 PM–2:00 PM · Plan tomorrow and prepare for sleep",
  "2:00 PM–9:00 PM · Sleep",
  "9:00 PM–9:30 PM · Wake up, freshen up and snack",
  "9:30 PM–12:00 AM · Physics concepts and CQ",
];

export function examDay(email: string, date: string) {
  return (
    email.trim().toLowerCase() === "arinmahi765@gmail.com" &&
    date >= "2026-12-19" &&
    date <= "2027-01-04"
  );
}

type Prior = Pick<
  StudyTaskDoc,
  "title" | "tags" | "isFrog" | "firstFiveMinutes"
>;
export function suggest(history: Prior[][], exam: boolean) {
  const counts = new Map<string, { task: Prior; days: number }>();
  for (const day of history) {
    const seen = new Set<string>();
    for (const task of day) {
      const key = task.title
        .replace(
          /^\d{1,2}:\d{2}\s*(?:am|pm)\s*[–—-]\s*\d{1,2}:\d{2}\s*(?:am|pm)\s*[·•:]?\s*/i,
          "",
        )
        .trim()
        .toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = counts.get(key) ?? { task, days: 0 };
      entry.days++;
      counts.set(key, entry);
    }
  }
  const repeated = [...counts.values()]
    .filter((x) => x.days >= 2)
    .sort((a, b) => b.days - a.days);
  const selected: Prior[] = exam
    ? routine.map((title, i) => ({
        title,
        tags: [0, 2, 4, 8, 12, 13, 14].includes(i) ? ["Personal"] : ["HSC"],
        isFrog: i === 15,
        firstFiveMinutes: null,
      }))
    : (repeated.length
        ? repeated
        : [...counts.values()].slice(0, history[0]?.length ?? 0)
      )
        .slice(0, 30)
        .map((x) => x.task);
  const frog = Math.max(
    0,
    selected.findIndex((t) => t.isFrog),
  );
  return selected.map(({ title, tags, firstFiveMinutes }, i) => ({
    clientId: "suggestion-" + i,
    title,
    tags,
    firstFiveMinutes,
    uncertain: false,
    remind:
      exam && !tags.includes("Personal") ? true : exam ? false : undefined,
    isFrog: i === frog,
  }));
}

export async function handleDraft(event: APIGatewayProxyEventV2) {
  const user = await requireUser(event);
  const account = await (await users()).findOne({ _id: new ObjectId(user.id) });
  if (!account || !flagsFromUser(account).diary)
    return json(403, { error: "Diary disabled" }, event);
  const date = dhakaTomorrowString();
  const exam = examDay(account.email, date);
  const history = exam
    ? []
    : await (
        await plans()
      )
        .find({
          ownerId: user.id,
          confirmed: true,
          planDate: { $lt: date },
          "tasks.0": { $exists: true },
        })
        .sort({ planDate: -1 })
        .limit(14)
        .toArray();
  return json(
    200,
    {
      date,
      exam,
      tasks: suggest(
        history
          .map((p) =>
            examDay(account.email, p.planDate)
              ? p.tasks.filter((t) => !routine.includes(t.title))
              : p.tasks,
          )
          .filter((day) => day.length),
        exam,
      ),
    },
    event,
  );
}
