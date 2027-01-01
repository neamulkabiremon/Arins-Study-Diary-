"use client";
import { StudySync } from "./StudySync";
import { narrate, stopVoice } from "@/lib/narration";
import { useState } from "react";
import { read, store } from "@/lib/practice";
import { bridgeKey } from "@/lib/french-plan";

const scenes = [
  [
    "Housing",
    "J’ai vu votre annonce hier. Est-ce que les charges sont comprises dans le loyer ?",
    "I saw your listing yesterday. Are utilities included in the rent?",
    "Ask about rent and arrange a viewing.",
    "passé composé with avoir",
  ],
  [
    "Transport",
    "Le train est parti il y a dix minutes. Vous pouvez prendre le prochain à midi.",
    "The train left ten minutes ago. You can take the next one at noon.",
    "Explain a missed train and ask about alternatives.",
    "passé composé with être",
  ],
  [
    "Shopping",
    "Ce pull est moins cher que l’autre, mais il est trop grand.",
    "This jumper is cheaper than the other one, but it’s too big.",
    "Compare two items and request an exchange.",
    "comparisons with moins… que",
  ],
  [
    "Campus",
    "Je vais rendre le dossier demain parce qu’il me manque une pièce.",
    "I’m going to submit the file tomorrow because I’m missing a document.",
    "Explain a delay and ask for an appointment.",
    "near future with aller",
  ],
  [
    "Directions",
    "Traversez la place, puis tournez à gauche après la bibliothèque.",
    "Cross the square, then turn left after the library.",
    "Guide a classmate to the station.",
    "polite instructions",
  ],
  [
    "Invitations",
    "Je voudrais venir samedi, mais je dois travailler. On se voit dimanche ?",
    "I’d like to come on Saturday, but I have to work. Shall we meet on Sunday?",
    "Decline an invitation and propose another time.",
    "polite requests with voudrais",
  ],
  [
    "Daily life",
    "Avant, je prenais le bus. Maintenant, je viens à vélo.",
    "I used to take the bus. Now I come by bike.",
    "Describe a change in your routine.",
    "imparfait for past habits",
  ],
  [
    "Food",
    "Il nous reste du pain, mais il faut acheter des œufs et du lait.",
    "We have some bread left, but we need to buy eggs and milk.",
    "Make a shopping plan with a flatmate.",
    "quantities and partitives",
  ],
  [
    "Student services",
    "J’ai perdu ma carte hier. Pourriez-vous m’en donner une autre ?",
    "I lost my card yesterday. Could you give me another one?",
    "Explain what happened and request a replacement.",
    "polite questions with pourriez-vous",
  ],
  [
    "Study plans",
    "Si j’ai le temps demain, je vais réviser avec mes amis.",
    "If I have time tomorrow, I’m going to revise with my friends.",
    "Discuss study plans and a backup if plans change.",
    "conditions with si and the present tense",
  ],
];
const tasks = [
  "Listen twice before reading. Write what you heard and check the meaning.",
  "Read aloud, then change two details and explain the difference.",
  "Record both sides of a four-turn conversation using your phone.",
  "Write a 50-word message with a reason and a question.",
  "Retell the situation without notes. Answer two unexpected follow-ups.",
  "Repeat the task from memory. Check comprehension, verb forms and clarity. Correct and retry.",
];
export default function FrenchBridge({ owner }: { owner: string }) {
  const key = bridgeKey(owner);
  const [done, set] = useState<number[]>(() => read(key, []));
  const [day, choose] = useState(
    () =>
      Array.from({ length: 60 }, (_, i) => i).find((i) => !done.includes(i)) ??
      59,
  );
  const [error, fail] = useState("");
  const [name, line, translation, prompt, grammar] =
    scenes[Math.floor(day / 6)];
  return (
    <section id="bridge" className="rounded-3xl border bg-white p-5 space-y-3">
      <h2 className="text-xl font-bold">Days 121–180 · Towards A2</h2>
      <p>
        Start after an A1 practice test. Revisit weaker skills first. These are
        extension drills, not a full A2 qualification.
      </p>
      <p className="text-sm">{done.length}/60 complete · Extension checklist</p>
      <StudySync
        resource="bridge"
        owner={owner}
        value={done}
        apply={(value) => {
          if (!Array.isArray(value)) return;
          if (!store(key, value)) throw Error();
          set(value);
          choose(
            Array.from({ length: 60 }, (_, i) => i).find(
              (i) => !value.includes(i),
            ) ?? 59,
          );
        }}
      />
      <select
        aria-label="Extension day"
        className="border rounded-xl w-full px-3"
        value={day}
        onChange={(e) => {
          choose(Number(e.target.value));
          fail("");
          stopVoice();
        }}
      >
        {Array.from({ length: 60 }, (_, i) => (
          <option key={i} value={i}>
            {done.includes(i) ? "✓ " : ""}Day {121 + i} ·{" "}
            {scenes[Math.floor(i / 6)][0]}
          </option>
        ))}
      </select>
      <div key={day} className="space-y-3">
        <strong>
          {name} · {grammar}
        </strong>
        <p>
          {prompt} {tasks[day % 6]}
        </p>
        <p className="text-sm">
          10 min recall · 15 min listening and reading · 20 min main task · 15
          min correction and retry
        </p>
        <button
          className="underline"
          onClick={() => {
            void narrate(line, "french", "fr").then((ok) => {
              if (!ok) fail("Audio unavailable. Open the transcript.");
            });
          }}
        >
          Listen in French
        </button>
        <details>
          <summary>Transcript and meaning</summary>
          <p lang="fr">{line}</p>
          <p>{translation}</p>
        </details>
        <button
          className="rounded-xl bg-blue-950 text-white px-4"
          onClick={() => {
            const next = done.includes(day)
              ? done.filter((i) => i !== day)
              : [...done, day];
            if (!store(key, next))
              return fail("Storage unavailable. Progress hasn’t saved.");
            set(next);
            fail("");
            if (!done.includes(day)) {
              const remaining = Array.from({ length: 60 }, (_, i) => i).filter(
                (i) => !next.includes(i),
              );
              choose(remaining.find((i) => i > day) ?? remaining[0] ?? day);
            }
          }}
        >
          {done.includes(day) ? "Undo completion" : "Complete practice"}
        </button>
      </div>
      <p role="status">{error}</p>
    </section>
  );
}
