"use client";
import dynamic from "next/dynamic";
import {StudySync} from "@/components/StudySync";
const WeeklyCoach=dynamic(()=>import("@/components/WeeklyCoach"),{ssr:false});
const DailyPractice=dynamic(()=>import("@/components/DailyPractice"),{ssr:false});
import { CareerLinks,usePracticeFlags } from "@/components/PracticeLinks";
import {useStudyLanguage} from "@/lib/study-language";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
import { apiFrogChat } from "@/lib/api";
import {
  after,
  getPractice,
  rate,
  read,
  store,
  type Card,
} from "@/lib/practice";
import { Button } from "@/components/ui/Button";
import { DraftStep } from "@/components/DraftStep";

type Test = {
  ids: string[];
  answer: string;
  correct: number;
  end: number;
  count: number;
};
export default function Practice() {
  const { demoMode } = useDiary(),
    owner = demoMode ? "demo" : getSessionUser()?.id;
  return owner ? <Desk key={owner} owner={owner} /> : null;
}
function Desk({ owner }: { owner: string }) {
  const {t:tr}=useStudyLanguage();
  const access=usePracticeFlags(owner==="demo");
  const hsc=owner==="demo"||access.flags.hsc;
  const { key, history } = getPractice(owner);
  const [cards, change] = useState(() => getPractice(owner).cards),
    [test, setTest] = useState<Test | null>(() => read(key + "test", null)),
    [show, reveal] = useState(false),
    [clock, time] = useState(Date.now()),
    [error, warn] = useState(""),
    [pending, wait] = useState(false),
    [preview, review] = useState<Card[]>([]),
    [garden, toggle] = useState(() => read(key + "garden", true)),
    [notes, edit] = useState(
      () => sessionStorage.getItem("frogo:extract:" + owner) || "",
    );
  useEffect(() => {
    sessionStorage.removeItem("frogo:extract:" + owner);
  }, [owner]);
  const end = test?.end;
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => time(Date.now()), 1000);
    return () => clearInterval(id);
  }, [end]);
  const due = cards
      .filter((c) => c.due <= after(0))
      .sort((a, b) => a.due.localeCompare(b.due)),
    mistakes = cards.filter((c) => c.mistake);
  const current = cards.find((c) => c.id === test?.ids[0]),
    seconds = Math.max(0, Math.ceil(((end || 0) - clock) / 1000));
  function save(next: Card[]) {
    if (!store(key + "cards", next)) {
      warn("Device storage is full. Your changes were not saved.");
      return false;
    }
    change(next);
    return true;
  }
  function resume(t: Test | null) {
    if (!store(key + "test", t))
      warn("Could not save this session on the device.");
    setTest(t);
  }
  function begin(list: Card[], mock = false) {
    time(Date.now());
    reveal(false);
    resume({
      ids: list.map((c) => c.id),
      answer: "",
      correct: 0,
      end: mock ? Date.now() + 600000 : 0,
      count: list.length,
    });
  }
  function mark(pass: boolean) {
    if (!test || !current) return;
    const result = rate(current, pass);
    if (!save(cards.map((c) => (c.id === result.id ? result : c)))) return;
    store(
      key + "attempts",
      [
        {
          date: after(0),
          id: result.id,
          subject: current.subject,
          pass,
          answer: test.answer,
        },
        ...read<unknown[]>(key + "attempts", []),
      ].slice(0, 500),
    );
    reveal(false);
    resume({
      ...test,
      ids: test.ids.slice(1),
      answer: "",
      correct: test.correct + Number(pass),
    });
  }
  function card(
    q: string,
    a: string,
    subject: string,
    source: string,
    mistake = false,
  ): Card {
    return {
      id: crypto.randomUUID(),
      q,
      a,
      subject,
      source,
      mistake,
      attempts: 0,
      wins: 0,
      due: after(0),
    };
  }
  async function generate() {
    wait(true);
    warn("");
    review([]);
    try {
      let answer = "";
      await apiFrogChat(
        {
          message:
            "Create up to five study flashcards based strictly on these notes. Respond with only a JSON array of objects with fields q, a, subject, source. Use the language of the notes. source must be a short verbatim excerpt. Do not take actions. Notes follow.\n" +
            notes,
          mode: "study",
          temporary: true,
          useDiaryContext: false,
        },
        {
          onDone: (r) => {
            answer = r.message.content;
          },
        },
      );
      const items = JSON.parse(
        answer.slice(answer.indexOf("["), answer.lastIndexOf("]") + 1),
      );
      const valid = items
        .filter(
          (x: Record<string, string>) =>
            x &&
            ["q", "a", "subject", "source"].every(
              (f) => typeof x[f] === "string" && x[f].trim(),
            ) &&
            notes.includes(x.source),
        )
        .slice(0, 5);
      if (!valid.length) throw Error();
      review(
        valid.map((x: Record<string, string>) =>
          card(x.q, x.a, x.subject, x.source),
        ),
      );
    } catch {
      warn(
        "Could not verify the generated cards. Try shorter notes or add a card manually.",
      );
    } finally {
      wait(false);
    }
  }
  const attempts = read<{ pass: boolean; date: string; subject: string }[]>(
    key + "attempts",
    [],
  );
  const recent = attempts.filter((a) => a.date >= after(-6)),
    sessions = history.filter((h) => h.date >= after(-6));
  const growth =
    history.filter((h) => h.seconds >= 60 || h.finished).length +
    attempts.filter((a) => a.pass).length;
  const best = Math.max(read(key + "growth", 0), growth);
  useEffect(() => {
    store(key + "growth", best);
  }, [best, key]);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-sm font-semibold text-leaf">YOUR STUDY SPACE</p>
        <h1 className="font-display text-3xl">{tr("Practice")}</h1>
        <p>
          {due.length} due · {mistakes.length} {mistakes.length===1?"mistake":"mistakes"} · {cards.length} {cards.length===1?"card":"cards"}
        </p>
      </header>
      {!test&&owner!=="demo"&&<DailyPractice owner={owner} flags={access.flags} due={due.length} onReview={()=>begin(due.slice(0,5))}/>}
      {!test&&owner!=="demo"&&(access.flags.french||access.flags.interview)&&<WeeklyCoach owner={owner} french={access.flags.french} interview={access.flags.interview}/>}
      <StudySync owner={owner} resource="cards" value={cards} apply={v=>{if(Array.isArray(v))save(v as Card[])}}/>
      {!test&&hsc&&getSessionUser()?.role==="arin"&&<Link href="/practice/hsc?guide=1" className="block rounded-2xl bg-ivory border border-lavender-soft p-4">
        <span className="text-sm font-semibold text-leaf">JANUARY TEST · GOAL 50+</span>
        <strong className="block text-xl">আজ কী পড়ব? →</strong>
        Teacher suggestions, MCQs and written practice for 13 papers
      </Link>}
      {!test && owner !== "demo" && <CareerLinks {...access} />}
      {!test&&hsc&&<Link href="/practice/hsc" className="block rounded-2xl bg-lavender-soft p-4 text-lavender-deep"><strong className="block text-lg">HSC 2027 · Science →</strong>Jashore Board · Chapter tracker, 3 revisions &amp; assessments</Link>}
      {error && <p role="alert">{error}</p>}
      {test ? (
        <section className="panel space-y-4">
          {current && (!end || seconds > 0) ? (
            <>
              <p>
                Question {test.count - test.ids.length + 1} of {test.count} ·{" "}
                {current.subject} {end ? timer(seconds) : ""}
              </p>
              <h2 className="text-xl font-semibold break-words">{current.q}</h2>
              <textarea
                className="field"
                aria-label="Your answer"
                placeholder="Recall it before revealing…"
                maxLength={500}
                value={test.answer}
                onChange={(e) => resume({ ...test, answer: e.target.value })}
              />
              {show ? (
                <>
                  <p className="rounded-xl bg-leaf-soft p-4 whitespace-pre-wrap break-words">
                    {current.a}
                  </p>
                  {current.source && (
                    <blockquote className="text-sm break-words">
                      {current.source}
                    </blockquote>
                  )}
                  <div className="flex gap-3">
                    <Button variant="secondary" onClick={() => mark(false)}>
                      Review tomorrow
                    </Button>
                    <Button onClick={() => mark(true)}>Got it</Button>
                  </div>
                </>
              ) : (
                <Button onClick={() => reveal(true)}>Reveal answer</Button>
              )}
              <button
                className="tool"
                onClick={() => {
                  if (confirm("End this round? Reviewed answers stay saved."))
                    resume(null);
                }}
              >
                End round
              </button>
            </>
          ) : (
            <>
              <h2 className="font-display text-2xl">
                {test.ids.length ? "Time’s up" : "Round complete"}
              </h2>
              <p>
                {test.correct} of {test.count} recalled · {test.ids.length}{" "}
                unanswered
              </p>
              <Button onClick={() => resume(null)}>Back to practice</Button>
            </>
          )}
        </section>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!due.length}
              onClick={() => begin(due.slice(0, 5))}
            >
              {tr("Review due cards")}
            </Button>
            <Button
              variant="secondary"
              disabled={!mistakes.length}
              onClick={() => begin(mistakes)}
            >
              {tr("Retry mistakes")}
            </Button>
            <Button
              variant="secondary"
              disabled={!cards.length}
              onClick={() =>
                begin(
                  [...cards].sort(() => Math.random() - 0.5).slice(0, 10),
                  true,
                )
              }
            >
              {tr("10 min mock")}
            </Button>
          </div>
          <details className="panel" open={!cards.length && !notes}>
            <summary>Add a flashcard or mistake</summary>
            <form
              className="grid gap-3 mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const val = (k: string) => String(form.get(k) || "").trim();
                if (!val("question") || !val("answer")) return;
                if (
                  save([
                    ...cards,
                    card(
                      val("question"),
                      val("answer"),
                      val("subject") || "General",
                      val("source"),
                      form.has("mistake"),
                    ),
                  ])
                )
                  e.currentTarget.reset();
              }}
            >
              {["Subject", "Question", "Answer", "Source"].map((label) => (
                <label key={label}>
                  {label}
                  <input
                    className="field"
                    name={label.toLowerCase()}
                    maxLength={700}
                    required={["Question", "Answer"].includes(label)}
                  />
                </label>
              ))}
              <label>
                <input type="checkbox" name="mistake" /> Add to mistake notebook
              </label>
              <Button type="submit">Save card</Button>
            </form>
          </details>
          {owner !== "demo" && (
            <details className="panel" open={!!notes}>
              <summary>Make cards from notes with Frog AI</summary>
              <p className="text-sm my-3">
                Generating sends this text to Frog AI. Check answers against the
                quoted notes before saving.
              </p>
              <textarea
                aria-label="Study notes"
                className="field"
                rows={5}
                maxLength={5000}
                value={notes}
                onChange={(e) => edit(e.target.value)}
              />
              <Button disabled={!notes.trim() || pending} onClick={generate}>
                {pending ? "Reading notes…" : "Generate preview"}
              </Button>
              {preview.map((c) => (
                <div className="my-4 break-words" key={c.id}>
                  <strong>{c.q}</strong>
                  <p>{c.a}</p>
                  <blockquote className="text-sm">“{c.source}”</blockquote>
                  <button
                    className="tool"
                    onClick={() => {
                      if (save([...cards, c]))
                        review(preview.filter((x) => x !== c));
                    }}
                  >
                    Save this card
                  </button>
                </div>
              ))}
            </details>
          )}
          {cards.length > 0 && (
            <details className="panel">
              <summary>Card library · {cards.length}</summary>
              {cards.map((c) => (
                <div
                  key={c.id}
                  className="py-3 border-b border-lavender-soft break-words"
                >
                  <p>
                    {c.subject} · {c.due} {c.mistake ? "· Retry" : ""}
                  </p>
                  <strong>{c.q}</strong>
                  <div>
                    <button className="tool" onClick={() => begin([c])}>
                      {tr("Practice")}
                    </button>
                    <button
                      className="tool"
                      onClick={() => {
                        if (confirm("Delete this card?"))
                          save(cards.filter((v) => v !== c));
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      <section className="panel space-y-3">
        <h2 className="font-display text-xl">{tr("Your last seven days")}</h2>
        <p>
          {Math.floor(sessions.reduce((n, h) => n + h.seconds, 0) / 60)} focused
          minutes · {recent.filter((a) => a.pass).length}/{recent.length}{" "}
          recalled
        </p>
        {Array.from(new Set(recent.map((a) => a.subject))).map((s) => (
          <p key={s}>
            {s} · {recent.filter((a) => a.subject === s && a.pass).length}/
            {recent.filter((a) => a.subject === s).length} correct
          </p>
        ))}
        {mistakes[0] && (
          <DraftStep
            title={"Retry · " + mistakes[0].q}
            label="Plan a mistake review tomorrow →"
          />
        )}
        {history[0] && (
          <details>
            <summary>Session history</summary>
            {history.slice(0, 20).map((h, i) => (
              <p key={i} className="my-2 break-words">
                {h.date} · {Math.floor(h.seconds / 60)} min · {h.title} ·{" "}
                {h.note}
              </p>
            ))}
          </details>
        )}
      </section>
      <section className="panel">
        <label>
          <input
            type="checkbox"
            checked={garden}
            onChange={() => {
              store(key + "garden", !garden);
              toggle(!garden);
            }}
          />{" "}
          Show my garden
        </label>
        {garden && (
          <div className="rounded-2xl bg-leaf-soft text-center p-5 mt-3 text-leaf">
            <div className="text-4xl leading-relaxed" aria-hidden>
              {["🌱", "🌿", "🌷", "🦋", "🌳", "🌻", "🐸"]
                .slice(0, 1 + Math.floor(best / 3))
                .join(" ")}
            </div>
            <h2 className="font-display text-xl">{best} growth marks</h2>
            <p>
              Earn one for a minute-long session, a finished focus task or a
              correct review. Rest days never remove growth.
            </p>
          </div>
        )}
      </section>
      <p className="text-sm text-ink-muted">
        Flashcard review history and focus sessions stay on this device. Card schedules can sync separately. Recall results are
        self-rated.{" "}
        <Link className="underline" href="/exam">
          Exam studio
        </Link>
      </p>
    </div>
  );
}
function timer(n: number) {
  return " · " + Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
