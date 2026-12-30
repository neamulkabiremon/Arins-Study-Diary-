"use client";
import { useEffect, useRef, useState } from "react";
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
  onerror: (ev: { error: string }) => void;
  onend: () => void;
};
export function SpokenAnswer({
  answer,
  onChange,
  french,
  limit,
  onRecording,
}: {
  answer: string;
  onChange: (s: string) => void;
  french: boolean;
  limit: number;
  onRecording: (value: boolean) => void;
}) {
  const engine = useRef<Recognition | null>(null);
  const [live, setLive] = useState(false),
    [preview, setPreview] = useState(""),
    [error, setError] = useState(""),
    [edit, setEdit] = useState(false);
  useEffect(
    () => () => {
      const r = engine.current;
      engine.current = null;
      r?.abort();
    },
    [],
  );
  function record() {
    if (engine.current) {
      engine.current.stop();
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    setError("");
    setPreview("");
    if (!Speech) {
      setError(
        "Voice recognition is unavailable here. Use keyboard dictation in the answer field.",
      );
      setEdit(true);
      return;
    }
    window.speechSynthesis?.cancel();
    let text = "",
      failed = false;
    function finish() {
      if (!engine.current) return;
      engine.current = null;
      setLive(false);
      onRecording(false);
      if (text) {
        onChange(text);
        setEdit(text.length > limit);
        if (text.length > limit)
          setError("Shorten the transcript before grading.");
      } else if (!failed)
        setError("No speech detected. Try speaking closer to the microphone.");
    }
    try {
      const r = new Speech();
      engine.current = r;
      r.lang = french ? "fr-FR" : "en-GB";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        if (engine.current !== r) return;
        text = Array.from(e.results, (v) => v[0].transcript.trim())
          .join(" ")
          .trim();
        setPreview(text);
      };
      r.onend = () => {
        if (engine.current === r) finish();
      };
      r.onerror = (e) => {
        if (engine.current !== r) return;
        failed = true;
        setError(
          e.error === "not-allowed"
            ? "Allow microphone and speech recognition in browser settings, or use keyboard dictation."
            : "Speech recognition stopped. Check the transcript or try again.",
        );
        setEdit(true);
        finish();
      };
      r.start();
      setLive(true);
      onRecording(true);
    } catch {
      failed = true;
      finish();
      setError("Couldn’t start voice recognition. Try keyboard dictation.");
      setEdit(true);
    }
  }
  return (
    <div className="rounded-2xl bg-lavender-soft p-4 text-center space-y-3">
      <button
        type="button"
        aria-pressed={live}
        onClick={record}
        className={
          "inline-flex gap-2 items-center rounded-full px-5 py-3 text-white font-bold " +
          (live ? "bg-red-700" : "bg-lavender-deep")
        }
      >
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          {live ? (
            <rect x="6" y="6" width="12" height="12" fill="currentColor" />
          ) : (
            <>
              <rect x="9" y="2" width="6" height="13" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" />
            </>
          )}
        </svg>
        {live ? "Stop recording" : answer ? "Record again" : "Record answer"}
      </button>
      <p className="text-sm">
        {live
          ? "Listening…"
          : (french ? "French" : "English") +
            " · Your browser may send speech to its recognition service. FrogoDay grades the transcript and saves no audio."}
      </p>
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
      {(live || answer) && (
        <p className="rounded-xl p-3 bg-white text-left break-words">
          {live ? preview : answer}
        </p>
      )}
      {!live && (
        <>
          <button
            type="button"
            className="underline text-sm"
            onClick={() => setEdit(!edit)}
          >
            {edit
              ? "Close editor"
              : answer
                ? "Edit transcript"
                : "Type instead"}
          </button>
          {edit && (
            <>
              <textarea
                className="w-full rounded-xl border p-3 bg-white"
                rows={5}
                aria-label="Your answer"
                value={answer}
                onChange={(e) => onChange(e.target.value)}
              />
              <p>
                {answer.length} / {limit}
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
