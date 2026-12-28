"use client";
import { useEffect,useState } from "react";
import { formatDhakaLong } from "@/lib/dates";
import { examRows, readExams } from "@/lib/exam";
import { parseTaskStartMinutes } from "@/lib/task-time";
import { splitBlock } from "@/lib/schedule";
import type { DailyPlan } from "@/lib/types";

export function StudyTimeline({
  today,
  plans,
  owner,
}: {
  today: string;
  plans: (DailyPlan | null)[];
  owner: string;
}) {
  const [selected, setSelected] = useState(today);
  const [boundary, setBoundary] = useState(()=>localStorage.getItem("study-boundary-"+owner)||"00:00");
  const [language, setLanguage] = useState(()=>localStorage.getItem("study-language-"+owner)||"en");
  const [twelve, setTwelve] = useState(()=>localStorage.getItem("study-clock-"+owner)!=="24");
  useEffect(()=>{localStorage.setItem("study-boundary-"+owner,boundary);localStorage.setItem("study-language-"+owner,language);localStorage.setItem("study-clock-"+owner,twelve?"12":"24")},[owner,boundary,language,twelve]);
  const bn = language === "bn";
  const day = (from: string, offset: number) =>
    new Date(Date.parse(from) + 86400000 * offset).toISOString().slice(0, 10);
  const dates = Array.from({ length: 7 }, (_, i) => day(today, i));
  const exams = readExams(owner);
  const label = (d: string) =>
    new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", {
      day: "numeric",
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(d));
  const cut = Number(boundary.slice(0, 2)) * 60 + Number(boundary.slice(3));
  const clock = (n: number) =>
    new Intl.DateTimeFormat(bn ? "bn-BD" : "en-GB", {
      timeZone: "UTC",
      hour: "numeric",
      minute: "2-digit",
      hour12: twelve,
    }).format(new Date(n * 60000));
  const entries = [selected, day(selected, 1)].flatMap((date, i) => {
    const saved = plans.find((p) => p?.planDate === date && p.confirmed);
    return (saved?.tasks ?? examRows(exams, date))
      .map((t) => ({
        date,
        title: t.title,
        at: parseTaskStartMinutes(t.title),
        forecast: !saved,
      }))
      .filter((t) =>
        t.at === null ? i === 0 : i === 0 ? t.at >= cut : t.at < cut,
      )
      .sort((a, b) => (a.at ?? 1440) - (b.at ?? 1440));
  });
  return (
    <details className="panel">
      <summary>{bn ? "সাপ্তাহিক রুটিন" : "Week & overnight schedule"}</summary>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label>
          {bn ? "দিন শুরু" : "Study day starts"}
          <input
            className="field"
            type="time"
            value={boundary}
            onChange={(e) => setBoundary(e.target.value || "00:00")}
          />
        </label>
        <button
          type="button"
          className="tool"
          onClick={() => setLanguage(bn ? "en" : "bn")}
        >
          {bn ? "English" : "বাংলা"}
        </button>
        <button
          type="button"
          className="tool"
          onClick={() => setTwelve(!twelve)}
        >
          {twelve ? "24 h" : "12 h"}
        </button>
      </div>
      <div className="my-3 grid grid-cols-7 gap-1">
        {dates.map((d) => (
          <button
            type="button"
            className="min-h-14 rounded-xl text-xs font-semibold aria-pressed:bg-lavender aria-pressed:text-white"
            key={d}
            aria-pressed={d === selected}
            onClick={() => setSelected(d)}
          >
            {label(d)}
          </button>
        ))}
      </div>
      <p className="text-sm text-ink-muted">
        {bn
          ? "আজ ও আগামীকালের নিশ্চিত কাজ এবং পরীক্ষার সম্ভাব্য রুটিন।"
          : "Confirmed plans for today and tomorrow, plus exam suggestions. Changing this view keeps reminders on their calendar dates."}
      </p>
      <h3 className="mt-4 font-semibold">
        {bn ? label(selected) : formatDhakaLong(selected)} · Dhaka
      </h3>
      {!entries.length && (
        <p className="my-4">
          {bn ? "কোনো কাজ নেই" : "No blocks for this study day."}
        </p>
      )}
      <ul className="divide-y divide-lavender-soft">
        {entries.map((e, i) => {
          const b = splitBlock(e.title);
          return (
            <li
              key={i}
              className="flex items-center justify-between gap-3 py-3"
            >
              <span>
                {b.name}
                {e.forecast && (
                  <small className="block text-lavender-deep">
                    {bn ? "প্রস্তাব" : "Suggested"}
                  </small>
                )}
              </span>
              <span className="shrink-0 text-right text-sm">
                {label(e.date)}
                <br />
                {e.at !== null ? clock(e.at) : "—"}
                {b.end &&
                  " – " +
                    clock(
                      Number(b.end.slice(0, 2)) * 60 + Number(b.end.slice(3)),
                    ) +
                    (b.end < b.start ? " +1" : "")}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
