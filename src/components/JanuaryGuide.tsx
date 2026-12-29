"use client";
import { CheckWriting, MockLog, StudySources } from "./ExamPractice";
import {
  libraryKey,
  rankTopics,
  tomorrowPlan,
  type Evidence,
} from "@/lib/college-practice";
import type { Mock } from "@/lib/hsc";
import { read } from "@/lib/practice";
import { WritingCoach } from "./WritingCoach";
import { useState } from "react";
import { schedule, examDate, morning } from "@/lib/january";
import { papers, type Unit, type Attempt } from "@/lib/hsc";
import { getPractice, store } from "@/lib/practice";
import { DraftStep } from "./DraftStep";
import { Button } from "./ui/Button";

export function JanuaryGuide({
  mocks,
  saveMock,
  owner,
  today,
  active,
  open,
  log,
}: {
  mocks: Mock[];
  saveMock: (m: Mock) => boolean;
  owner: string;
  today: string;
  active: Unit[];
  open: (u: Unit) => void;
  log: (u: Unit, a: Attempt) => boolean;
}) {
  const next = schedule.find(
    (s) =>
      Date.parse(
        examDate(s.day) +
          (morning(s.day) ? "T13:00:00" : "T15:30:00") +
          "+06:00",
      ) > Date.now(),
  );
  const [id, pick] = useState((next ?? schedule[0]).id);
  const item = schedule.find((s) => s.id === id)!;
  const paper = papers.find((p) => p.id === id)!;
  const title = paper.subject + (paper.part ? " " + paper.part : "");
  const topics = item.units
    .map((i) =>
      active.find(
        (u) =>
          u.key === id + "-" + (i - 1) && u.title === paper.chapters[i - 1],
      ),
    )
    .filter((u): u is Unit => !!u);
  const primary = topics.find((u) => u.index === item.units[0] - 1);
  const [message, tell] = useState("");
  const marker = "January written · " + title;
  const attempts =
    primary?.e.scores.filter((a) => a.kind === "Recall" && a.ref === marker) ??
    [];
  const last = attempts.at(-1);
  const [items, set] = useState<Evidence[]>(() => read(libraryKey(owner), []));
  const units = active.filter((u) => u.p.id === id);
  const focus = rankTopics(units, items)
    .filter((r) => r.weight > 20)
    .slice(0, 3);
  const tomorrow = tomorrowPlan(today, active, items);
  function mistake() {
    const { key, cards } = getPractice(owner);
    if (cards.some((c) => c.q === item.drill))
      return tell("Already in your flashcards on this device.");
    const ok = store(key + "cards", [
      {
        id: crypto.randomUUID(),
        subject: title,
        q: item.drill,
        a: item.key,
        source: marker,
        due: today,
        wins: 0,
        attempts: 0,
        mistake: true,
      },
      ...cards,
    ]);
    tell(
      ok
        ? "Saved in the mistake notebook on this device."
        : "Storage full. Card not saved.",
    );
  }
  return (
    <section
      className="panel space-y-4 scroll-mt-20"
      id="guide"
      aria-label="January test preparation"
    >
      <div className="flex items-center justify-between gap-2 text-sm font-semibold text-leaf">
        <span>JANUARY 2027 · COLLEGE TEST</span>
        <span>Goal 50+</span>
      </div>
      <h2 className="font-display text-2xl">আজ কী পড়ব?</h2>
      {tomorrow && (
        <div className="rounded-xl bg-ivory p-3 space-y-1">
          <strong>
            Tomorrow · {tomorrow.focus.unit.p.subject}{" "}
            {tomorrow.focus.unit.p.part || ""}
          </strong>
          <p>
            {tomorrow.focus.unit.title} · {tomorrow.focus.reason}
          </p>
          <DraftStep
            title={tomorrow.title}
            label="Add suggested practice to tomorrow’s draft →"
          />
        </div>
      )}
      <label className="block text-sm font-semibold">
        Choose a paper
        <select
          className="field mt-2 w-full"
          value={id}
          onChange={(e) => {
            pick(e.target.value);
            tell("");
          }}
        >
          {schedule.map((s) => {
            const p = papers.find((p) => p.id === s.id)!;
            return (
              <option key={s.id} value={s.id}>
                {p.subject} {p.part || ""} · Jan {s.day}
                {s === next ? " · Next up" : ""}
              </option>
            );
          })}
        </select>
      </label>
      <div key={id} className="space-y-4">
        <p className="text-sm">
          Jan {item.day} ·{" "}
          {morning(item.day) ? "10 am – 1 pm" : "12:30 – 3:30 pm"} · Dhaka
        </p>
        <div className="rounded-2xl bg-lavender-soft p-4 space-y-2">
          <h3 className="font-semibold">১ · আগে পড়ো · 15 min</h3>
          <p className="leading-7">{item.study}</p>
          <p className="text-xs">
            Teacher suggestions for practice. Check your college syllabus. Exact
            exam questions and pass rules are unconfirmed.
          </p>
        </div>
        <StudySources
          units={units}
          items={items}
          set={set}
          open={open}
          owner={owner}
        />
        <MockLog id={id} today={today} mocks={mocks} save={saveMock} />
        <WritingCoach id={id} owner={owner} />
        <h3 className="font-semibold">২ · নিজেকে যাচাই করো · 10 min</h3>
        <p className="text-sm">
          Choose a topic for an AI practice quiz. For language papers, use the
          written exercise too.
        </p>
        {focus.map(({ unit, reason }) => (
          <button
            key={unit.key}
            onClick={() => open(unit)}
            className="block w-full rounded-xl bg-gold-soft p-3 text-left text-sm"
          >
            Review first · {unit.title} →<span className="block">{reason}</span>
          </button>
        ))}
        {topics.map((u) => (
          <button
            key={u.key}
            onClick={() => open(u)}
            className="flex gap-2 items-center text-left justify-between w-full p-3 rounded-xl bg-ivory"
          >
            <span>
              {u.e.priority ? "★ " : ""}
              {u.title}
              <span className="block text-xs text-ink-muted">
                {u.e.done
                  ? "Read · " + u.e.reviews.length + "/3 revisions"
                  : "Unread"}
              </span>
            </span>
            <strong className="text-sm text-lavender-deep shrink-0">
              MCQ →
            </strong>
          </button>
        ))}
        {topics.length < item.units.length && (
          <p className="text-xs">
            Hidden or renamed topics are skipped. Use your edited book below.
          </p>
        )}
        <div className="space-y-3 border-t border-lavender-soft pt-3">
          <h3 className="font-semibold">৩ · লিখে দেখো · 15 min</h3>
          <p className="leading-7">{item.drill}</p>
          <CheckWriting task={item.drill} solution={item.key} />
          <details className="rounded-xl bg-ivory p-4">
            <summary className="font-semibold cursor-pointer text-lavender-deep">
              Check your answer
            </summary>
            <p className="my-3 leading-7">{item.key}</p>
            {primary && (
              <form
                className="space-y-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const form = ev.currentTarget;
                  const points = Number(new FormData(form).get("points"));
                  if (
                    log(primary, {
                      date: today,
                      kind: "Recall",
                      ref: marker,
                      points,
                      total: 10,
                    })
                  ) {
                    tell("Self-check logged. See account sync status above.");
                    form.reset();
                  }
                }}
              >
                <label className="block text-sm">
                  Self-check out of 10 · practice only
                  <input
                    className="field mt-1"
                    type="number"
                    name="points"
                    min="0"
                    max="10"
                    required
                    placeholder="0–10"
                  />
                </label>
                <Button type="submit">Log written practice</Button>
              </form>
            )}
            <button className="tool mt-3" onClick={mistake}>
              Add to mistake notebook
            </button>
          </details>
          {last && (
            <p className="text-sm">
              Last self-check · {last.points}/10 · {last.date} ·{" "}
              {attempts.length} attempts
            </p>
          )}
          <p role="status" className="text-sm text-leaf">
            {message}
          </p>
          <DraftStep
            title={
              title +
              " · " +
              (primary?.title ?? "Written practice") +
              " · 10 questions + one written exercise"
            }
            label="Plan this for tomorrow →"
          />
        </div>
      </div>
    </section>
  );
}
