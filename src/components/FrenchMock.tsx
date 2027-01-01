"use client";
import { useEffect, useState } from "react";
import {
  item,
  minutes,
  oral,
  papers,
  result,
  sections,
  writing,
} from "@/lib/french-mocks";
import { read, store, after } from "@/lib/practice";
import { note } from "@/lib/learning-week";
import { narrate, stopVoice } from "@/lib/narration";
import { Button as B } from "./ui/Button";
import { SpokenAnswer } from "./SpokenAnswer";

const labels = [
  "Nom",
  "Prénom",
  "Date de naissance",
  "Nationalité",
  "Adresse",
  "Ville",
  "Profession",
  "Téléphone",
];
const criteria = [
  ["Form · One per field", 8],
  ["Message covers instructions", 5],
  ["Greeting and register", 2],
  ["Vocabulary", 4],
  ["Grammar", 4],
  ["Organisation", 2],
  ["Introduction", 5],
  ["Asking questions", 5],
  ["Role-play", 5],
  ["Vocabulary", 3],
  ["Grammar", 3],
  ["Intelligibility", 4],
] as const;
type Session = {
  paper: number;
  part: number;
  until: number;
  answers: string[];
  heard: number[];
  form: string[];
  message: string;
  marks: number[];
  spoken: string[];
};
type Log = { paper: number; date: string; scores: number[] };
function blank(paper: number, part = 0): Session {
  return {
    paper,
    part,
    until: Date.now() + minutes[part] * 60000,
    answers: [],
    heard: [],
    form: [],
    message: "",
    marks: [],
    spoken: [],
  };
}
export default function FrenchMock({ owner }: { owner: string }) {
  const key = "practice:" + owner + ":delf";
  const [v, set] = useState(() => read<Session | null>(key, null)),
    [time, tick] = useState(Date.now),
    [error, fail] = useState(""),
    [history, log] = useState(() => read<Log[]>(key + ":log", [])),
    [mic, record] = useState(false),
    [station, select] = useState(0);
  const deadline = v?.until;
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => {
      clearInterval(timer);
      stopVoice();
    };
  }, [deadline]);
  function save(next: Session | null) {
    if (!store(key, next)) fail("Could not save draft. Keep this tab open.");
    set(next);
  }
  if (!v)
    return (
      <div className="space-y-3">
        <p>
          Original solo simulations · 20 min listening, 30 reading, 30 writing,
          10 preparation and 7 speaking. Start each timer separately. Time keeps
          running if you leave.
        </p>
        <p>
          24 comprehension questions. Writing and speaking use a practice
          self-assessment grid. Use fictional details. Drafts and scores stay on
          this device.
        </p>
        <div className="flex flex-wrap gap-2">
          {[0, 1].map((i) => (
            <B
              key={i}
              onClick={() => {
                tick(Date.now());
                save(blank(i));
              }}
            >
              Start paper {i + 1}
            </B>
          ))}
        </div>
        {history.map((l, i) => (
          <p key={i}>
            {l.date} · Paper {l.paper + 1} · Listening / reading / self-rated
            writing / self-rated speaking · {l.scores.join(" / ")} ·{" "}
            {result(l.scores) ? "Practice target met" : "Review needed"}
          </p>
        ))}
        <p role="status">{error}</p>
      </div>
    );
  const { paper, part } = v;
  const left = Math.max(0, Math.ceil((v.until - time) / 1000));
  const expired = !!v.until && !left;
  function patch(p: Partial<Session>) {
    if (v && (!v.until || Date.now() < v.until)) save({ ...v, ...p });
  }
  function fill(
    field: "form" | "answers" | "spoken",
    i: number,
    value: string,
  ) {
    const next = v![field].slice();
    next[i] = value;
    patch({ [field]: next });
  }
  const indices = Array.from({ length: 24 }, (_, i) => i);
  const auto = [0, 12].map(
    (n) =>
      Math.round(
        (indices
          .slice(n, n + 12)
          .filter((i) => v.answers[i] === item(i, paper).answer).length *
          250) /
          12,
      ) / 10,
  );
  const scores = [
    ...auto,
    ...[0, 6].map((i) =>
      v.marks.slice(i, i + 6).reduce((a, b) => a + (b || 0), 0),
    ),
  ];
  const ready = criteria.every(
    ([, max], i) =>
      Number.isInteger(v.marks[i]) && v.marks[i] >= 0 && v.marks[i] <= max,
  );
  const total = scores.reduce((a, b) => a + b, 0).toFixed(1);
  return (
    <div className="space-y-4">
      <h3 className="font-bold">
        Paper {paper + 1} · {sections[part] || "Review"}
      </h3>
      {part < 5 && !v.until ? (
        <B
          onClick={() => {
            tick(Date.now());
            save({ ...v, until: Date.now() + minutes[part] * 60000 });
          }}
        >
          Begin {sections[part]} · {minutes[part]} min
        </B>
      ) : part < 5 ? (
        <>
          <div
            role="timer"
            className="rounded-xl bg-blue-950 text-white p-3 text-center"
          >
            {expired
              ? "Time’s up"
              : Math.floor(left / 60) +
                ":" +
                String(left % 60).padStart(2, "0")}
          </div>
          <fieldset disabled={expired} className="space-y-4 min-w-0">
            {part < 2 &&
              papers[paper].slice(part * 4, part * 4 + 4).map(([text], k) => {
                const doc = k + 4 * part,
                  plays = v.heard[k] || 0;
                return (
                  <div
                    key={doc}
                    className="rounded-xl border p-3 space-y-3"
                    lang="fr"
                  >
                    {part ? (
                      <p className="bg-blue-50 rounded-lg p-3">{text}</p>
                    ) : (
                      <B
                        disabled={plays >= 2}
                        onClick={async () => {
                          const heard = v.heard.slice();
                          heard[k] = plays + 1;
                          patch({ heard });
                          if (!(await narrate(text, "french", "fr")))
                            fail(
                              "Audio interrupted. Use replay or restart the paper.",
                            );
                        }}
                      >
                        Écouter {k + 1} · {plays}/2
                      </B>
                    )}
                    {[0, 1, 2].map((j) => {
                      const id = doc * 3 + j,
                        { q, options } = item(id, paper);
                      return (
                        <fieldset key={id}>
                          <legend className="font-semibold">{q}</legend>
                          {options.map((opt) => (
                            <label
                              key={opt}
                              className="flex gap-2 items-center min-h-11"
                            >
                              <input
                                type="radio"
                                name={"mock" + id}
                                checked={v.answers[id] === opt}
                                onChange={() => fill("answers", id, opt)}
                              />
                              {opt}
                            </label>
                          ))}
                        </fieldset>
                      );
                    })}
                  </div>
                );
              })}
            {part === 2 && (
              <>
                <p>
                  Inscription à un cours de français · Use fictional information
                  only.
                </p>
                {labels.map((l, i) => (
                  <label className="block" key={l}>
                    {l}
                    <input
                      autoComplete="off"
                      className="w-full border rounded-xl p-2"
                      maxLength={80}
                      value={v.form[i] || ""}
                      onChange={(e) => fill("form", i, e.target.value)}
                    />
                  </label>
                ))}
                <label className="block">
                  {writing[paper]} 40 mots minimum.
                  <textarea
                    className="w-full rounded-xl border p-2"
                    rows={7}
                    maxLength={2500}
                    value={v.message}
                    onChange={(e) => patch({ message: e.target.value })}
                  />
                </label>
                <p>{v.message.split(/\s+/).filter(Boolean).length} mots</p>
              </>
            )}
            {part === 3 && oral[paper].slice(1).map((q) => <p key={q}>{q}</p>)}
            {part === 4 && (
              <>
                <p>
                  Speak aloud. Optionally record and confirm each transcript.
                  Assess your own delivery before leaving each task.
                </p>
                {oral[paper].map((q, i) => (
                  <button
                    key={q}
                    disabled={mic}
                    className="text-left w-full rounded-xl border p-3 aria-pressed:bg-blue-50"
                    aria-pressed={station === i}
                    onClick={() => {
                      select(i);
                      void narrate(q, "french", "fr");
                    }}
                  >
                    {i + 1}. {q}
                  </button>
                ))}
                {!expired && (
                  <SpokenAnswer
                    key={station}
                    course
                    french
                    owner={owner}
                    answer={v.spoken[station] || ""}
                    limit={2500}
                    onRecording={record}
                    onChange={(t) => fill("spoken", station, t)}
                  />
                )}
              </>
            )}
          </fieldset>
          <B
            disabled={mic && !expired}
            onClick={() => {
              if (
                !expired &&
                !confirm("Finish this section? Your answers will be locked.")
              )
                return;
              record(false);
              stopVoice();
              save({ ...v, part: part + 1, until: 0 });
            }}
          >
            Finish {sections[part]}
          </B>
        </>
      ) : (
        <>
          <details>
            <summary>Listening and reading corrections</summary>
            {indices.map((i) => {
              const { answer, q } = item(i, paper);
              return (
                <div key={i} className="my-3">
                  {i % 3 === 0 && <p>{papers[paper][i / 3][0]}</p>}
                  <strong>{q}</strong>
                  {v.answers[i] !== answer && (
                    <p className="text-red-800">
                      Your answer · {v.answers[i] || "Skipped"}
                    </p>
                  )}
                  <p className="text-green-800">✓ {answer}</p>
                </div>
              );
            })}
          </details>
          <p>
            Self-mark against the tasks. Give full credit only for accurate,
            complete work. If unsure, ask a teacher to review.
          </p>
          {criteria.map(([name, max], i) => (
            <div key={name}>
              {i === 0 && (
                <>
                  <p>{v.form.join(" · ")}</p>
                  <p>{writing[paper]}</p>
                  <p className="whitespace-pre-line">
                    {v.message || "No message"}
                  </p>
                </>
              )}
              {i === 6 &&
                oral[paper].map((q, j) => (
                  <p key={q}>
                    {q} {v.spoken[j]}
                  </p>
                ))}
              <label className="flex items-center justify-between gap-2">
                {name}
                <select
                  className="p-2 border rounded-lg"
                  value={v.marks[i] ?? ""}
                  onChange={(e) => {
                    const marks = v.marks.slice();
                    marks[i] =
                      e.target.value === "" ? -1 : Number(e.target.value);
                    patch({ marks });
                  }}
                >
                  <option value="">—</option>
                  {Array.from({ length: max + 1 }, (_, n) => (
                    <option value={n} key={n}>
                      {n}/{max}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
          {ready && (
            <p>
              Listening and reading automatic · Writing and speaking self-rated
              · {scores.join(" / ")} · {total}/100 ·{" "}
              {result(scores) ? "Practice target met" : "Keep practising"}
            </p>
          )}
          <B
            disabled={!ready}
            onClick={() => {
              const next = [
                { paper, date: after(0), scores },
                ...history,
              ].slice(0, 30);
              if (!store(key + ":log", next))
                return fail("No space to save results.");
              scores.forEach((s, i) =>
                note(
                  owner,
                  "DELF",
                  ["Listening", "Reading", "Writing", "Speaking"][i],
                  s * 4,
                ),
              );
              log(next);
              save(null);
              select(0);
            }}
          >
            Save result
          </B>
        </>
      )}
      <p role="status">{error}</p>
      <button
        className="underline"
        onClick={() => {
          if (confirm("Discard this paper and its draft?")) {
            stopVoice();
            record(false);
            select(0);
            save(null);
          }
        }}
      >
        Discard paper
      </button>
    </div>
  );
}
