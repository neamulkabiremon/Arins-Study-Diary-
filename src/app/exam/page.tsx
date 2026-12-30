"use client";
import { StudySync } from "@/components/StudySync";
import { useState } from "react";
import Link from "next/link";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
import { readExams, type Exam, type Chapter } from "@/lib/exam";
import { Button } from "@/components/ui/Button";

export default function ExamStudio() {
  const { todayDate, demoMode } = useDiary();
  const owner = demoMode ? "demo" : getSessionUser()?.id;
  if (!owner) return null;
  return <Studio key={owner} owner={owner} today={todayDate} />;
}
function Studio({ owner, today }: { owner: string; today: string }) {
  const [exams, setExams] = useState<Exam[]>(() => readExams(owner));
  const [error, setError] = useState("");
  function save(next: Exam[]) {
    try {
      localStorage.setItem("frogo-exams-" + owner, JSON.stringify(next));
      setExams(next);
      setError("");
    } catch {
      setError("Storage unavailable. No changes saved.");
    }
  }
  const field = (name: string, label: string, type = "text") => (
    <label>
      {label}
      <input
        className="field"
        type={type}
        name={name}
        required
        maxLength={60}
      />
    </label>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display text-3xl">Exam studio</h1>
<Link className="tool" href="/practice">Practice cards · Mock exam · Mistakes →</Link>
      <p className="text-ink-muted">
        Exam plans save locally. Use the sync control below for your account. Weak chapters and scheduled lessons appear in{" "}
        <Link href="/tomorrow?day=tomorrow" className="underline">
          tomorrow’s suggestions
        </Link>{" "}
        during each revision window. Nothing gets scheduled until you confirm.
      </p>
      <StudySync
        owner={owner}
        resource="exams"
        value={exams}
        apply={(v) => save((v as Exam[]) ?? [])}
      />
      {error && <p role="alert">{error}</p>}
      <form
        className="panel grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const date = String(f.get("date")),
            start = String(f.get("start")),
            name = String(f.get("subject")).trim();
          if (!name || start > date) {
            setError(
              "Enter a subject and start revision on or before the exam.",
            );
            return;
          }
          save([
            ...exams,
            {
              id: crypto.randomUUID(),
              name,
              date,
              start,
              chapters: [],
              scores: [],
              mistakes: [],
              lesson: "",
              from: "09:00",
              until: "10:00",
              days: [],
            },
          ]);
          e.currentTarget.reset();
        }}
      >
        <div className="sm:col-span-2">
          {field("subject", "Subject or paper")}
        </div>
        <label>
          Revision starts
          <input
            name="start"
            className="field"
            type="date"
            defaultValue={today}
            required
          />
        </label>
        {field("date", "Exam day", "date")}
        <Button type="submit">Add exam</Button>
      </form>
      {[...exams]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((ex) => {
          const days = Math.round(
            (Date.parse(ex.date) - Date.parse(today)) / 86400000,
          );
          const update = (patch: Partial<Exam>) =>
            save(exams.map((x) => (x.id === ex.id ? { ...x, ...patch } : x)));
          const done = ex.chapters.filter((c) => c.state === "Revised").length;
          function chapter(index: number, patch: Partial<Chapter>) {
            update({
              chapters: ex.chapters.map((c, i) =>
                i === index ? { ...c, ...patch } : c,
              ),
            });
          }
          return (
            <section className="panel space-y-4" key={ex.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl">{ex.name}</h2>
                <span className="rounded-full bg-leaf-soft px-4 py-2 text-leaf">
                  {days < 0
                    ? "Past exam"
                    : days === 0
                      ? "Today"
                      : days + " days left"}
                </span>
              </div>
              <p>
                {ex.start} → {ex.date} · {done}/{ex.chapters.length} revised
              </p>
              <p className="text-sm text-ink-muted">{ex.chapters.filter(c=>c.state==="Weak").length} weak · {ex.chapters.filter(c=>c.review&&c.review<=today).length} due · {ex.mistakes.length} open mistakes · {ex.scores.length?"Last test "+ex.scores.at(-1)+"%":"No test results yet"}</p>
              <progress
                aria-label="Syllabus progress"
                className="w-full accent-leaf"
                value={done}
                max={ex.chapters.length || 1}
              />
              <form
                className="flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("chapter"),
                  ).trim();
                  if (name)
                    update({
                      chapters: [
                        ...ex.chapters,
                        { name, state: "New", review: "" },
                      ],
                    });
                  e.currentTarget.reset();
                }}
              >
                {field("chapter", "Chapter")}
                <Button type="submit">Add</Button>
              </form>
              <p className="text-sm">
                Rate practice to set your next review. You can edit the date
                below.
              </p>
              {ex.chapters.map((c, i) => (
                <div
                  key={i}
                  className="grid items-center gap-2 rounded-xl bg-ivory p-3 sm:grid-cols-3"
                >
                  <strong>{c.name}</strong>
                  <div className="flex flex-wrap gap-1 sm:col-span-2">
                    {["Easy", "Hard", "Missed"].map((rating, j) => (
                      <button
                        key={rating}
                        className="tool"
                        onClick={() => {
                          const date = new Date(today + "T12:00Z");
                          date.setUTCDate(date.getUTCDate() + [7, 3, 1][j]);
                          chapter(i, {
                            last: today,
                            state: j ? "Weak" : "Revised",
                            review: date.toISOString().slice(0, 10),
                          });
                        }}
                      >
                        {rating} · +{[7, 3, 1][j]}d
                      </button>
                    ))}
                  </div>
                  <select
                    className="field"
                    aria-label={c.name + " progress"}
                    value={c.state}
                    onChange={(e) =>
                      chapter(i, { state: e.target.value as Chapter["state"] })
                    }
                  >
                    {["New", "Weak", "Revised"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <label>
                    Review again
                    <input
                      type="date"
                      className="field"
                      value={c.review}
                      onChange={(e) => chapter(i, { review: e.target.value })}
                    />
                  </label>
                  <button
                    className="tool"
                    onClick={() =>
                      update({
                        chapters: ex.chapters.filter((_, j) => i !== j),
                      })
                    }
                  >
                    Remove chapter
                  </button>
                </div>
              ))}
              <details className="space-y-3">
                <summary className="tool">Additional weekly lessons</summary>
                {(ex.lessons ?? []).map((l, i) => (
                  <div key={i} className="rounded-xl bg-ivory p-3">
                    {l.lesson} · {l.from}–{l.until}{" "}
                    {l.optional ? "(optional)" : ""} ·{" "}
                    {l.days
                      .map(
                        (d) =>
                          ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d],
                      )
                      .join(", ")}
                    <label>
                      Skip date
                      <input
                        className="field"
                        type="date"
                        onChange={(e) => {
                          if (e.target.value)
                            update({
                              lessons: ex.lessons?.map((a, k) =>
                                k === i
                                  ? {
                                      ...a,
                                      skip: [...(a.skip ?? []), e.target.value],
                                    }
                                  : a,
                              ),
                            });
                        }}
                      />
                    </label>
                    {l.skip?.map((d, j) => (
                      <button
                        className="tool"
                        key={j}
                        onClick={() =>
                          update({
                            lessons: ex.lessons?.map((a, k) =>
                              k === i
                                ? { ...a, skip: a.skip?.filter((v) => v !== d) }
                                : a,
                            ),
                          })
                        }
                      >
                        Restore {d}
                      </button>
                    ))}
                    <button
                      className="tool"
                      onClick={() =>
                        update({
                          lessons: ex.lessons?.filter((_, k) => k !== i),
                        })
                      }
                    >
                      Remove lesson
                    </button>
                  </div>
                ))}
                <form
                  className="grid gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const slot = {
                      lesson: String(f.get("lesson")).trim(),
                      from: String(f.get("from")),
                      until: String(f.get("until")),
                      days: f.getAll("day").map(Number),
                      optional: f.has("optional"),
                    };
                    if (
                      !slot.lesson ||
                      !slot.days.length ||
                      slot.from === slot.until
                    ) {
                      setError(
                        "Choose a lesson, different times and at least one weekday.",
                      );
                      return;
                    }
                    update({ lessons: [...(ex.lessons ?? []), slot] });
                    e.currentTarget.reset();
                  }}
                >
                  {field("lesson", "Lesson name")}
                  {field("from", "Start", "time")}
                  {field("until", "End", "time")}
                  <div className="flex flex-wrap gap-2">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (d, i) => (
                        <label className="py-3" key={d}>
                          <input type="checkbox" name="day" value={i} /> {d}
                        </label>
                      ),
                    )}
                  </div>
                  <label>
                    <input type="checkbox" name="optional" /> Tentative lesson
                  </label>
                  <Button type="submit">Add weekly lesson</Button>
                </form>
              </details>
              <details>
                <summary className="tool">
                  Private lesson &amp; revision dates
                </summary>
                <div className="grid grid-cols-2 gap-2">
                  <label>
                    Start
                    <input
                      className="field"
                      type="date"
                      max={ex.date}
                      value={ex.start}
                      onChange={(e) => {
                        if (e.target.value && e.target.value <= ex.date)
                          update({ start: e.target.value });
                      }}
                    />
                  </label>
                  <label>
                    Exam
                    <input
                      className="field"
                      type="date"
                      min={ex.start}
                      value={ex.date}
                      onChange={(e) => {
                        if (e.target.value >= ex.start)
                          update({ date: e.target.value });
                      }}
                    />
                  </label>
                  <label className="col-span-2">
                    Lesson
                    <input
                      className="field"
                      maxLength={70}
                      value={ex.lesson}
                      placeholder="ICT private"
                      onChange={(e) => update({ lesson: e.target.value })}
                    />
                  </label>
                  {(["from", "until"] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <input
                        className="field"
                        type="time"
                        value={ex[k]}
                        onChange={(e) => update({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (v, i) => (
                    <button
                      key={v}
                      className="tool"
                      aria-pressed={ex.days.includes(i)}
                      onClick={() =>
                        update({
                          days: ex.days.includes(i)
                            ? ex.days.filter((d) => d !== i)
                            : [...ex.days, i],
                        })
                      }
                    >
                      {v}
                    </button>
                  ),
                )}
              </details>
              <details>
                <summary className="tool">
                  Model tests &amp; mistake notebook
                </summary>
                <p>
                  Scores ·{" "}
                  {ex.scores.map((n) => n + "%").join(" → ") || "No scores yet"}
                </p>
                <form
                  className="my-3 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const mistake = String(f.get("mistake")).trim();
                    update({
                      scores: [...ex.scores, Number(f.get("score"))],
                      mistakes: mistake
                        ? [...ex.mistakes, mistake]
                        : ex.mistakes,
                    });
                    e.currentTarget.reset();
                  }}
                >
                  <label>
                    Score (%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      className="field"
                      name="score"
                      required
                    />
                  </label>
                  <textarea
                    name="mistake"
                    aria-label="Mistakes"
                    className="field"
                    placeholder="What should you try differently?"
                    maxLength={500}
                  />
                  <Button type="submit">Log result</Button>
                </form>
                {ex.mistakes.map((m, i) => (
                  <p key={i}>
                    {m}{" "}
                    <button
                      className="tool"
                      onClick={() =>
                        update({
                          mistakes: ex.mistakes.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Resolved
                    </button>
                  </p>
                ))}
              </details>
              <button
                className="tool"
                onClick={() => {
                  if (confirm("Delete this exam and its study history?"))
                    save(exams.filter((x) => x.id !== ex.id));
                }}
              >
                Delete exam
              </button>
            </section>
          );
        })}
    </div>
  );
}
