"use client";
import { useEffect, useState, useRef } from "react";
import { encode, type Delivery } from "./SpokenAnswer";
import { Stage } from "./InterviewStage";
import { narrate, stopVoice } from "@/lib/narration";
import { resolveApiBase } from "@/lib/api-base";
import { getSessionUser, getToken } from "@/lib/session";
import { Button as B } from "./ui/Button";
export type StudioTurn = {
  question: string;
  answer: string;
  score: number;
  feedback: string;
  stats?: Delivery;
};
export const modes = [
  "Daily coaching",
  "Guided practice",
  "Realistic mock",
  "Pressure interview",
];
export const lengths = [5, 8, 12, 15];
type Props = {
  face: number;
  provider: number;
  mode: number;
  hands: boolean;
  captions: boolean;
  alternate: boolean;
  question: string;
  owner: string;
  turns: StudioTurn[];
  busy: boolean;
  error: string;
  started: number;
  submit: (s: string, d?: Delivery) => void;
  exit: () => void;
};
export default function Room({
  face,
  provider,
  mode,
  hands,
  captions,
  alternate,
  owner,
  question,
  turns,
  busy,
  error,
  started,
  submit,
  exit,
}: Props) {
  const actions = useRef({ pause, ask, stop });
  actions.current = { pause, ask, stop };
  const dialog = useRef<HTMLDialogElement>(null);
  const [elapsed, clock] = useState(0),
    [phase, status] = useState("Ready"),
    [level, meter] = useState(0),
    [text, edit] = useState(""),
    [message, say] = useState(""),
    [fallback, device] = useState(false),
    [typing, type] = useState(false),
    [stats, measure] = useState<Delivery>(),
    [seconds, tick] = useState(0);
  const cancel = useRef<() => void>(() => {}),
    generation = useRef(0),
    sendNow = useRef(() => {}),
    last = turns.at(-1);
  function stop() {
    generation.current++;
    cancel.current();
    cancel.current = () => {};
    stopVoice();
    meter(0);
  }
  function pause() {
    stop();
    if (phase === "Listening") {
      edit("");
      measure(undefined);
    }
    status("Paused");
  }
  function end() {
    stop();
    dialog.current?.close();
    exit();
  }
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const timer = setInterval(
      () => clock(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    const hide = () => {
      if (document.hidden) actions.current.pause();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(timer);
      stop();
      el.close();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [started]);
  function ask() {
    dialog.current?.scrollTo(0, 0);
    stop();
    type(false);
    device(false);
    say("");
    status("Preparing voice");
    const id = generation.current;
    const timer = setTimeout(() => {
      if (id === generation.current) {
        pause();
        say("Voice unavailable. Read the question and tap Answer.");
      }
    }, 55000);
    cancel.current = () => clearTimeout(timer);
    void narrate(question, "interview", "en", 1, {
      premium: provider === 1,
      device: provider === 2,
      alternate,
      start: (local) => {
        if (id === generation.current) {
          device(local);
          status("Speaking");
        }
      },
      level: (v) => {
        if (id === generation.current) meter(v);
      },
      failed: () => {
        if (id !== generation.current) return;
        pause();
        say("Audio unavailable. Read the question and tap Answer.");
      },
      end: () => {
        clearTimeout(timer);
        if (id !== generation.current) return;
        status("Your turn");
        if (hands && !document.hidden && getSessionUser()?.id === owner)
          void listen();
      },
    }).then((ok) => {
      if (!ok && id === generation.current) {
        pause();
        say("Audio unavailable. Read the question and tap Answer.");
      }
    });
  }
  useEffect(() => {
    edit("");
    measure(undefined);
    tick(0);
    const controls = actions.current;
    if (!document.hidden) controls.ask();
    return controls.stop;
  }, [question, turns.length]);
  async function listen() {
    stop();
    type(false);
    say("");
    edit("");
    measure(undefined);
    tick(0);
    status("Opening mic");
    const id = generation.current;
    if (getSessionUser()?.id !== owner) {
      pause();
      say("Sign in to the original account to continue.");
      return;
    }
    if (captions) {
      type Recognition = {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        start(): void;
        abort(): void;
        onresult: (ev: {
          results: ArrayLike<{ 0: { transcript: string } }>;
        }) => void;
        onerror: () => void;
        onend: () => void;
      };
      const browser = window as Window & {
        SpeechRecognition?: new () => Recognition;
        webkitSpeechRecognition?: new () => Recognition;
      };
      const Live = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
      if (!Live) {
        status("Paused");
        say(
          "Live captions unavailable in this browser. Type your answer or restart with AWS recording.",
        );
        type(true);
        return;
      }
      const rec = new Live();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      let words = "",
        changed = Date.now(),
        finished = false;
      const startedAt = Date.now();
      const finish = (send: boolean) => {
        if (finished || id !== generation.current) return;
        finished = true;
        stop();
        status("Ready");
        if (!send || !words.trim() || words.length > 1800 || /\d/.test(words)) {
          type(true);
          say(
            words
              ? "Check your transcript before sending."
              : "No speech captured. Try again or type.",
          );
          return;
        }
        submit(words);
      };
      const timer = setInterval(() => {
        const now = Date.now();
        tick(Math.floor((now - startedAt) / 1000));
        if (
          now - startedAt >= 90000 ||
          (!words && now - startedAt > 16000) ||
          (words && hands && now - changed > (mode === 3 ? 2400 : 3400))
        )
          finish(true);
      }, 120);
      cancel.current = () => {
        clearInterval(timer);
        rec.abort();
      };
      rec.onresult = (ev) => {
        if (id !== generation.current) return;
        changed = Date.now();
        words = Array.from(ev.results, (r) => r[0].transcript)
          .join(" ")
          .trim();
        edit(words);
      };
      rec.onend = () => finish(false);
      rec.onerror = () => finish(false);
      sendNow.current = () => finish(true);
      try {
        rec.start();
        status("Listening");
      } catch {
        finish(false);
      }
      return;
    }
    let stream: MediaStream | undefined,
      ctx: AudioContext | undefined,
      timer: ReturnType<typeof setInterval> | undefined,
      r: MediaRecorder | undefined;
    const ctrl = new AbortController();
    function release() {
      clearInterval(timer);
      if (r) {
        r.onstop = null;
        if (r.state === "recording") r.stop();
      }
      stream?.getTracks().forEach((t) => t.stop());
      if (ctx && ctx.state !== "closed") void ctx.close();
    }
    cancel.current = () => {
      ctrl.abort();
      release();
    };
    try {
      ctx = new AudioContext();
      await ctx.resume();
      if (id !== generation.current) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (id !== generation.current || document.hidden) {
        release();
        return;
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(1024),
        parts: Blob[] = [];
      const rec = new MediaRecorder(stream);
      r = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onerror = () => {
        pause();
        say("Microphone interrupted. Try again.");
      };
      let speech = 0,
        lastVoice = 0;
      sendNow.current = () => {
        if (rec.state === "recording") rec.stop();
      };
      rec.onstop = async () => {
        release();
        meter(0);
        if (id !== generation.current) return;
        if (!lastVoice) {
          status("Paused");
          say("No speech detected. Check your mic or type instead.");
          return;
        }
        status("Transcribing");
        try {
          const pcm = await encode(new Blob(parts, { type: rec.mimeType }));
          if (id !== generation.current || getSessionUser()?.id !== owner)
            return;
          const response = await fetch(resolveApiBase() + "/interview-voice", {
            method: "POST",
            headers: {
              Authorization: "Bearer " + getToken(),
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ pcm, french: false, course: false }),
            signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(42000)]),
          });
          const data = await response.json();
          if (id !== generation.current || getSessionUser()?.id !== owner)
            return;
          if (!response.ok || !data.text?.trim()) {
            status("Paused");
            say(data.error || "No transcript. Try again.");
            return;
          }
          const { text: words, ...delivery } = data;
          edit(words);
          measure(delivery);
          if (
            words.length > 1800 ||
            (/\d/.test(words) && delivery.uncertain?.length)
          ) {
            status("Check transcript");
            type(true);
            say("Check names, figures and length before sending.");
            return;
          }
          status("Ready");
          submit(words, delivery);
        } catch {
          if (id === generation.current) {
            status("Paused");
            say("Couldn’t transcribe. Try again or type your answer.");
          }
        }
      };
      rec.start();
      status("Listening");
      const start = Date.now();
      timer = setInterval(() => {
        const now = Date.now(),
          ms = now - start;
        analyser.getFloatTimeDomainData(buf);
        const rms = Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length);
        meter(Math.min(1, rms * 10));
        tick(Math.floor(ms / 1000));
        if (rms > 0.017) {
          speech++;
          if (speech >= 3) lastVoice = now;
        }
        if (
          ms >= 89500 ||
          (!lastVoice && ms > 16000) ||
          (hands &&
            lastVoice &&
            now - lastVoice > (mode === 3 ? 2400 : 3400) &&
            ms > 1600)
        )
          sendNow.current();
      }, 90);
    } catch {
      release();
      if (id === generation.current) {
        status("Paused");
        type(true);
        say("Mic unavailable. Check permissions or type instead.");
      }
    }
  }
  const live = phase === "Listening",
    working = busy || phase === "Transcribing";
  return (
    <dialog
      ref={dialog}
      aria-label="Interview studio"
      onCancel={(e) => {
        e.preventDefault();
        end();
      }}
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none bg-[#f7f6f0] text-[#132f32] overflow-auto"
    >
      <div className="max-w-2xl mx-auto space-y-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-16">
        <div className="flex items-center justify-between text-sm font-semibold">
          <span>
            {modes[mode]} · {turns.length + 1}/{lengths[mode]}
          </span>
          <time>
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          </time>
          <button
            className="rounded-full border border-red-300 px-4 py-2 text-red-800"
            onClick={end}
          >
            End
          </button>
        </div>
        <Stage face={face} state={busy ? "Thinking" : phase} level={level} />
        {fallback && (
          <small>
            Device voice {provider !== 2 ? "· Cloud voice unavailable" : ""}
          </small>
        )}
        <h2 className="text-2xl leading-snug font-display" aria-live="polite">
          {question}
        </h2>
        {live && captions && (
          <p className="rounded-xl bg-white p-3">
            {text || "Waiting for speech…"}
          </p>
        )}
        {live && (
          <p>
            {seconds}s / 90s ·{" "}
            {hands
              ? "Pause for " +
                (mode === 3 ? "2.4" : "3.4") +
                " seconds to submit"
              : "Tap Send when finished"}
          </p>
        )}
        {(message || error) && (
          <p role="alert" className="p-3 bg-amber-100 rounded-xl">
            {message || error}
          </p>
        )}
        {!busy && (
          <div className="flex flex-wrap gap-2 items-center">
            {live ? (
              <B onClick={() => sendNow.current()}>Send now</B>
            ) : (
              !working && (
                <B onClick={listen}>{text ? "Record again" : "Answer aloud"}</B>
              )
            )}
            {[
              "Opening mic",
              "Speaking",
              "Listening",
              "Preparing voice",
              "Transcribing",
            ].includes(phase) && (
              <button className="tool" onClick={pause}>
                {live ? "Mute & discard" : "Pause"}
              </button>
            )}
            {!working && !live && (
              <>
                <button className="tool" onClick={ask}>
                  Repeat
                </button>
                <button
                  className="tool"
                  onClick={() => {
                    pause();
                    type(true);
                  }}
                >
                  Type
                </button>
              </>
            )}
          </div>
        )}
        {!working && !live && (typing || error) && (
          <div className="space-y-2">
            <textarea
              aria-label="Your answer"
              className="field w-full"
              rows={5}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
            <p>{text.length}/1800</p>
            <B
              disabled={!text.trim() || text.length > 1800}
              onClick={() => {
                pause();
                submit(text.trim(), stats);
              }}
            >
              Send answer
            </B>
          </div>
        )}
        {mode === 1 && (
          <details className="panel">
            <summary>Answer structure</summary>Give your direct answer, one
            specific example from your background and how it connects to your
            plans in France. Stick to facts you can verify.
          </details>
        )}
        {mode < 2 && last && (
          <div className="panel">
            <strong>Last answer · {last.score}/10</strong>
            <p>{last.feedback}</p>
          </div>
        )}
      </div>
    </dialog>
  );
}
