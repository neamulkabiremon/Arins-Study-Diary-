"use client";
import { useState } from "react";
import { HscQuiz } from "./HscQuiz";
import { Button } from "@/components/ui/Button";
import type { Attempt, Unit } from "@/lib/hsc";
import { read, store } from "@/lib/practice";
import { DraftStep } from "./DraftStep";
type PaperWork = { ref: string; question: string; answer: string };
const label = (kind: Attempt["kind"]) =>
  kind === "Paper"
    ? "Paper · self-marked"
    : kind === "AI"
      ? "AI practice"
      : "Recall · self-rated";
export function HscAssessment({
  fromGuide,
  unit,
  owner,
  date,
  record,
  close,
}: {
  fromGuide?: boolean;
  unit: Unit;
  owner: string;
  date: string;
  record: (attempt: Attempt) => boolean;
  close: () => void;
}) {
  const { e, p, title, key } = unit;
  const base = "practice:" + owner + ":hsc-work:" + key;
  const [work, setWork] = useState<PaperWork>(() =>
    read(base, { ref: "", question: "", answer: "" }),
  );
  const [mode, select] = useState<Attempt["kind"]>(fromGuide ? "AI" : "Paper");
  const [status, msg] = useState("");
  const [checks, rate] = useState<number[]>([]);
  const subject = p.subject + (p.part ? " " + p.part : "");
  const recall =
    p.id === "bn1" || p.id === "en1"
      ? [
          "Summarize the text without looking.",
          "Explain the main idea using two details.",
          "Compare it with a new situation and defend your interpretation.",
        ]
      : p.id === "bn2" || p.id === "en2"
        ? [
            "State the rule or structure from memory.",
            "Write an original example.",
            "Correct a flawed example and justify the change.",
          ]
        : [
            "Explain the central concept without notes.",
            "Reproduce a key diagram, derivation or worked example.",
            "Solve one unseen book exercise and explain each step.",
          ];
  function change(next: PaperWork) {
    setWork(next);
    if (!store(base, next))
      msg("Answer is only in memory. Device storage unavailable.");
  }
  return (
    <section className="panel space-y-4" aria-label="Chapter assessment">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-leaf">{subject} · Chapter check</strong>
        <button className="tool" onClick={close}>
          {fromGuide ? "Back to guide" : "Back to book"}
        </button>
      </div>
      <h2 className="font-display text-xl break-words">{title}</h2>
      <div className="flex gap-1 rounded-xl bg-lavender-soft p-1">
        {(["Paper", "AI", "Recall"] as const).map((k) => (
          <button
            className="min-h-11 flex-1 rounded-lg font-semibold text-sm aria-pressed:bg-card"
            aria-pressed={mode === k}
            key={k}
            onClick={() => {
              select(k);
              msg("");
            }}
          >
            {k === "Paper" ? "Past paper" : k === "AI" ? "MCQ tests" : "Recall"}
          </button>
        ))}
      </div>
      {mode === "Paper" && (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const f = new FormData(event.currentTarget);
            const points = Number(f.get("points")),
              total = Number(f.get("total"));
            if (
              !work.ref.trim() ||
              !work.answer.trim() ||
              !(total > 0 && points >= 0 && points <= total)
            ) {
              msg("Enter the question reference, your answer and valid marks.");
              return;
            }
            if (
              record({
                date,
                kind: "Paper",
                ref: work.ref.trim(),
                points,
                total,
              })
            ) {
              change({ ref: "", question: "", answer: "" });
              event.currentTarget.reset();
              msg("Paper result recorded. Review your history below.");
            }
          }}
        >
          <a
            className="tool text-center bg-lavender-soft rounded-xl"
            href={p.url}
            target="_blank"
            rel="noreferrer"
          >
            Open Jashore 2025 · {subject} ↗
          </a>
          <p className="text-sm text-ink-muted">
            Third-party archive for the whole paper. Pick a question from this
            chapter or use your own recent paper. Check marks against a trusted
            key or teacher. Some chapters may not appear.
          </p>
          <label>
            Year, paper and question number
            <input
              className="field"
              placeholder="Jashore 2025 · Q3(b)"
              maxLength={120}
              required
              value={work.ref}
              onChange={(ev) => change({ ...work, ref: ev.target.value })}
            />
          </label>
          <label>
            Question or book reference (optional)
            <textarea
              className="field"
              maxLength={4000}
              value={work.question}
              onChange={(ev) => change({ ...work, question: ev.target.value })}
            />
          </label>
          <label>
            Your answer or handwritten work reference
            <textarea
              className="field"
              maxLength={5000}
              rows={4}
              required
              value={work.answer}
              onChange={(ev) => change({ ...work, answer: ev.target.value })}
            />
          </label>
          <p className="text-xs text-ink-muted">
            Draft stays on this device. Recording the mark clears the draft and
            saves only the reference and score.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label>
              Earned
              <input
                className="field"
                required
                name="points"
                type="number"
                step=".25"
                min={0}
                max={200}
              />
            </label>
            <label>
              Out of
              <input
                className="field"
                required
                name="total"
                type="number"
                step=".25"
                min=".25"
                max={200}
              />
            </label>
          </div>
          <Button type="submit">Record paper marks</Button>
        </form>
      )}
      {mode === "AI" && (
        <HscQuiz unit={unit} owner={owner} date={date} record={record} />
      )}
      {mode === "Recall" && (
        <div className="space-y-3">
          <p>
            Close the book. Check each answer against the chapter, then tick
            only the ones you got right.
          </p>
          {recall.map((q, i) => (
            <label key={q} className="flex gap-3 p-2">
              <input
                type="checkbox"
                checked={checks.includes(i)}
                onChange={(ev) =>
                  rate(
                    ev.target.checked
                      ? [...checks, i]
                      : checks.filter((n) => n !== i),
                  )
                }
              />
              {q}
            </label>
          ))}
          <Button
            onClick={() => {
              if (
                record({
                  date,
                  kind: "Recall",
                  ref: "Closed book",
                  points: checks.length,
                  total: 3,
                })
              ) {
                rate([]);
                msg("Recall logged.");
              }
            }}
          >
            Log {checks.length}/3 recall
          </Button>
        </div>
      )}
      {status && <p role="status">{status}</p>}
      <DraftStep
        title={subject + " · Revise " + title}
        label="Add to tomorrow’s draft →"
      />
      <h3 className="font-semibold">Attempt history</h3>
      {!e.scores.length && <p>No attempts yet</p>}
      {[...e.scores].reverse().map((a, i) => (
        <div
          className="border-t border-lavender-soft py-2 text-sm break-words"
          key={i}
        >
          {a.date} · {label(a.kind)} · {a.ref}{" "}
          <strong>
            {a.points}/{a.total}
          </strong>
        </div>
      ))}
    </section>
  );
}
