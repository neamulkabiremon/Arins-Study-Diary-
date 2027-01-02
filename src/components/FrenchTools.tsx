"use client";
import { useEffect, useState, useRef } from "react";
import { resonance } from "@/lib/vowel";
import { units } from "@/lib/french-a1";
import type { Lesson } from "@/lib/french-sync";
import { after, read, store } from "@/lib/practice";
import { note } from "@/lib/learning-week";
import { narrate, stopVoice } from "@/lib/narration";
import { Button as B } from "./ui/Button";
import dynamic from "next/dynamic";
const Mock = dynamic(() => import("./FrenchMock"), { ssr: false });
const style = "rounded-2xl border bg-white p-4 space-y-3";
function Phrases({ owner, lessons }: { owner: string; lessons: Lesson[] }) {
  const key = "practice:" + owner + ":expressions";
  type Card = { due: string; level: number; misses: number };
  const [deck, set] = useState<Record<number, Card>>(() => read(key, {})),
    [shown, show] = useState(false),
    [error, fail] = useState(""),
    [retry, again] = useState<number[]>([]);
  const [dictate, toggle] = useState(false),
    [typed, edit] = useState(""),
    [checked, grade] = useState(false);
  function clean(s: string) {
    return s
      .toLowerCase()
      .normalize("NFC")
      .replace(/[’]/g, "'")
      .replace(/[?!.,;:«»]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  const pairs = units.flatMap((u) => u.pairs);
  const unlocked = Math.min(
    30,
    Math.max(
      1,
      ...lessons.filter((l) => l.day <= 180).map((l) => Math.ceil(l.day / 6)),
    ),
  );
  const now = after(0);
  const queue = pairs
    .map((_, i) => i)
    .filter((i) => i < 5 * unlocked && (!deck[i] || deck[i].due <= now))
    .sort(
      (a, b) =>
        Number(!!deck[b]) - Number(!!deck[a]) ||
        (deck[b]?.misses || 0) - (deck[a]?.misses || 0),
    );
  const id = retry[0] ?? queue[0];
  function mark(pass: boolean) {
    const old = deck[id],
      level = pass ? Math.min((old?.level || 0) + 1, 5) : 0;
    const updated = {
      ...deck,
      [id]: {
        level,
        due: after([1, 1, 3, 7, 14, 30][level]),
        misses: (old?.misses || 0) + (pass ? 0 : 1),
      },
    };
    if (!store(key, updated))
      return fail("Storage unavailable. Review not saved.");
    note(owner, "Recall", pairs[id][0], pass ? 100 : 0);
    edit("");
    grade(false);
    set(updated);
    show(false);
    fail("");
    again(retry.slice(1));
  }
  return (
    <details className={style}>
      <summary className="font-bold">
        Phrase recall · {queue.length} new or due
      </summary>
      <p className="text-sm">
        From your opened units · Missed phrases return tomorrow. Successful
        recalls move to 1, 3, 7, 14 and 30 days. Saved on this device.
      </p>
      <button
        className="underline min-h-11"
        aria-pressed={dictate}
        onClick={() => {
          stopVoice();
          toggle(!dictate);
          show(false);
          grade(false);
          edit("");
          fail("");
        }}
      >
        {dictate ? "Switch to recall" : "Try listening dictation"}
      </button>
      {id === undefined ? (
        <p>Today’s queue is clear.</p>
      ) : dictate ? (
        <div className="space-y-3">
          <p>
            Write what you hear. Accents count. Punctuation and capitals are
            ignored.
          </p>
          <div className="flex gap-2">
            {[1, 0.78].map((speed) => (
              <B
                key={speed}
                variant="secondary"
                onClick={() =>
                  void narrate(pairs[id][0], "french", "fr", speed).then((ok) =>
                    fail(
                      ok
                        ? ""
                        : "Audio unavailable. Switch to recall or try again.",
                    ),
                  )
                }
              >
                {speed === 1 ? "Listen" : "Slow"}
              </B>
            ))}
          </div>
          <input
            className="field w-full"
            lang="fr"
            aria-label="French dictation"
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            value={typed}
            disabled={checked}
            onChange={(e) => edit(e.target.value)}
          />
          {!checked ? (
            <B disabled={!typed.trim()} onClick={() => grade(true)}>
              Check dictation
            </B>
          ) : (
            <>
              <div
                role="status"
                className={
                  "rounded-xl p-3 " +
                  (clean(typed) === clean(pairs[id][0])
                    ? "bg-green-50 text-green-900"
                    : "bg-red-50 text-red-900")
                }
              >
                <strong>
                  {clean(typed) === clean(pairs[id][0])
                    ? "✓ Correct"
                    : "Check the highlighted words"}
                </strong>
                <p lang="fr">
                  {pairs[id][0].split(" ").map((w, i) => (
                    <span
                      key={i}
                      className={
                        clean(w) !== (clean(typed).split(" ")[i] ?? "")
                          ? "underline font-bold"
                          : ""
                      }
                    >
                      {w}{" "}
                    </span>
                  ))}
                </p>
                <p>{pairs[id][1]}</p>
              </div>
              <B onClick={() => mark(clean(typed) === clean(pairs[id][0]))}>
                Save & next
              </B>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <strong>{pairs[id][1]}</strong>
          <p>Say it in French from memory.</p>
          {!shown ? (
            <B onClick={() => show(true)}>Reveal phrase</B>
          ) : (
            <>
              <p lang="fr">{pairs[id][0]}</p>
              <div className="flex flex-wrap gap-2">
                <B
                  variant="secondary"
                  onClick={() => void narrate(pairs[id][0], "french", "fr")}
                >
                  Listen
                </B>
                <B variant="secondary" onClick={() => mark(false)}>
                  Missed
                </B>
                <B onClick={() => mark(true)}>Recalled</B>
              </div>
            </>
          )}
        </div>
      )}
      {!retry.length && Object.values(deck).some((c) => c.level === 0) && (
        <button
          className="underline"
          onClick={() => {
            show(false);
            again(
              Object.keys(deck)
                .map(Number)
                .filter((i) => !deck[i].level),
            );
          }}
        >
          Retry missed phrases now
        </button>
      )}
      <p role="status">{error}</p>
    </details>
  );
}
function Sounds({ owner }: { owner: string }) {
  const [results, set] = useState<Record<string, number>>({}),
    [status, tell] = useState(""),
    [busy, wait] = useState(false);
  const stream = useRef<MediaStream | null>(null),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function capture(v: string) {
    stopVoice();
    wait(true);
    tell("Allow microphone access, then hold the sound.");
    set((prev) => ({ ...prev, [v]: 0 }));
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = mic;
      if (!live.current) return;
      const recorder = new MediaRecorder(mic),
        chunks: Blob[] = [];
      const audio = await new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onerror = reject;
        recorder.onstop = () =>
          resolve(new Blob(chunks, { type: recorder.mimeType }));
        recorder.start();
        tell("Hold " + v + " now…");
        setTimeout(() => {
          if (recorder.state === "recording") recorder.stop();
        }, 2200);
      });
      mic.getTracks().forEach((t) => t.stop());
      const context = new OfflineAudioContext(1, 1, 16000);
      const data = await context.decodeAudioData(await audio.arrayBuffer());
      const frequency = resonance(data.getChannelData(0));
      if (!frequency) throw Error();
      set((prev) => ({ ...prev, [v]: frequency }));
      tell("Captured " + v + ".");
      note(owner, "Voice", "Vowel practice");
    } catch {
      tell(
        "No stable vowel detected. Check mic access, then hold a steady sound in a quiet room.",
      );
    } finally {
      stream.current?.getTracks().forEach((t) => t.stop());
      wait(false);
    }
  }
  return (
    <details className={style}>
      <summary className="font-bold">Pronunciation lab · u or ou?</summary>
      <p>
        Compare tu and tout. Listen, then record only the final vowel for two
        seconds. Keep your lips rounded. Move your tongue forward for u and back
        for ou.
      </p>
      <p className="text-sm">
        Audio stays on this device. This estimates the second resonance of a
        held vowel. Noise, pitch and microphone quality affect the result.
      </p>
      {["u", "ou"].map((v, i) => (
        <div key={v} className="flex flex-wrap gap-2 items-center">
          <B
            disabled={busy}
            variant="secondary"
            onClick={() =>
              void narrate(i ? "Tout. Tout." : "Tu. Tu.", "french", "fr")
            }
          >
            Listen · {i ? "tout" : "tu"}
          </B>
          <B disabled={busy} onClick={() => capture(v)}>
            Record {v}
          </B>
          {results[v] > 0 && <span>~{results[v]} Hz</span>}
        </div>
      ))}
      <p role="status">{status}</p>
      {results.u > 0 && results.ou > 0 && (
        <p className="rounded-xl bg-blue-50 p-3">
          {results.u - results.ou > 350
            ? "Your u has a higher second resonance than ou, the expected direction. Try the contrast in tu and tout."
            : "The contrast is unclear. Start with ee, keep your tongue forward and round your lips for u. Then move the tongue back for ou. Try both again."}
        </p>
      )}
    </details>
  );
}
export default function FrenchTools(props: {
  owner: string;
  lessons: Lesson[];
}) {
  const [open, set] = useState(false);
  return (
    <>
      <Phrases {...props} />
      <Sounds owner={props.owner} />
      <details
        className={style}
        onToggle={(e) => {
          if (e.currentTarget.open) set(true);
        }}
      >
        <summary className="font-bold">
          Full DELF A1 practice · Two timed papers
        </summary>
        {open && <Mock owner={props.owner} />}
      </details>
    </>
  );
}
