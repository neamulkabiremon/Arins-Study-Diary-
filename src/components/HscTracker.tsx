"use client";
import { useEffect, useRef, useState } from "react";
import { flushQuiz, pendingKey } from "@/lib/hsc-quiz";
import { useHscSync } from "./useHscSync";
import { useDiary } from "@/lib/diary-store";
import { getSessionUser } from "@/lib/session";
import { read, store } from "@/lib/practice";
import {
  dailyChapters,chapters,
  initialTracker,
  latest,
  papers,
  queue,
  stats,
  subjects,
  until,
  type Entry,
  type Tracker,
  type Unit,
} from "@/lib/hsc";
import { JanuaryGuide } from "./JanuaryGuide";
import { HscAssessment } from "./HscAssessment";
import { DraftStep } from "./DraftStep";
import { Button } from "./ui/Button";

export function HscTracker() {
  const { demoMode, todayDate } = useDiary();
  const user = getSessionUser(),
    owner = demoMode ? "demo" : user?.id;
  if (!owner) return null;
  return (
    <TrackerView
      key={owner}
      owner={owner}
      today={todayDate}
      personal={user?.role === "arin"}
    />
  );
}
function TrackerView({
  owner,
  today,
  personal,
}: {
  owner: string;
  today: string;
  personal: boolean;
}) {
  const key = "practice:" + owner + ":hsc2027";
  const [data, set] = useState<Tracker | null>(() => read(key, null)),
    [paper, pick] = useState(papers[0]),
    [filter, search] = useState("All"),
    [edit, editing] = useState(false),
    [target, assess] = useState(""),
    [error, warn] = useState("");
  const { status: syncStatus, retry } = useHscSync(owner, key, set);
  const [jump,setJump]=useState(()=>typeof window==="undefined"?null:new URLSearchParams(location.search).get("chapter"));
  useEffect(()=>{
    if(!jump||!data)return;
    const match=papers.flatMap(p=>chapters(data,p)).find(u=>u.key===jump&&!u.e.hidden);
    if(match){pick(match.p);assess(match.key);requestAnimationFrame(()=>anchor.current?.scrollIntoView({block:"start"}))}
    setJump(null)
  },[jump,data]);
  const indicator = (
    <div role="status" className="text-sm text-ink-muted">
      <button onClick={retry} className="py-2">
        {syncStatus}
      </button>
      {error && <p>{error}</p>}
    </div>
  );
  const [guide, toggleGuide] = useState(
    () =>
      personal &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("guide") === "1",
  );
  const [fromGuide, setFromGuide] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function resumePending() {
      const prefix = pendingKey(owner, "");
      for (const k of Object.keys(localStorage))
        if (k.startsWith(prefix))
          void flushQuiz(owner, k.slice(prefix.length)).catch(() => {
            /* Keep pending answers for retry. */
          });
    }
    resumePending();
    window.addEventListener("online", resumePending);
    return () => window.removeEventListener("online", resumePending);
  }, [owner]);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key) set(read(key, null));
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);
  function save(next: Tracker) {
    if (!store(key, next)) {
      warn(
        "Device full. Change not saved. Export your progress before clearing space.",
      );
      return false;
    }
    warn("");
    set(next);
    retry();
    return true;
  }
  if (!data)
    return (
      <section className="rounded-3xl bg-lavender-soft p-5 space-y-3">
        <p className="text-sm font-semibold text-lavender-deep">
          JASHORE BOARD · SCIENCE
        </p>
        <h2 className="font-display text-2xl">HSC 2027 · GPA 5</h2>
        <p>
          Track your books, three revision rounds and chapter assessments across
          seven subjects.
        </p>
        {indicator}
        <Button
          disabled={syncStatus === "Checking account…"}
          onClick={() =>
            save({ ...initialTracker(), estimate: personal ? 60 : 0 })
          }
        >
          Set up my HSC tracker
        </Button>
      </section>
    );
  const list = papers.flatMap((p) => chapters(data, p)),
    active = list.filter((x) => !x.e.hidden),
    all = stats(list),
    days = until(data.deadline, today);
  const rows = list.filter((x) => x.p.id === paper.id),
    book = stats(rows),
    upcoming = queue(active),
    current = list.find((x) => x.key === target);
  const next = upcoming[0];
  function patch(u: Unit, part: Partial<Entry>) {
    return save({
      ...data!,
      entries: { ...data!.entries, [u.key]: { ...u.e, ...part } },
    });
  }
  function open(u: Unit) {
    assess(u.key);
    requestAnimationFrame(() =>
      anchor.current?.scrollIntoView({ block: "start" }),
    );
  }
  function choose(id: string) {
    setFromGuide(false);
    pick(papers.find((p) => p.id === id)!);
    search("All");
    editing(false);
    assess("");
  }
  function status(u: Unit) {
    const a = latest(u.e, "Paper");
    return !a
      ? "No paper score"
      : a.points / a.total < 0.8
        ? "Retry paper"
        : "Target met";
  }
  return (
    <section aria-label="HSC tracker" className="space-y-4">
      {indicator}
      <section className="panel space-y-2">
        <h2 className="text-xl font-bold">Today’s chapter plan</h2>
        <p className="text-sm">Weak scores, starred chapters and spaced reviews · {days&&data.deadline>=today?days+" days to your test":"Check your next milestone"}</p>
        {dailyChapters(active,data.deadline,today).map(({u,reason})=><button className="block w-full p-3 rounded-xl bg-lavender-soft text-left" key={u.key} onClick={()=>{choose(u.p.id);open(u)}}><strong className="block">{u.p.subject} {u.p.part} · {u.title}</strong>{reason} →</button>)}
      </section>
      {personal && (
        <button
          className="tool"
          aria-expanded={guide}
          onClick={() => toggleGuide(!guide)}
        >
          {guide
            ? "Hide January guide"
            : "January test · Teacher suggestions →"}
        </button>
      )}
      {guide && (
        <JanuaryGuide
          mocks={data.mocks ?? []}
          saveMock={(m) => save({ ...data, mocks: [...(data.mocks ?? []), m] })}
          owner={owner}
          today={today}
          active={active}
          open={(u) => {
            choose(u.p.id);
            setFromGuide(true);
            open(u);
          }}
          log={(u, a) => patch(u, { scores: [...u.e.scores, a] })}
        />
      )}
      <div className="rounded-3xl bg-lavender-soft p-5 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="text-sm font-semibold text-lavender-deep">
            JASHORE · HSC 2027
          </span>
          <strong className="rounded-full bg-card px-3 py-1 text-sm">
            Goal · GPA 5
          </strong>
        </div>
        <h2 className="font-display text-2xl">My science syllabus</h2>
        <div className="grid grid-cols-2 gap-2">
          {all.passes.map((n, i) => (
            <div key={i} className="bg-card rounded-xl p-3">
              <p className="text-sm">{i ? "Revision " + i : "First reading"}</p>
              <strong className="text-lg">
                {n}/{all.total}
              </strong>
              <progress
                aria-label={i ? "Revision " + i : "First reading"}
                className="w-full h-2 accent-leaf"
                value={n}
                max={all.total || 1}
              />
            </div>
          ))}
        </div>
        <p className="text-sm">
          {all.coverage}% checked · Starting estimate {data.estimate}%. Chapters
          and skills count equally.
        </p>
        <div className="rounded-xl bg-card p-3">
          <p className="font-semibold">School test · {data.deadline}</p>
          {!days ? (
            <p>School test date reached. Set the next milestone below.</p>
          ) : !all.total ? (
            <p>Restore at least one chapter in Edit list.</p>
          ) : !data.confirmed ? (
            <div>
              <p>
                {days} study days left.{" "}
                {data.estimate > 0
                  ? "Your starting estimate leaves about " +
                    Math.round((all.total * (100 - data.estimate)) / 100) +
                    " units to read if each counts equally."
                  : ""}
              </p>
              <p className="text-sm mt-2">
                Tick completed chapters below. Log any earlier reviews with
                R1–R3. Dates show when you logged them. Star the topics that
                need attention first.
              </p>
              <button
                className="tool"
                onClick={() =>
                  document.getElementById("books")?.scrollIntoView()
                }
              >
                Go to books ↓
              </button>
              <Button
                variant="secondary"
                onClick={() => save({ ...data, confirmed: true })}
              >
                Confirm starting progress
              </Button>
            </div>
          ) : !all.remaining ? (
            <p>Three revision rounds complete.</p>
          ) : (
            <>
              <p>
                {days} study days · {all.total - all.passes[0]} first readings
                and {all.remaining - all.total + all.passes[0]} review passes
                remaining.
              </p>
              <details className="mt-2">
                <summary>Check the pace</summary>
                <p>
                  Finishing everything would take{" "}
                  {Math.ceil(all.remaining / days)} chapter passes per day,
                  including revisions. That is a workload estimate, not a quota.
                  Prioritize the test syllabus, starred topics and weak paper
                  results. Move longer reviews to your next milestone if needed.
                </p>
              </details>
            </>
          )}
        </div>
        <details>
          <summary>Dates, estimate &amp; books</summary>
          <form
            className="space-y-2 mt-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              save({
                ...data,
                deadline: String(f.get("deadline")),
                estimate: Number(f.get("estimate")),
              });
            }}
          >
            <label className="block">
              School test starts
              <input
                className="field"
                type="date"
                min="2026-01-01"
                max="2030-12-31"
                name="deadline"
                defaultValue={data.deadline}
                required
              />
            </label>
            <label className="block">
              Starting estimate (%)
              <input
                className="field"
                name="estimate"
                type="number"
                min="0"
                max="100"
                defaultValue={data.estimate}
                required
              />
            </label>
            <Button type="submit">Save goal</Button>
          </form>
          <p className="mt-2 text-sm">
            ২০২৬–২৭ · একাদশ–দ্বাদশ শ্রেণি. This editable starter list includes
            language skills as well as chapters. Match it to your edition and
            college test syllabus using Edit list. The test date is separate
            from the national routine.
          </p>
          <a
            className="tool underline"
            target="_blank"
            rel="noreferrer"
            href="https://www.jessoreboard.gov.bd/index.php/site/notice/6"
          >
            Jashore HSC notices ↗
          </a>
        </details>
      </div>
      <div className="panel space-y-2">
        <h3 className="font-display text-xl">Exam evidence</h3>
        <p>
          {all.tested}/{all.total} chapters tested on papers ·{" "}
          {all.marks === null
            ? "No marks yet"
            : all.marks + "% of marks earned"}
        </p>
        <p className="text-sm text-ink-muted">
          Latest self-marked paper per chapter, weighted by marks. Untested
          dailyChapters,chapters, AI quizzes and recall are excluded. 80% is a practice
          target, not a GPA prediction.
        </p>
        {next && (data.confirmed || next.e.priority) && (
          <div className="border-t border-lavender-soft pt-3">
            <p className="font-semibold text-leaf">
              Next ·{" "}
              {next.e.priority
                ? "Priority"
                : !next.e.done
                  ? "First reading"
                  : status(next) === "Retry paper"
                    ? "Review mistakes"
                    : !latest(next.e, "Paper")
                      ? "Try a paper"
                      : "Revise"}
            </p>
            <p>
              {next.p.subject} {next.p.part || ""} · {next.title}
            </p>
            <DraftStep
              title={
                next.p.subject +
                " " +
                (next.p.part || "") +
                " · " +
                (!next.e.done ? "Read " : "Review ") +
                next.title
              }
              label="Add to tomorrow’s draft →"
            />
          </div>
        )}
      </div>
      <div
        id="books"
        className="scroll-mt-24 grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {subjects.map((name) => {
          const group = stats(list.filter((u) => u.p.subject === name));
          return (
            <button
              key={name}
              aria-pressed={paper.subject === name}
              className="text-left border border-lavender-soft rounded-2xl p-3 bg-card aria-pressed:border-lavender aria-pressed:bg-lavender-soft"
              onClick={() => choose(papers.find((p) => p.subject === name)!.id)}
            >
              <strong>{name}</strong>
              <p className="text-sm">
                {group.passes[0]}/{group.total} read
              </p>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        {papers
          .filter((p) => p.subject === paper.subject)
          .map((p) => (
            <button
              className="tool"
              key={p.id}
              aria-pressed={paper.id === p.id}
              onClick={() => choose(p.id)}
            >
              {p.part ? "Paper " + p.part : "ICT"}
            </button>
          ))}
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="scroll-mt-24" ref={anchor}>
        {current ? (
          <HscAssessment
            key={current.key + String(fromGuide)}
            fromGuide={fromGuide}
            unit={current}
            owner={owner}
            date={today}
            close={() => {
              assess("");
              setFromGuide(false);
              if (fromGuide)
                requestAnimationFrame(() =>
                  document.getElementById("guide")?.scrollIntoView(),
                );
            }}
            record={(a) => patch(current, { scores: [...current.e.scores, a] })}
          />
        ) : (
          <>
            <div className="flex justify-between gap-2 items-center">
              <h3 className="font-display text-xl">
                {paper.subject} {paper.part || ""}
              </h3>
              <button className="tool" onClick={() => editing(!edit)}>
                {edit ? "Done editing" : "Edit list"}
              </button>
            </div>
            <p className="text-sm">
              {book.passes[0]}/{book.total} read · {book.passes[3]} revised 3× ·{" "}
              {book.tested} paper-tested
            </p>
            {edit ? (
              <form
                className="flex gap-2 my-3"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  const name = String(
                    new FormData(ev.currentTarget).get("name"),
                  ).trim();
                  if (
                    name &&
                    save({
                      ...data,
                      extra: {
                        ...data.extra,
                        [paper.id]: [...(data.extra[paper.id] ?? []), name],
                      },
                    })
                  )
                    ev.currentTarget.reset();
                }}
              >
                <input
                  className="field min-w-0"
                  name="name"
                  maxLength={90}
                  placeholder="Missing chapter"
                  aria-label="Missing chapter"
                  required
                />
                <Button type="submit">Add</Button>
              </form>
            ) : (
              <select
                className="field my-3"
                aria-label="Filter chapters"
                value={filter}
                onChange={(ev) => search(ev.target.value)}
              >
                {[
                  "All",
                  "Unread",
                  "Revisions due",
                  "No paper score",
                  "Retry paper",
                  "Target met",
                  "Priority",
                ].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            )}
            {rows
              .filter(
                (u) =>
                  edit ||
                  (!u.e.hidden &&
                    (filter === "All" ||
                      filter === status(u) ||
                      (filter === "Priority" && u.e.priority) ||
                      (filter === "Unread" && !u.e.done) ||
                      (filter === "Revisions due" &&
                        u.e.done &&
                        u.e.reviews.length < 3))),
              )
              .map((u) => {
                const { e } = u,
                  a = latest(e, "Paper");
                return (
                  <article
                    className="rounded-2xl bg-card p-3 border border-lavender-soft mb-2"
                    key={u.key}
                  >
                    {edit ? (
                      <>
                        <input
                          className="field"
                          aria-label={"Chapter " + (u.index + 1)}
                          defaultValue={u.title}
                          maxLength={90}
                          onBlur={(ev) => {
                            if (ev.target.value.trim())
                              patch(u, { name: ev.target.value.trim() });
                          }}
                        />
                        <button
                          className="tool"
                          onClick={() => patch(u, { hidden: !e.hidden })}
                        >
                          {e.hidden ? "Restore" : "Exclude from syllabus"}
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <label className="flex flex-1 items-center gap-3 min-h-11 break-words">
                            <input
                              className="size-5 shrink-0 accent-leaf"
                              type="checkbox"
                              checked={!!e.done}
                              onChange={(ev) => {
                                if (ev.target.checked)
                                  patch(u, { done: today });
                                else if (
                                  !e.reviews.length ||
                                  confirm(
                                    "Clear the reading and revision dates? Assessment history stays.",
                                  )
                                )
                                  patch(u, { done: undefined, reviews: [] });
                              }}
                            />
                            <strong>
                              {u.index + 1}. {u.title}
                            </strong>
                          </label>
                          <button
                            className="tool text-xl"
                            aria-label={"Prioritize " + u.title}
                            aria-pressed={!!e.priority}
                            onClick={() => patch(u, { priority: !e.priority })}
                          >
                            {e.priority ? "★" : "☆"}
                          </button>
                        </div>
                        <p className="text-sm text-ink-muted">
                          {status(u)} {a && "· " + a.points + "/" + a.total}{" "}
                          {e.scores.length > 0 &&
                            " · " + e.scores.length + " attempts"}
                        </p>
                        <div className="flex flex-wrap gap-2 items-center">
                          {[0, 1, 2].map((i) => (
                            <button
                              key={i}
                              className="rounded-xl px-3 min-h-11 bg-ivory aria-pressed:bg-leaf-soft disabled:opacity-60"
                              disabled={
                                !e.done ||
                                i > e.reviews.length ||
                                i < e.reviews.length - 1
                              }
                              aria-pressed={!!e.reviews[i]}
                              onClick={() => {
                                if (!e.reviews[i])
                                  patch(u, { reviews: [...e.reviews, today] });
                                else if (confirm("Undo this revision log?"))
                                  patch(u, { reviews: e.reviews.slice(0, -1) });
                              }}
                            >
                              {e.reviews[i] ? "✓ " : ""}R{i + 1}
                            </button>
                          ))}
                          <button
                            className="tool ml-auto"
                            onClick={() => open(u)}
                          >
                            Assess →
                          </button>
                        </div>
                        {e.done && (
                          <p className="text-xs text-ink-muted">
                            Read {e.done}{" "}
                            {e.reviews.map(
                              (d, i) => " · R" + (i + 1) + " " + d,
                            )}
                          </p>
                        )}
                      </>
                    )}
                  </article>
                );
              })}
          </>
        )}
      </div>
      <div className="text-sm text-ink-muted">
        {indicator}
        Each included chapter or skill counts equally.
      </div>
    </section>
  );
}
