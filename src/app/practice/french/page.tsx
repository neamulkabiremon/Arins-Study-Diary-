"use client";
import { note } from "@/lib/learning-week";
import Speaker from "@/components/Speaker";
import { narrate, stopVoice } from "@/lib/narration";
import dynamic from "next/dynamic";
const FrenchTools = dynamic(() => import("@/components/FrenchTools"), {
  ssr: false,
});
import FrenchBridge from "@/components/FrenchBridge";
import { studyDay, hourPlan, endOfDay } from "@/lib/french-plan";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import { Button as B } from "@/components/ui/Button";
import { SpokenAnswer } from "@/components/SpokenAnswer";
import { units } from "@/lib/french-a1";
import {
  flush,
  frenchRequest,
  cacheKey,
  frenchKey,
  Conflict,
  type Lesson,
} from "@/lib/french-sync";
import { FrenchLab, Checkpoints, WritingHelp } from "@/components/FrenchLab";
import { getSessionUser } from "@/lib/session";
import { read, store } from "@/lib/practice";
import { useDiary } from "@/lib/diary-store";

const card =
  "scroll-mt-28 rounded-3xl border border-blue-100 bg-white p-5 space-y-3 shadow-soft";
const skills = ["reading", "listening", "speaking", "writing"] as const;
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
    frenchRequest(owner)
      .then(({ lessons }: { lessons: Lesson[] }) => {
        if (active) {
          set(lessons);
          store(cacheKey(owner), lessons);
          const next =
            Array.from({ length: 180 }, (_, i) => i + 1).find(
              (n) => !done(lessons.find((l) => l.day === n)),
            ) || 180;
          select(Math.floor((next - 1) / 30));
          if (new URLSearchParams(location.search).has("resume")) {
            if (lessons.filter((l) => l.day <= 180 && done(l)).length === 180)
              requestAnimationFrame(() =>
                document.getElementById("bridge")?.scrollIntoView(),
              );
            else go(next);
          }
        }
      })
      .catch((e) => {
        const cached = read<Lesson[] | null>(cacheKey(owner), null);
        if (cached && !navigator.onLine) set(cached);
        else fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [owner]);
  const [conflicts, conflict] = useState<Record<number, Lesson>>({}),
    [syncNote, note] = useState("");
  const [pending, refresh] = useState(0);
  const loaded = !!lessons;
  useEffect(() => {
    if (!loaded) return;
    let active = true;
    const run = async () => {
      const queued = Array.from({ length: 180 }, (_, i) => i + 1).filter(
        (n) => n !== day && read(frenchKey(owner, n), null),
      );
      for (const n of queued) {
        if (!active) return;
        try {
          const saved = await flush(owner, n);
          if (active && saved) {
            set((old) => [saved, ...(old || []).filter((v) => v.day !== n)]);
            note("Synced day " + n);
          }
        } catch (e) {
          if (active && e instanceof Conflict)
            conflict((old) => ({ ...old, [n]: e.remote }));
          else if (active) note("Offline draft · Retry sync when connected");
        }
      }
    };
    void run();
    window.addEventListener("online", run);
    return () => {
      active = false;
      window.removeEventListener("online", run);
    };
  }, [loaded, day, owner, pending]);
  const lookup = (n: number) => lessons?.find((l) => l.day === n);
  const next =
    Array.from({ length: 180 }, (_, i) => i + 1).find(
      (n) => !done(lookup(n)),
    ) || 180;
  const count = lessons?.filter((l) => l.day <= 180 && done(l)).length || 0;
  function open(n: number) {
    stopVoice();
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
          {syncNote && (
            <button className="tool" onClick={() => refresh((n) => n + 1)}>
              {syncNote} · Retry
            </button>
          )}
          {Object.keys(conflicts)
            .filter((n) => read(frenchKey(owner, +n), null))
            .map((n) => (
              <B key={n} onClick={() => open(+n)}>
                Compare copies · lesson {n}
              </B>
            ))}
          <section className="rounded-3xl bg-blue-950 text-white p-6 space-y-4">
            <span className="uppercase tracking-widest text-sm">
              French · 60 minutes a day
            </span>
            <h1 className="text-3xl font-bold">French language</h1>
            <p>
              Aim for A1 in 120 study days, then spend 60 days building towards
              A2. Each unit takes four days with two short lessons on days one
              and three.
            </p>
            <p className="rounded-xl bg-white/10 p-3">
              {count === 180
                ? "A1 lessons complete. Check all four skills before moving on."
                : "Study day " + studyDay(next) + " of 120 · " + hourPlan(next)}
            </p>
            <progress
              className="w-full accent-sky-400"
              value={count}
              max={180}
            />
            <p>{count} / 180 lessons complete</p>
            <B variant="secondary" onClick={() => open(next)}>
              {count === 180 ? "Revisit" : "Continue"} lesson {next} ·{" "}
              {units[Math.floor((next - 1) / 6)].name} →
            </B>
          </section>
          <Speaker french />
          <FrenchTools owner={owner} lessons={lessons} />
          {count === 180 && <FrenchBridge owner={owner} />}
          <Checkpoints owner={owner} lessons={lessons} />
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <button
                key={i}
                aria-pressed={i === month}
                className="rounded-xl p-3 bg-white aria-pressed:bg-blue-900 aria-pressed:text-white"
                onClick={() => select(i)}
              >
                Days {i * 20 + 1}–{i * 20 + 20}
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
                      {done(lookup(n)) ? "✓ " : ""}Lesson {n}
                      <small className="block">
                        {i === 5
                          ? "Review"
                          : lookup(n)
                            ? "Resume"
                            : "Day " + studyDay(n)}
                      </small>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {count < 180 && (
            <details className={card}>
              <summary>Preview days 121–180 · Towards A2</summary>
              <FrenchBridge owner={owner} />
            </details>
          )}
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
  const [remote, compare] = useState<Lesson>(),
    [again, retry] = useState(0);
  const pos = (day - 1) % 6,
    unit = units[Math.floor((day - 1) / 6)],
    review = pos === 5;
  const main = review ? 0 : pos,
    hear = (main + (review ? 4 : 2)) % 5;
  const [sentence, meaning] = unit.pairs[main],
    sound = unit.pairs[hear][0];
  const wordCount = lesson.written.trim().split(/\s+/).filter(Boolean).length;
  const target = review && day >= 150 ? 40 : review ? 10 : 1;
  const receipt = useRef<Lesson | undefined>(undefined);
  function patch(v: Partial<Lesson>) {
    const revision = receipt.current?.revision ?? lesson.revision;
    const updated = { ...lesson, revision, ...v };
    if (done(updated) && !done(lesson)) note(owner, "French", unit.name);
    change(updated);
    set(
      store(key, updated)
        ? "Draft saved · Sync pending"
        : "Storage full. Keep this page open.",
    );
  }
  const [sending, send] = useState(false);
  async function save(advance: boolean) {
    if (remote || sending) return;
    if (!read(key, null) && !store(key, lesson)) {
      set("Storage full. Keep this lesson open.");
      return;
    }
    send(true);
    try {
      const saved = await flush(owner, day);
      if (!saved) return;
      receipt.current = saved;
      onSave(saved);
      change(read<Lesson | null>(key, null) ?? saved);
      set("Saved to account");
      if (advance) open(endOfDay(day) ? 0 : day + 1);
    } catch (e) {
      if (e instanceof Conflict) compare(e.remote);
      set("Draft on this device · Retry sync");
    } finally {
      send(false);
    }
  }
  useEffect(() => {
    const online = () => retry((i) => i + 1);
    window.addEventListener("online", online);
    let active = true;
    const timer = setTimeout(async () => {
      if (remote || sending || !read(key, null)) return;
      try {
        const saved = await flush(owner, day);
        if (saved) receipt.current = saved;
        if (!saved || !active) return;
        onSave(saved);
        change(read<Lesson | null>(key, null) ?? saved);
        set("Saved to account");
      } catch (e) {
        if (!active) return;
        if (e instanceof Conflict) compare(e.remote);
        set("Draft on this device · Retry sync");
      }
    }, 900);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [owner, day, lesson, key, again, remote, sending, onSave]);
  useEffect(() => () => stopVoice(), []);
  function play(text: string, rate: number) {
    audioFail(false);
    void narrate(text, "french", "fr", rate < 0.8 ? 0.78 : 1).then((ok) =>
      audioFail(!ok),
    );
  }
  const missing = skills.filter((s) => !lesson[s]);
  const saving = sending || !!remote;
  return (
    <>
      <header className="space-y-2">
        <p className="text-sm font-bold text-blue-800 uppercase tracking-widest">
          A1 · Study day {studyDay(day)}/120 · Lesson {day}/180 ·{" "}
          {review ? "Unit review" : "Daily lesson"}
        </p>
        <h1 className="text-3xl font-bold">{unit.name}</h1>
        <p className="text-sm">{hourPlan(day)}</p>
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
      {remote && (
        <section className={card} role="alert">
          <strong>Another device saved lesson {day}</strong>
          {[lesson, remote].map((v, i) => (
            <p key={i} className="break-words">
              {i ? "Account" : "Device"} ·{" "}
              {skills.filter((k) => v[k]).join(", ") || "No skills checked"} ·{" "}
              {v.written} · {v.spoken}
            </p>
          ))}
          <B
            onClick={() => {
              store(key + ":backup", lesson);
              store(key, null);
              onSave(remote);
              receipt.current = remote;
              change(remote);
              compare(undefined);
              set("Using account copy");
            }}
          >
            Use account
          </B>
          <B
            variant="secondary"
            onClick={() => {
              store(key + ":backup", remote);
              compare(undefined);
              patch({ revision: remote.revision });
            }}
          >
            Keep device
          </B>
        </section>
      )}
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
          <Speaker french />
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
          <p className="text-sm text-ink-muted">Speaking completion is self-reported. {lesson.spoken?"Transcript available for comparison.":"No transcript yet."} This check does not grade pronunciation.</p>
        </section>
        <FrenchLab
          day={day}
          model={sentence}
          spoken={lesson.spoken}
          disabled={recording}
        />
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
          <WritingHelp
            day={day}
            value={lesson.written}
            model={sentence}
            task={review ? unit.task : meaning}
          />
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
          {status || "Changes sync automatically when online."}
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
            {endOfDay(day) ? "Finish study day" : "Save & next"}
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
function matches(value: string, expected: string) {
  const alternate: Record<string, string[]> = {
    "Comment vous appelez-vous ?": ["Vous vous appelez comment ?"],
    "Comment allez-vous ?": ["Vous allez comment ?"],
    "C’est combien ?": ["Combien ça coûte ?"],
    "Je voudrais un café.": ["J’aimerais un café."],
    "Où est la gare ?": ["Où se trouve la gare ?"],
    "Quelle heure est-il ?": ["Il est quelle heure ?"],
    "Je voudrais prendre rendez-vous.": ["J’aimerais prendre rendez-vous."],
    "Quel âge avez-vous ?": ["Vous avez quel âge ?"],
  };
  return [expected, ...(alternate[expected] || [])].some(
    (v) => normalize(value) === normalize(v),
  );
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
        onClick={() => (matches(value, expected) ? mark() : set(value))}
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
