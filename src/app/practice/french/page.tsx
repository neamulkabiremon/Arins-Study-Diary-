"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button as B } from "@/components/ui/Button";
import { SpokenAnswer } from "@/components/SpokenAnswer";
import { units } from "@/lib/french-a1";
import { resolveApiBase } from "@/lib/api-base";
import { getSessionUser, getToken } from "@/lib/session";
import { read, store } from "@/lib/practice";
import { useDiary } from "@/lib/diary-store";

const card =
  "scroll-mt-28 rounded-3xl border border-blue-100 bg-white p-5 space-y-3 shadow-soft";
const skills = ["reading", "listening", "speaking", "writing"] as const;
type Lesson = Record<(typeof skills)[number], boolean> & {
  day: number;
  written: string;
  spoken: string;
};
function empty(day: number): Lesson {
  return {
    day,
    reading: false,
    listening: false,
    speaking: false,
    writing: false,
    written: "",
    spoken: "",
  };
}
const done = (l?: Lesson) => !!l && skills.every((k) => l[k]);
async function sync(owner: string, item?: Lesson) {
  if (owner !== getSessionUser()?.id) throw Error("Sign in again.");
  const res = await fetch(resolveApiBase() + "/practice-tracks?track=french", {
    method: item ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + getToken(),
      ...(item ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
    body: item ? JSON.stringify(item) : undefined,
  });
  if (!res.ok)
    throw Error(
      res.status === 403
        ? "French language is disabled for your account."
        : "Connection failed. Retry to sync.",
    );
  return res.json();
}
export default function French() {
  const { demoMode } = useDiary(),
    owner = !demoMode && getSessionUser()?.id;
  return owner ? <Course owner={owner} key={owner} /> : null;
}
function Course({ owner }: { owner: string }) {
  const [lessons, set] = useState<Lesson[]>(),
    [error, fail] = useState(""),
    [day, go] = useState(0),
    [month, select] = useState(0);
  useEffect(() => {
    let active = true;
    sync(owner)
      .then(({ lessons }: { lessons: Lesson[] }) => {
        if (active) {
          set(lessons);
          const next =
            Array.from({ length: 180 }, (_, i) => i + 1).find(
              (n) => !done(lessons.find((l) => l.day === n)),
            ) || 180;
          select(Math.floor((next - 1) / 30));
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      active = false;
    };
  }, [owner]);
  const lookup = (n: number) => lessons?.find((l) => l.day === n);
  const next =
    Array.from({ length: 180 }, (_, i) => i + 1).find(
      (n) => !done(lookup(n)),
    ) || 180;
  const count = lessons?.filter(done).length || 0;
  function open(n: number) {
    window.speechSynthesis?.cancel();
    go(n);
    select(Math.floor((Math.max(n, 1) - 1) / 30));
    window.scrollTo(0, 0);
  }
  return (
    <main className="mx-auto max-w-2xl space-y-5 pb-12">
      {day ? (
        <button
          onClick={() => {
            open(0);
            select(Math.floor((day - 1) / 30));
          }}
        >
          ← All lessons
        </button>
      ) : (
        <Link href="/practice">← Practice</Link>
      )}
      {error ? (
        <p role="alert">
          {error} <button onClick={() => location.reload()}>Reload</button>
        </p>
      ) : !lessons ? (
        <p>Loading French…</p>
      ) : day ? (
        <Study
          key={day}
          initial={lookup(day) || empty(day)}
          owner={owner}
          onSave={(v) =>
            set((old) => [v, ...(old || []).filter((l) => l.day !== v.day)])
          }
          open={open}
        />
      ) : (
        <>
          <section className="rounded-3xl bg-blue-950 text-white p-6 space-y-4">
            <span className="uppercase tracking-widest text-sm">
              DELF A1 · Six months
            </span>
            <h1 className="text-3xl font-bold">French language</h1>
            <p>
              One lesson a day · Aim for 20–30 minutes. Every sixth lesson
              brings the unit together.
            </p>
            <progress
              className="w-full accent-sky-400"
              value={count}
              max={180}
            />
            <p>{count} / 180 lessons complete</p>
            <B variant="secondary" onClick={() => open(next)}>
              {count === 180 ? "Revisit" : "Continue"} day {next} ·{" "}
              {units[Math.floor((next - 1) / 6)].name} →
            </B>
          </section>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <button
                key={i}
                aria-pressed={i === month}
                className="rounded-xl p-3 bg-white aria-pressed:bg-blue-900 aria-pressed:text-white"
                onClick={() => select(i)}
              >
                Month {i + 1}
              </button>
            ))}
          </div>
          {units.slice(month * 5, month * 5 + 5).map((u, j) => (
            <section className={card} key={u.name}>
              <h2 className="text-lg font-bold">
                {month * 5 + j + 1}. {u.name}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {u.pairs.concat([[]]).map((_, i) => {
                  const n = month * 30 + j * 6 + i + 1;
                  return (
                    <button
                      key={i}
                      className={
                        "rounded-xl py-3 " +
                        (done(lookup(n))
                          ? "bg-green-100 text-green-950"
                          : n === next
                            ? "bg-blue-900 text-white"
                            : "bg-blue-50 text-blue-950")
                      }
                      onClick={() => open(n)}
                    >
                      {done(lookup(n)) ? "✓ " : ""}Day {n}
                      <small className="block">
                        {i === 5 ? "Review" : lookup(n) ? "Resume" : "Lesson"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <section className={card}>
            <h2 className="font-bold">Prepare for the exam</h2>
            <p>
              DELF A1 scores four skills out of 25 each. Aim for at least 50
              overall and 5 in every skill. Course checks track practice only.
              Use official sample papers for a timed assessment.
            </p>
            <a
              className="underline"
              href="https://www.france-education-international.fr/diplome/delf-tout-public/niveau-a1?langue=en"
            >
              Official A1 guide and samples ↗
            </a>
          </section>
        </>
      )}
    </main>
  );
}
function Study({
  initial,
  owner,
  onSave,
  open,
}: {
  initial: Lesson;
  owner: string;
  onSave: (v: Lesson) => void;
  open: (n: number) => void;
}) {
  const day = initial.day,
    key = "practice:" + owner + ":french:" + day;
  const [lesson, change] = useState<Lesson>(
      () => read<Lesson | null>(key, null) ?? initial,
    ),
    [status, set] = useState(""),
    [recording, record] = useState(false),
    [audioError, audioFail] = useState(false);
  const pos = (day - 1) % 6,
    unit = units[Math.floor((day - 1) / 6)],
    review = pos === 5;
  const main = review ? 0 : pos,
    hear = (main + (review ? 4 : 2)) % 5;
  const [sentence, meaning] = unit.pairs[main],
    sound = unit.pairs[hear][0];
  const wordCount = lesson.written.trim().split(/\s+/).filter(Boolean).length;
  const target = review && day >= 150 ? 40 : review ? 10 : 1;
  function patch(v: Partial<Lesson>) {
    const updated = { ...lesson, ...v };
    change(updated);
    set(
      store(key, updated)
        ? "Draft on this device · Save to sync"
        : "Keep this page open and save to sync.",
    );
  }
  async function save(advance: boolean) {
    set("Saving…");
    try {
      await sync(owner, lesson);
      store(key, null);
      onSave(lesson);
      set("Saved to account");
      if (advance) open(day === 180 ? 0 : day + 1);
    } catch (e) {
      set((e as Error).message);
    }
  }
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  function play(text: string, rate: number) {
    if (!window.speechSynthesis) {
      audioFail(true);
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "fr-FR";
    utterance.rate = rate;
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.lang.startsWith("fr"));
    if (voice) utterance.voice = voice;
    utterance.onerror = (e) => {
      if (!["canceled", "interrupted"].includes(e.error)) audioFail(true);
    };
    speechSynthesis.speak(utterance);
  }
  const missing = skills.filter((s) => !lesson[s]);
  const saving = status === "Saving…";
  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-bold text-blue-800 uppercase tracking-widest">
          A1 · Day {day} of 180 · {review ? "Unit review" : "Daily lesson"}
        </p>
        <h1 className="text-3xl font-bold">{unit.name}</h1>
        <div className="grid grid-cols-4 gap-1">
          {skills.map((s) => (
            <a
              href={"#" + s}
              className={
                "flex items-center justify-center min-h-11 text-center rounded-lg text-xs py-2 capitalize " +
                (lesson[s] ? "bg-green-100" : "bg-blue-50")
              }
              key={s}
            >
              {lesson[s] ? "✓ " : ""}
              {s}
            </a>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 text-sm text-ink-muted">
          <span>{4 - missing.length}/4 complete</span>
          <a className="py-2 underline text-lavender-deep" href="#save-lesson">
            Save options ↓
          </a>
        </div>
        <aside className="rounded-xl p-4 bg-blue-50 leading-relaxed">
          {unit.rule}
        </aside>
      </header>
      <fieldset disabled={saving} className="min-w-0 space-y-4">
        <section id="reading" className={card}>
          <h2 className="font-bold">01 · Read</h2>
          <p className="text-2xl font-semibold break-words" lang="fr">
            {sentence}
          </p>
          <Choice
            options={unit.pairs.map((p) => p[1])}
            right={main}
            complete={lesson.reading}
            mark={() => patch({ reading: true })}
          />
          {review && (
            <div>
              {unit.pairs.slice(1).map(([fr, en]) => (
                <details key={fr} className="border-t py-2">
                  <summary lang="fr">{fr}</summary>
                  {en}
                </details>
              ))}
            </div>
          )}
        </section>
        <section id="listening" className={card}>
          <h2 className="font-bold">02 · Listen</h2>
          <div className="flex gap-2">
            <B disabled={recording} onClick={() => play(sound, 0.9)}>
              ▶ Play
            </B>
            <B
              disabled={recording}
              variant="secondary"
              onClick={() => play(sound, 0.65)}
            >
              Slow
            </B>
          </div>
          {audioError && (
            <p>
              French audio unavailable. Enable a French voice in your device
              settings or open the transcript.
            </p>
          )}
          <Choice
            options={unit.pairs.map((p) => p[1])}
            right={hear}
            complete={lesson.listening}
            mark={() => patch({ listening: true })}
          />
          <details>
            <summary>Check transcript</summary>
            <p lang="fr">{sound}</p>
          </details>
        </section>
        <section id="speaking" className={card}>
          <h2 className="font-bold">03 · Speak</h2>
          <p>
            {review
              ? unit.task
              : "Listen, shadow the speaker, then try from memory."}
          </p>
          <B
            variant="secondary"
            disabled={recording}
            onClick={() => play(sentence, 0.8)}
          >
            ▶ {sentence}
          </B>
          <SpokenAnswer
            course
            french
            limit={1600}
            owner={owner}
            answer={lesson.spoken}
            onRecording={record}
            onChange={(spoken) => patch({ spoken, speaking: false })}
          />
          {lesson.spoken && (
            <p>
              {review
                ? "Review your response against the task."
                : normalize(lesson.spoken) === normalize(sentence)
                  ? "✓ Transcript matches."
                  : "Compare the transcript with the model above. Speech recognition can miss words."}
            </p>
          )}
          <label className="block">
            <input
              type="checkbox"
              checked={lesson.speaking}
              disabled={recording}
              onChange={(e) => patch({ speaking: e.target.checked })}
            />{" "}
            I practised aloud and checked my response.
          </label>
        </section>
        <section id="writing" className={card}>
          <h2 className="font-bold">04 · Write</h2>
          <p>
            {review
              ? unit.task
              : "Write this in French from memory. " + meaning}
          </p>
          <textarea
            className="w-full rounded-xl border bg-white p-3"
            aria-label="French writing"
            lang="fr"
            rows={4}
            maxLength={1600}
            value={lesson.written}
            onChange={(e) => patch({ written: e.target.value, writing: false })}
          />
          {review ? (
            <>
              <p>
                {wordCount} words · Aim for {target} or more
              </p>
              <details>
                <summary>Show useful phrases</summary>
                {unit.pairs.map(([fr]) => (
                  <p key={fr}>{fr}</p>
                ))}
              </details>
              <label className="block">
                <input
                  type="checkbox"
                  disabled={wordCount < target}
                  checked={lesson.writing}
                  onChange={(e) => patch({ writing: e.target.checked })}
                />{" "}
                I reviewed the task, verbs, spelling and word count.
              </label>
            </>
          ) : (
            <WritingCheck
              value={lesson.written}
              expected={sentence}
              done={lesson.writing}
              mark={() => patch({ writing: true })}
            />
          )}
        </section>
      </fieldset>
      <div
        id="save-lesson"
        className="scroll-mt-28 rounded-2xl border border-blue-100 bg-white p-4 space-y-3"
      >
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <strong>{4 - missing.length} of 4 skills complete</strong>
          {missing.length > 0 && (
            <a
              className="text-lavender-deep font-semibold underline py-2"
              href={"#" + missing[0]}
            >
              Continue {missing[0]} ↑
            </a>
          )}
        </div>
        <p role="status" className="text-sm mb-2">
          {status || "Save progress to continue on another device."}
        </p>
        <div className="flex gap-2">
          <B
            disabled={saving || recording}
            variant="secondary"
            onClick={() => save(false)}
          >
            Save progress
          </B>
          <B
            disabled={!done(lesson) || saving || recording}
            onClick={() => save(true)}
          >
            {day === 180 ? "Finish course" : "Save & next"}
          </B>
        </div>
      </div>
    </>
  );
}
function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[?!.,]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}
function WritingCheck({
  value,
  expected,
  done,
  mark,
}: {
  value: string;
  expected: string;
  done: boolean;
  mark: () => void;
}) {
  const [wrong, set] = useState("");
  if (done)
    return <p className="text-green-800">✓ Matches the model sentence.</p>;
  return (
    <>
      <B
        disabled={!value.trim()}
        onClick={() =>
          normalize(value) === normalize(expected) ? mark() : set(value)
        }
      >
        Check writing
      </B>
      {wrong && wrong === value && (
        <p className="rounded-xl bg-red-50 p-3 text-red-900">
          Compare spelling and accents with the model. Other translations may be
          valid. <strong>{expected}</strong>
        </p>
      )}
    </>
  );
}
function Choice({
  options,
  right,
  complete,
  mark,
}: {
  options: string[];
  right: number;
  complete: boolean;
  mark: () => void;
}) {
  const [miss, set] = useState(-1);
  const [order] = useState(() =>
    [0, 1, 2, 3, 4]
      .map((i) => ({ i, n: Math.random() }))
      .sort((a, b) => a.n - b.n)
      .map((v) => v.i),
  );
  return (
    <div className="grid gap-2">
      <p>Choose the meaning.</p>
      {order.map((i) => (
        <button
          key={i}
          disabled={complete}
          className={
            "rounded-xl text-left border p-3 " +
            (complete && i === right
              ? "bg-green-50 text-green-900"
              : !complete && miss === i
                ? "bg-red-50 text-red-900"
                : "bg-white")
          }
          onClick={() => (i === right ? mark() : set(i))}
        >
          {complete && i === right
            ? "✓ "
            : !complete && miss === i
              ? "Try again · "
              : ""}
          {options[i]}
        </button>
      ))}
    </div>
  );
}
