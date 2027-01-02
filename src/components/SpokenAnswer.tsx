"use client";
import { stopVoice, unlockVoice } from "@/lib/narration";
import { useState, useEffect, useRef } from "react";
import { getSessionUser, getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";
import { Button } from "@/components/ui/Button";
export type Delivery = {
  seconds: number;
  wpm: number;
  pauses: number;
  uncertain: string[];
};
export async function encode(blob: Blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  const samples = audio.getChannelData(0);
  const bytes = new DataView(
    new ArrayBuffer(Math.min(samples.length, 1440000) * 2),
  );
  for (let i = 0; i < bytes.byteLength / 2; i++)
    bytes.setInt16(i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  let raw = "";
  const buf = new Uint8Array(bytes.buffer);
  for (let i = 0; i < buf.length; i += 8192)
    raw += String.fromCharCode(...buf.subarray(i, i + 8192));
  return btoa(raw);
}
export function SpokenAnswer({
  answer,
  editor,
  onChange,
  onSubmit,
  live = false,
  course = false,
  french,
  limit,
  onRecording,
  delivery,
  owner,
}: {
  answer: string;
  editor?: React.MutableRefObject<(() => void) | null>;
  live?: boolean;
  course?: boolean;
  onSubmit?: (text: string, stats: Delivery, clip?: Blob) => void;
  onChange: (s: string, d?: Delivery) => void;
  french: boolean;
  limit: number;
  onRecording: (value: boolean) => void;
  delivery?: Delivery;
  owner: string;
}) {
  const recorder = useRef<MediaRecorder | null>(null),
    alive = useRef(true),
    player = useRef<HTMLAudioElement>(null);
  const [state, set] = useState<
      "idle" | "starting" | "live" | "review" | "processing" | "confirm"
    >("idle"),
    [error, fail] = useState(""),
    [seconds, tick] = useState(0),
    [clip, save] = useState<Blob>(),
    [url, link] = useState(""),
    [text, edit] = useState(answer),
    [stats, measure] = useState(delivery),
    [manual, type] = useState(false),
    [retain, keep] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!editor) return;
    editor.current = () => {
      type(true);
      requestAnimationFrame(() => field.current?.focus());
    };
    return () => {
      editor.current = null;
    };
  }, [editor]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        r.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);
  useEffect(() => {
    if (!clip) return;
    const u = URL.createObjectURL(clip);
    link(u);
    return () => URL.revokeObjectURL(u);
  }, [clip]);
  useEffect(() => {
    if (state !== "live") return;
    const start = Date.now();
    const id = setInterval(() => {
      const n = Math.floor((Date.now() - start) / 1000);
      tick(n);
      if (n >= 90 && recorder.current?.state === "recording")
        recorder.current.stop();
    }, 250);
    return () => clearInterval(id);
  }, [state]);
  function reset() {
    save(undefined);
    link("");
    edit(answer);
    measure(delivery);
    set("idle");
    type(false);
    fail("");
    onRecording(false);
  }
  async function record() {
    stopVoice();
    unlockVoice();
    fail("");
    set("starting");
    onRecording(true);
    player.current?.pause();
    window.speechSynthesis?.cancel();
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream);
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        if (!alive.current) return;
        if (!chunks.length) {
          reset();
          fail("No audio captured. Try again.");
          return;
        }
        save(new Blob(chunks, { type: r.mimeType }));
        set("review");
      };
      r.onerror = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        fail("Recording interrupted. Check your microphone.");
      };
      keep(false);
      r.start();
      tick(0);
      save(undefined);
      link("");
      set("live");
      type(false);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      reset();
      type(true);
      fail("Microphone unavailable. Check browser permission or type below.");
    }
  }
  async function transcribe() {
    set("processing");
    fail("");
    player.current?.pause();
    try {
      const pcm = await encode(clip!);
      if (getSessionUser()?.id !== owner)
        throw Error("Sign in to your original account.");
      const r = await fetch(resolveApiBase() + "/interview-voice", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + getToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pcm, french, course }),
        signal: AbortSignal.timeout(45000),
      });
      const data = await r.json();
      if (!r.ok || !data.text)
        throw Error(
          data.error || "Could not transcribe. Try a shorter recording.",
        );
      if (!alive.current || getSessionUser()?.id !== owner) return;
      const { text, ...details } = data;
      measure(details);
      edit(text);
      if (onSubmit && text.trim() && text.length <= limit) {
        set("idle");
        onRecording(false);
        onSubmit(text, details, retain ? clip : undefined);
      } else set("confirm");
    } catch (e) {
      set("review");
      fail(e instanceof Error ? e.message : "Please retry.");
    }
  }
  return (
    <div className="space-y-3 rounded-2xl bg-lavender-soft p-4 text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-lavender-deep">
        {french ? "French" : "English"} · 90 seconds max
      </p>
      {state === "live" ? (
        <>
          <p role="timer" className="text-3xl font-bold tabular-nums">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </p>
          <Button variant="danger" onClick={() => recorder.current?.stop()}>
            Stop recording
          </Button>
        </>
      ) : state === "starting" || state === "processing" ? (
        <p role="status">
          {state === "starting"
            ? "Waiting for microphone…"
            : "Transcribing and measuring delivery…"}
        </p>
      ) : (
        <Button onClick={record}>
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <rect x="9" y="2" width="6" height="13" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
          </svg>
          {clip || answer ? "Record again" : "Record answer"}
        </Button>
      )}
      {url && <audio ref={player} controls className="w-full" src={url} />}
      {state === "review" && (
        <div className="space-y-2">
          {!live &&
            onSubmit &&
            localStorage.getItem("shared:" + owner) !== "yes" && (
              <label className="block p-2 text-sm">
                <input
                  type="checkbox"
                  checked={retain}
                  onChange={(e) => keep(e.target.checked)}
                />{" "}
                Keep this recording on this device for comparison after grading
              </label>
            )}
          <Button onClick={transcribe}>
            {live
              ? "Send recording"
              : onSubmit
                ? "Submit & grade"
                : "Transcribe recording"}
          </Button>
          {onSubmit && !live && (
            <p className="text-sm">
              Frog AI will grade your transcript using your profile and notes.
              You can edit it and grade again.
            </p>
          )}
        </div>
      )}
      <p className="text-xs">
        Unless you choose to keep it, playback ends when you leave. Transcribing
        sends audio to Amazon Transcribe in Mumbai. Audio is never added to your
        cloud log.
      </p>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {(state === "confirm" || state === "idle") && stats && (
        <div className="rounded-xl bg-white p-3 text-sm space-y-2">
          <strong>
            {stats.seconds}s · {stats.wpm} words/min · {stats.pauses} pauses ≥
            1.5s
          </strong>
          <p>
            Estimated from audio timing. These figures don’t affect your score.
          </p>
          {!!stats.uncertain.length && (
            <p className="text-amber-900">
              Check these words · {stats.uncertain.join(", ")}
            </p>
          )}
        </div>
      )}
      {state === "confirm" && (
        <p className="font-semibold">
          Check your name, employers, technical terms and numbers before
          grading.
        </p>
      )}
      {(state === "confirm" || manual) && (
        <>
          <textarea
            ref={field}
            className="w-full rounded-xl border p-3 bg-white"
            rows={6}
            aria-label="Your answer"
            value={text}
            onChange={(e) => {
              edit(e.target.value);
              if (manual) onChange(e.target.value, stats);
            }}
          />
          <p className="text-sm">
            {text.length} / {limit}
          </p>
        </>
      )}
      {state === "confirm" && (
        <Button
          disabled={!text.trim() || text.length > limit}
          onClick={() => {
            if (onSubmit && stats)
              onSubmit(text, stats, retain ? clip : undefined);
            else onChange(text, stats);
            onRecording(false);
            set("idle");
          }}
        >
          {live
            ? "Send recording"
            : onSubmit
              ? "Submit & grade"
              : "Confirm transcript"}
        </Button>
      )}
      {state === "idle" && (
        <>
          {answer && !manual && (
            <p className="rounded-xl p-3 bg-white text-left break-words">
              {answer}
            </p>
          )}
          <button
            type="button"
            className="underline text-sm"
            onClick={() => type(!manual)}
          >
            {manual
              ? "Close editor"
              : answer
                ? "Edit transcript"
                : "Type instead"}
          </button>
        </>
      )}
      {(state === "review" || state === "confirm") && (
        <button
          type="button"
          className="block mx-auto text-sm underline"
          onClick={reset}
        >
          Discard recording
        </button>
      )}
    </div>
  );
}
