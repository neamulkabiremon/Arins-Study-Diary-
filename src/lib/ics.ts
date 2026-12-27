import { splitBlock } from "./schedule";
import { parseTaskStartMinutes } from "@/lib/task-time";

/** Minimal ICS for today's timed tasks (Google Calendar / Apple Calendar import). */
export function buildDayIcs(
  dateStr: string,
  tasks: Array<{ title: string; isFrog?: boolean }>,
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Study Diary//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const [i, task] of tasks.entries()) {
    const startMin = parseTaskStartMinutes(task.title);
    if (startMin === null) continue;
    const { end } = splitBlock(task.title);
    const until = end
      ? Number(end.slice(0, 2)) * 60 + Number(end.slice(3))
      : startMin + 60;
    const endMin = until <= startMin ? until + 1440 : until;
    const dtStart = toIcsLocal(dateStr, startMin);
    const dtEnd = toIcsLocal(dateStr, endMin);
    const summary = task.title.replace(/[\r\n,;\\]/g, " ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:task-${dateStr}-${i}@diary.local`,
      `DTSTART;TZID=Asia/Dhaka:${dtStart}`,
      `DTEND;TZID=Asia/Dhaka:${dtEnd}`,
      `SUMMARY:${task.isFrog ? "🐸 " : ""}${summary}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function toIcsLocal(dateStr: string, minutes: number): string {
  if (minutes >= 1440) {
    dateStr = new Date(Date.parse(dateStr) + 86400000)
      .toISOString()
      .slice(0, 10);
    minutes %= 1440;
  }
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  const compact = dateStr.replace(/-/g, "");
  return `${compact}T${h}${m}00`;
}
